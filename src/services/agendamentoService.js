/*
 * SERVIÇO DE AGENDAMENTOS
 *
 * Responsabilidade:
 * Validar os dados comerciais e registrar agendamentos
 * no Firestore, garantindo que horários não sejam duplicados.
 *
 * A gravação utiliza uma transação para manter os documentos
 * de agendamento e horário ocupado consistentes.
 */

const { calcularPedido } = require('./catalogoService');
const { buscarProfissionalPorId } = require('./profissionalService');

/*
 * ACESSO AO FIRESTORE (CARREGAMENTO PREGUIÇOSO)
 *
 * O módulo src/config/firebase.js NÃO é carregado na importação
 * deste serviço: ele exige credencial (serviceAccountKey.json ou
 * FIREBASE_SERVICE_ACCOUNT) e inicializa o Firebase Admin SDK.
 * Carregá-lo no topo fazia qualquer teste que importasse este
 * serviço bater no Firestore real, porque o vi.mock do Vitest
 * não intercepta de forma confiável o require() CommonJS feito
 * dentro de um módulo CommonJS importado por um teste ESM.
 *
 * Em produção os controllers chamam as funções com um único
 * argumento e o Firebase real é carregado aqui, na primeira
 * chamada que realmente precisa dele, e reutilizado depois.
 * Nos testes, o segundo argumento opcional `deps` injeta um
 * banco falso ({ db, admin }) e o Firebase real nunca é tocado.
 */
let firebaseCarregado;

function obterFirebase(deps) {
    if (deps && deps.db && deps.admin) {
        return deps;
    }

    if (!firebaseCarregado) {
        firebaseCarregado = require('../config/firebase');
    }

    return firebaseCarregado;
}

/*
 * ERRO DE APLICAÇÃO
 *
 * Diferencia erros esperados da aplicação de falhas inesperadas.
 *
 * Propriedades:
 * - message: mensagem descritiva do erro.
 * - code: identificador utilizado pelo sistema.
 * - statusCode: resposta HTTP adequada.
 *
 * Exemplo:
 * new ErroAplicacao('Data inválida.', 'DATA_INVALIDA', 400);
 */
class ErroAplicacao extends Error {
    constructor(message, code, statusCode = 400) {
        super(message);

        this.name = 'ErroAplicacao';
        this.code = code;
        this.statusCode = statusCode;
    }
}

/*
 * Remove caracteres que não sejam números.
 * Também remove o código do Brasil (55), quando presente.
 */
function normalizarTelefone(telefone) {
    if (typeof telefone !== 'string') {
        return '';
    }

    let numero = telefone.replace(/\D/g, '');

    if (
        (numero.length === 12 || numero.length === 13) &&
        numero.startsWith('55')
    ) {
        numero = numero.slice(2);
    }

    return numero;
}

/*
 * Formata o telefone para manter o mesmo padrão
 * utilizado pelo painel administrativo.
 */
function formatarTelefone(telefone) {
    const numero = normalizarTelefone(telefone);

    if (numero.length === 11) {
        return `(${numero.slice(0, 2)}) ${numero.slice(2, 7)}-${numero.slice(7)}`;
    }

    if (numero.length === 10) {
        return `(${numero.slice(0, 2)}) ${numero.slice(2, 6)}-${numero.slice(6)}`;
    }

    return numero;
}

/*
 * Retorna a data atual no fuso horário de São Paulo.
 *
 * Utiliza formatToParts para montar YYYY-MM-DD sem depender
 * da ordem de formatação do idioma ou do ambiente.
 */
function obterDataAtual() {
    const partes = new Intl.DateTimeFormat('en', {
        timeZone: 'America/Sao_Paulo',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
    }).formatToParts(new Date());

    const valores = {};

    partes.forEach(({ type, value }) => {
        valores[type] = value;
    });

    return `${valores.year}-${valores.month}-${valores.day}`;
}

/*
 * Valida se a data:
 * - Foi informada como string.
 * - Está no formato YYYY-MM-DD.
 * - Existe no calendário.
 * - Não está no passado.
 */
function validarDataAgendamento(data) {
    if (
        typeof data !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
    ) {
        throw new ErroAplicacao(
            'Data inválida. Utilize YYYY-MM-DD.',
            'DATA_INVALIDA'
        );
    }

    const [ano, mes, dia] = data.split('-').map(Number);

    const dataVerificada = new Date(
        Date.UTC(ano, mes - 1, dia)
    );

    const dataExiste =
        dataVerificada.getUTCFullYear() === ano &&
        dataVerificada.getUTCMonth() === mes - 1 &&
        dataVerificada.getUTCDate() === dia;

    if (!dataExiste) {
        throw new ErroAplicacao(
            'A data informada não existe.',
            'DATA_INEXISTENTE'
        );
    }

    if (data < obterDataAtual()) {
        throw new ErroAplicacao(
            'Não é possível agendar em uma data passada.',
            'DATA_PASSADA'
        );
    }
}

/*
 * Valida se o horário está dentro do expediente.
 *
 * Expediente provisório:
 * - Abertura: 09:00.
 * - Fechamento: 18:00.
 * - Intervalos: 60 minutos.
 *
 * O horário de fechamento não é aceito como início
 * de um novo agendamento.
 */
function validarHorarioAgendamento(hora) {
    if (
        typeof hora !== 'string' ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)
    ) {
        throw new ErroAplicacao(
            'Horário inválido. Utilize HH:MM.',
            'HORARIO_INVALIDO'
        );
    }

    const [horas, minutos] = hora.split(':').map(Number);

    const horarioEmMinutos = horas * 60 + minutos;
    const abertura = 9 * 60;
    const fechamento = 18 * 60;

    if (
        horarioEmMinutos < abertura ||
        horarioEmMinutos >= fechamento ||
        minutos !== 0
    ) {
        throw new ErroAplicacao(
            'Horário fora do expediente ou intervalo permitido.',
            'HORARIO_FORA_EXPEDIENTE'
        );
    }
}

/*
 * Cria um novo agendamento.
 *
 * Recebe os dados enviados pelo controller.
 * Os preços são calculados novamente pelo backend,
 * utilizando os catálogos oficiais.
 */
async function criarAgendamento(dados, deps) {

    // Verifica se os dados recebidos possuem o formato esperado.
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        throw new ErroAplicacao(
            'Dados do agendamento inválidos.',
            'DADOS_INVALIDOS'
        );
    }

    const {
        data,
        hora,
        profissionalId,
        clienteNome,
        clienteTelefone,
        servico,
        produtos = [],
        raclub = { status: 'nao' }
    } = dados;

    // Valida data e horário antes de qualquer gravação.
    validarDataAgendamento(data);
    validarHorarioAgendamento(hora);

    // Verifica se o profissional existe e está ativo.
    const profissional = buscarProfissionalPorId(profissionalId);

    if (!profissional || !profissional.ativo) {
        throw new ErroAplicacao(
            'Profissional não encontrado ou inativo.',
            'PROFISSIONAL_INVALIDO'
        );
    }

    // Valida o nome do cliente.
    if (
        typeof clienteNome !== 'string' ||
        clienteNome.trim().length < 2 ||
        clienteNome.trim().length > 100
    ) {
        throw new ErroAplicacao(
            'Informe um nome válido de até 100 caracteres.',
            'CLIENTE_NOME_INVALIDO'
        );
    }

    // Normaliza e valida o telefone do cliente.
    const telefoneNormalizado = normalizarTelefone(clienteTelefone);

    if (
        telefoneNormalizado.length !== 10 &&
        telefoneNormalizado.length !== 11
    ) {
        throw new ErroAplicacao(
            'Informe um telefone válido com DDD.',
            'CLIENTE_TELEFONE_INVALIDO'
        );
    }

    const telefoneFormatado = formatarTelefone(clienteTelefone);

    // Garante que a lista de produtos seja um array.
    if (!Array.isArray(produtos)) {
        throw new ErroAplicacao(
            'A lista de produtos é inválida.',
            'PRODUTOS_INVALIDOS'
        );
    }

    /*
     * Calcula os valores usando os catálogos oficiais.
     *
     * Os erros esperados de validação do catálogo são
     * convertidos para ErroAplicacao. Outros erros são
     * encaminhados normalmente para não esconder falhas internas.
     */
    let pedido;

    try {
        pedido = calcularPedido(servico, produtos);
    } catch (erro) {
        const mensagensCatalogo = [
            'Informe um serviço válido.',
            'O serviço selecionado não está disponível.',
            'A lista de produtos é inválida.',
            'Foi informado um produto inválido.'
        ];

        const erroDeProduto =
            typeof erro.message === 'string' &&
            erro.message.startsWith('Produto não encontrado:');

        if (
            mensagensCatalogo.includes(erro.message) ||
            erroDeProduto
        ) {
            throw new ErroAplicacao(
                erro.message,
                'CATALOGO_INVALIDO'
            );
        }

        throw erro;
    }

    // Verifica os possíveis estados do programa RA Club.
    const statusRaClub = [
        'nao',
        'membro',
        'assinar',
        'assinar_link'
    ];

    const statusInformado = raclub?.status;

    if (!statusRaClub.includes(statusInformado)) {
        throw new ErroAplicacao(
            'Informação do RA Club inválida.',
            'RACLUB_INVALIDO'
        );
    }

    // Mantém somente o campo status, ignorando dados extras.
    const raclubSeguro = {
        status: statusInformado
    };

    // Identifica se o cliente já é membro.
    const isRaClub = raclubSeguro.status === 'membro';

    // Só carrega o Firebase aqui, quando a gravação vai acontecer:
    // as validações acima não precisam dele. Nos testes, `deps`
    // injeta o banco falso e o Firebase real nunca é carregado.
    const { db, admin } = obterFirebase(deps);

    // Cria a chave utilizada para identificar a agenda do dia.
    const dataProf = `${data}#${profissionalId}`;

    // Cria identificadores determinísticos para os documentos.
    const agendamentoId = `ag_${data}_${hora}_${profissionalId}`;
    const horarioId = `slot_${data}_${hora}_${profissionalId}`;

    // Referência ao documento do agendamento.
    const agendamentoRef = db
        .collection('agendamentos')
        .doc(agendamentoId);

    // Referência ao documento que bloqueará o horário.
    const horarioRef = db
        .collection('horarios_ocupados')
        .doc(horarioId);

    // Consulta os horários da data e do profissional.
    const horariosQuery = db
        .collection('horarios_ocupados')
        .where('dataProf', '==', dataProf);

    // Consulta os clientes para localizar o cadastro pelo telefone.
    // Esta busca considera telefones antigos já salvos com formatação.
    const clientesQuery = db.collection('clientes');

    // Gera uma referência para usar somente se o cliente ainda não existir.
    const clienteRefNovo = db.collection('clientes').doc();

    /*
     * Inicia a transação para manter os registros consistentes.
     *
     * As leituras são realizadas antes das gravações.
     * O Firestore pode repetir a transação em caso de conflito
     * de concorrência.
     */
    const resultado = await db.runTransaction(async (transaction) => {

        // Verifica se o documento específico do horário já existe.
        const horarioExistente = await transaction.get(horarioRef);

        // Consulta os horários já registrados para esse profissional.
        const horariosDoDia = await transaction.get(horariosQuery);

        // Busca os clientes cadastrados antes de iniciar qualquer gravação.
        const clientesSnap = await transaction.get(clientesQuery);

        // Compara os telefones sem considerar espaços, parênteses ou hífen.
        const clienteExistente = clientesSnap.docs.find(documento => {
            const cliente = documento.data();
            return normalizarTelefone(cliente.phone) === telefoneNormalizado;
        });

        // Procura um registro ocupado no mesmo horário.
        const horarioJaOcupado = horariosDoDia.docs.some(documento => {
            const registro = documento.data();

            return (
                registro.hora === hora &&
                registro.status === 'ocupado'
            );
        });

        // Impede uma segunda reserva do mesmo horário.
        if (horarioExistente.exists || horarioJaOcupado) {
            throw new ErroAplicacao(
                'Este horário já foi reservado. Escolha outro.',
                'HORARIO_INDISPONIVEL',
                409
            );
        }

        // Define o cliente e preserva os dados comerciais existentes.
        let clienteId;

        if (clienteExistente) {
            clienteId = clienteExistente.id;

            // Atualiza somente nome, telefone e data de atualização.
            // type, status, value e payDay são preservados.
            transaction.update(clienteExistente.ref, {
                name: clienteNome.trim(),
                phone: telefoneFormatado,
                updatedAt: admin.firestore.FieldValue.serverTimestamp()
            });
        } else {
            clienteId = clienteRefNovo.id;

            transaction.create(clienteRefNovo, {
                name: clienteNome.trim(),
                phone: telefoneFormatado,
                type: 'cliente',
                value: 0,
                payDay: null,
                status: 'ativo',
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }

        // Monta o documento completo do agendamento.
        const novoAgendamento = {
            dataISO: data,
            hora,
            profissional: profissionalId,
            diaProf: dataProf,
            barbeiroNome: profissional.nome,

            clienteNome: clienteNome.trim(),
            cliente: clienteNome.trim(),
            clienteTelefone: telefoneFormatado,
            clienteId,

            servico: pedido.servico.nome,
            valor: pedido.servico.valor,
            servicoNome: pedido.servico.nome,
            servicoValor: pedido.servico.valor,

            produtos: pedido.produtos,
            totalProdutos: pedido.totalProdutos,

            raclub: raclubSeguro,
            raclubMembro: isRaClub,
            clienteTipo: isRaClub ? 'raclub' : 'cliente',
            tags: isRaClub ? ['raclub'] : [],

            total: pedido.total,

            bloqueado: false,
            pagamentoForma: '',

            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Monta o registro que bloqueará o horário.
        const novoHorarioOcupado = {
            dataProf,
            data,
            hora,
            profissionalId,
            status: 'ocupado',
            agendamentoId,

            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Registra o agendamento.
        transaction.create(agendamentoRef, novoAgendamento);

        // Registra a ocupação do horário.
        transaction.create(horarioRef, novoHorarioOcupado);

        // Retorna os dados necessários para o controller.
        return {
            id: agendamentoId,
            data,
            hora,
            profissional: profissional.nome,
            clienteNome: clienteNome.trim(),
            clienteId,
            pedido
        };
    });

    return resultado;
}

/*
 * Cria um agendamento manual pelo painel administrativo.
 *
 * Diferentemente do fluxo público, recebe o valor informado
 * pelo administrador e não utiliza o catálogo de preços.
 */
async function criarAgendamentoAdmin(dados, deps) {

    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        throw new ErroAplicacao(
            'Dados do agendamento inválidos.',
            'DADOS_INVALIDOS'
        );
    }

    const {
        data,
        hora,
        profissionalId,
        clienteNome,
        servico,
        valor
    } = dados;

    // Reaproveita as validações já existentes.
    validarDataAgendamento(data);
    validarHorarioAgendamento(hora);

    const profissional = buscarProfissionalPorId(profissionalId);

    if (!profissional || !profissional.ativo) {
        throw new ErroAplicacao(
            'Profissional não encontrado ou inativo.',
            'PROFISSIONAL_INVALIDO'
        );
    }

    if (
        typeof clienteNome !== 'string' ||
        clienteNome.trim().length < 2 ||
        clienteNome.trim().length > 100
    ) {
        throw new ErroAplicacao(
            'Informe um nome válido de até 100 caracteres.',
            'CLIENTE_NOME_INVALIDO'
        );
    }

    if (
        typeof servico !== 'string' ||
        servico.trim().length < 2 ||
        servico.trim().length > 100
    ) {
        throw new ErroAplicacao(
            'Informe um serviço válido.',
            'SERVICO_INVALIDO'
        );
    }

    if (
        typeof valor !== 'number' ||
        !Number.isFinite(valor) ||
        valor < 0
    ) {
        throw new ErroAplicacao(
            'Informe um valor válido para o serviço.',
            'VALOR_INVALIDO'
        );
    }

    const nomeCliente = clienteNome.trim();
    const nomeServico = servico.trim();
    const dataProf = `${data}#${profissionalId}`;

    const { db, admin } = obterFirebase(deps);

    // Utiliza os mesmos identificadores do fluxo público.
    const agendamentoId = `ag_${data}_${hora}_${profissionalId}`;
    const horarioId = `slot_${data}_${hora}_${profissionalId}`;

    const agendamentoRef = db
        .collection('agendamentos')
        .doc(agendamentoId);

    const horarioRef = db
        .collection('horarios_ocupados')
        .doc(horarioId);

    // Consulta os horários ocupados do profissional.
    const horariosQuery = db
        .collection('horarios_ocupados')
        .where('dataProf', '==', dataProf);

    // Consulta os agendamentos da data para verificar
    // possíveis registros antigos sem horário ocupado.
    const agendamentosQuery = db
        .collection('agendamentos')
        .where('dataISO', '==', data);

    const resultado = await db.runTransaction(async (transaction) => {

        // Todas as leituras acontecem antes das gravações.
        const agendamentoExistente = await transaction.get(agendamentoRef);
        const horarioExistente = await transaction.get(horarioRef);
        const horariosDoDia = await transaction.get(horariosQuery);
        const agendamentosDoDia = await transaction.get(agendamentosQuery);

        const horarioJaOcupado = horariosDoDia.docs.some(documento => {
            const registro = documento.data();

            return (
                registro.hora === hora &&
                registro.status === 'ocupado'
            );
        });

        const agendamentoJaExiste = agendamentosDoDia.docs.some(documento => {
            const registro = documento.data();

            return (
                registro.profissional === profissionalId &&
                registro.hora === hora
            );
        });

        if (
            agendamentoExistente.exists ||
            horarioExistente.exists ||
            horarioJaOcupado ||
            agendamentoJaExiste
        ) {
            throw new ErroAplicacao(
                'Este horário já foi reservado. Escolha outro.',
                'HORARIO_INDISPONIVEL',
                409
            );
        }

        // Agendamento administrativo começa como cliente comum.
        const novoAgendamento = {
            dataISO: data,
            hora,
            profissional: profissionalId,
            diaProf: dataProf,
            barbeiroNome: profissional.nome,

            clienteNome: nomeCliente,
            cliente: nomeCliente,

            servico: nomeServico,
            valor,
            servicoNome: nomeServico,
            servicoValor: valor,

            produtos: [],
            totalProdutos: 0,

            raclub: { status: 'nao' },
            raclubMembro: false,
            clienteTipo: 'cliente',
            tags: [],

            total: valor,

            bloqueado: false,
            pagamentoForma: '',

            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        const novoHorarioOcupado = {
            dataProf,
            data,
            hora,
            profissionalId,
            status: 'ocupado',
            agendamentoId,

            createdAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // Grava os dois documentos na mesma transação.
        transaction.create(agendamentoRef, novoAgendamento);
        transaction.create(horarioRef, novoHorarioOcupado);

        return {
            id: agendamentoId,
            data,
            hora,
            profissional: profissional.nome,
            clienteNome: nomeCliente,
            servico: nomeServico,
            valor
        };
    });

    return resultado;
}


/*
 * Edita um agendamento pelo painel administrativo.
 *
 * Atualiza o agendamento e seus horários ocupados
 * dentro de uma única transação do Firestore.
 */
async function editarAgendamentoAdmin(agendamentoId, dados, deps) {

    if (
        typeof agendamentoId !== 'string' ||
        !agendamentoId.trim()
    ) {
        throw new ErroAplicacao(
            'Identificador do agendamento inválido.',
            'AGENDAMENTO_ID_INVALIDO'
        );
    }

    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) {
        throw new ErroAplicacao(
            'Dados do agendamento inválidos.',
            'DADOS_INVALIDOS'
        );
    }

    const {
        data,
        hora,
        profissionalId,
        clienteNome,
        servico,
        valor,
        pagamentoForma
    } = dados;

    // Valida os dados recebidos.
    validarDataAgendamento(data);
    validarHorarioAgendamento(hora);

    const profissional = buscarProfissionalPorId(profissionalId);

    if (!profissional || !profissional.ativo) {
        throw new ErroAplicacao(
            'Profissional não encontrado ou inativo.',
            'PROFISSIONAL_INVALIDO'
        );
    }

    if (
        typeof clienteNome !== 'string' ||
        clienteNome.trim().length < 2 ||
        clienteNome.trim().length > 100
    ) {
        throw new ErroAplicacao(
            'Informe um nome válido de até 100 caracteres.',
            'CLIENTE_NOME_INVALIDO'
        );
    }

    if (
        typeof servico !== 'string' ||
        servico.trim().length < 2 ||
        servico.trim().length > 100
    ) {
        throw new ErroAplicacao(
            'Informe um serviço válido.',
            'SERVICO_INVALIDO'
        );
    }

    if (
        typeof valor !== 'number' ||
        !Number.isFinite(valor) ||
        valor < 0
    ) {
        throw new ErroAplicacao(
            'Informe um valor válido para o serviço.',
            'VALOR_INVALIDO'
        );
    }

    if (
        typeof pagamentoForma !== 'string' ||
        pagamentoForma.length > 50
    ) {
        throw new ErroAplicacao(
            'Forma de pagamento inválida.',
            'PAGAMENTO_INVALIDO'
        );
    }

    const nomeCliente = clienteNome.trim();
    const nomeServico = servico.trim();
    const novaDataProf = `${data}#${profissionalId}`;

    const { db, admin } = obterFirebase(deps);

    const agendamentoRef = db
        .collection('agendamentos')
        .doc(agendamentoId);

    const agendamentosQuery = db
        .collection('agendamentos')
        .where('dataISO', '==', data);

    const horariosQuery = db
        .collection('horarios_ocupados')
        .where('dataProf', '==', novaDataProf);

    const resultado = await db.runTransaction(async (transaction) => {

        // 1. Busca o agendamento original.
        const agendamentoSnap = await transaction.get(agendamentoRef);

        if (!agendamentoSnap.exists) {
            throw new ErroAplicacao(
                'Agendamento não encontrado.',
                'AGENDAMENTO_NAO_ENCONTRADO',
                404
            );
        }

        const agendamentoAtual = agendamentoSnap.data();

        // 2. Identifica os dados antigos.
        const dataAntiga = agendamentoAtual.dataISO;
        const horaAntiga = agendamentoAtual.hora;
        const profissionalAntigo = agendamentoAtual.profissional;

        const dataProfAntiga =
            agendamentoAtual.diaProf ||
            `${dataAntiga}#${profissionalAntigo}`;

        const horarioIdAntigo =
            `slot_${dataAntiga}_${horaAntiga}_${profissionalAntigo}`;

        const horarioIdNovo =
            `slot_${data}_${hora}_${profissionalId}`;

        const horarioRefAntigo = db
            .collection('horarios_ocupados')
            .doc(horarioIdAntigo);

        const horarioRefNovo = db
            .collection('horarios_ocupados')
            .doc(horarioIdNovo);

        const horariosAntigosQuery = db
            .collection('horarios_ocupados')
            .where('dataProf', '==', dataProfAntiga);

        // 3. Faz todas as leituras antes das gravações.
        const [
            horarioAntigoSnap,
            horarioNovoSnap,
            horariosNovosSnap,
            agendamentosNovosSnap,
            horariosAntigosSnap
        ] = await Promise.all([
            transaction.get(horarioRefAntigo),
            transaction.get(horarioRefNovo),
            transaction.get(horariosQuery),
            transaction.get(agendamentosQuery),
            transaction.get(horariosAntigosQuery)
        ]);

        const mesmoHorario =
            dataAntiga === data &&
            horaAntiga === hora &&
            profissionalAntigo === profissionalId;

        // 4. Verifica se o novo horário pertence a outro agendamento.
        const horarioOcupado = horariosNovosSnap.docs.some((documento) => {
            const registro = documento.data();

            return (
                registro.hora === hora &&
                registro.status === 'ocupado' &&
                registro.agendamentoId !== agendamentoId
            );
        });

        const outroAgendamento = agendamentosNovosSnap.docs.some((documento) => {
            if (documento.id === agendamentoId) {
                return false;
            }

            const registro = documento.data();

            return (
                registro.profissional === profissionalId &&
                registro.hora === hora
            );
        });

        const documentoNovoPertenceAOutro =
            horarioNovoSnap.exists &&
            horarioNovoSnap.data().agendamentoId !== agendamentoId;

        if (
            !mesmoHorario &&
            (horarioOcupado || outroAgendamento || documentoNovoPertenceAOutro)
        ) {
            throw new ErroAplicacao(
                'Este horário já foi reservado. Escolha outro.',
                'HORARIO_INDISPONIVEL',
                409
            );
        }

        // 5. Atualiza os dados do agendamento.
        const atualizacao = {
            dataISO: data,
            hora,
            profissional: profissionalId,
            diaProf: novaDataProf,
            barbeiroNome: profissional.nome,

            clienteNome: nomeCliente,
            cliente: nomeCliente,

            servico: nomeServico,
            servicoNome: nomeServico,
            servicoValor: valor,
            valor,
            total: valor + (Number(agendamentoAtual.totalProdutos) || 0),

            pagamentoForma,

            updatedAt: admin.firestore.FieldValue.serverTimestamp()
        };

        // 6. Libera o horário antigo se ele mudou.
        if (!mesmoHorario && horarioAntigoSnap.exists) {
            transaction.delete(horarioRefAntigo);
        }

        // 7. Cria ou atualiza a reserva do novo horário.
        if (!mesmoHorario || !horarioNovoSnap.exists) {
            transaction.set(horarioRefNovo, {
                dataProf: novaDataProf,
                data,
                hora,
                profissionalId,
                status: 'ocupado',
                agendamentoId,
                createdAt: admin.firestore.FieldValue.serverTimestamp()
            });
        }

        // 8. Atualiza o agendamento original.
        transaction.update(agendamentoRef, atualizacao);

        return {
            id: agendamentoId,
            data,
            hora,
            profissional: profissional.nome,
            clienteNome: nomeCliente,
            servico: nomeServico,
            valor,
            pagamentoForma
        };
    });

    return resultado;
}

/*
 * Cancela um agendamento pelo painel administrativo.
 *
 * Exclui o agendamento e libera o horário ocupado
 * dentro de uma única transação do Firestore.
 */
async function cancelarAgendamentoAdmin(agendamentoId, deps) {

    if (
        typeof agendamentoId !== 'string' ||
        !agendamentoId.trim()
    ) {
        throw new ErroAplicacao(
            'Identificador do agendamento inválido.',
            'AGENDAMENTO_ID_INVALIDO'
        );
    }

    const { db, admin } = obterFirebase(deps);

    const agendamentoRef = db
        .collection('agendamentos')
        .doc(agendamentoId);

    const resultado = await db.runTransaction(async (transaction) => {

        // 1. Busca o agendamento.
        const agendamentoSnap = await transaction.get(agendamentoRef);

        if (!agendamentoSnap.exists) {
            throw new ErroAplicacao(
                'Agendamento não encontrado.',
                'AGENDAMENTO_NAO_ENCONTRADO',
                404
            );
        }

        const agendamento = agendamentoSnap.data();

        // 2. Identifica o horário ocupado.
        const data = agendamento.dataISO;
        const hora = agendamento.hora;
        const profissionalId = agendamento.profissional;

        if (!data || !hora || !profissionalId) {
            throw new ErroAplicacao(
                'Não foi possível identificar o horário do agendamento.',
                'DADOS_AGENDAMENTO_INVALIDOS'
            );
        }

        const horarioId =
            `slot_${data}_${hora}_${profissionalId}`;

        const horarioRef = db
            .collection('horarios_ocupados')
            .doc(horarioId);

        // 3. Busca o slot antes de realizar gravações.
        const horarioSnap = await transaction.get(horarioRef);

        // 4. Exclui o agendamento.
        transaction.delete(agendamentoRef);

        // 5. Exclui o slot somente se pertencer a este agendamento.
        if (
            horarioSnap.exists &&
            horarioSnap.data().agendamentoId === agendamentoId
        ) {
            transaction.delete(horarioRef);
        }

        return {
            id: agendamentoId,
            data,
            hora,
            profissional: profissionalId
        };
    });

    return resultado;
}




// Exporta o serviço e a classe de erro para uso no controller.
// As funções puras também são exportadas para os testes
// automatizados (tests/agendamentoService.test.js). Elas não
// acessam o Firestore e podem ser testadas sem credencial.
module.exports = {
    criarAgendamento,
    criarAgendamentoAdmin,
    editarAgendamentoAdmin,
    cancelarAgendamentoAdmin,
    ErroAplicacao,
    validarDataAgendamento,
    validarHorarioAgendamento,
    normalizarTelefone,
    formatarTelefone,
    obterDataAtual
};