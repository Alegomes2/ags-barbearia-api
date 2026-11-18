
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

const { db, admin } = require('../config/firebase');
const { calcularPedido } = require('./catalogoService');
const { buscarProfissionalPorId } = require('./profissionalService');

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
async function criarAgendamento(dados) {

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

        // Monta o documento completo do agendamento.
        const novoAgendamento = {
            dataISO: data,
            hora,
            profissional: profissionalId,
            diaProf: dataProf,
            barbeiroNome: profissional.nome,

            clienteNome: clienteNome.trim(),
            cliente: clienteNome.trim(),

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
            pedido
        };
    });

    return resultado;
}

// Exporta o serviço e a classe de erro para uso no controller.
module.exports = {
    criarAgendamento,
    ErroAplicacao
};
