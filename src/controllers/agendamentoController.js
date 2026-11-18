
/*
 * CONTROLLER DE AGENDAMENTOS
 *
 * Responsabilidade:
 * Receber as requisições HTTP relacionadas aos agendamentos,
 * verificar os dados básicos e chamar o serviço responsável
 * pelas regras de negócio.
 *
 * O controller não acessa diretamente o Firestore.
 * Ele também transforma os erros do service em respostas HTTP.
 */

const agendamentoService = require('../services/agendamentoService');

const {
    criarAgendamento,
    ErroAplicacao
} = require('../services/agendamentoService');

/*
 * POST /api/agendamentos
 *
 * Fluxo:
 * 1. Verifica se o corpo da requisição é válido.
 * 2. Confere os campos obrigatórios.
 * 3. Valida os formatos básicos.
 * 4. Chama o serviço de agendamentos.
 * 5. Retorna sucesso ou trata o erro recebido.
 */
async function criar(req, res) {
    try {
        // Garante que o corpo recebido seja um objeto válido.
        if (
            !req.body ||
            typeof req.body !== 'object' ||
            Array.isArray(req.body)
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Dados do agendamento inválidos.',
                codigo: 'DADOS_INVALIDOS'
            });
        }

        // Extrai os dados enviados pelo site.
        const {
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            produtos,
            raclub
        } = req.body;

        // Verifica se os campos obrigatórios foram informados.
        if (
            !data ||
            !hora ||
            !profissionalId ||
            !clienteNome ||
            !servico
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Informe todos os dados obrigatórios do agendamento.',
                codigo: 'CAMPOS_OBRIGATORIOS'
            });
        }

        // Confere o formato básico do horário.
        // As regras de expediente são verificadas no service.
        if (
            typeof hora !== 'string' ||
            !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Horário inválido. Utilize HH:MM.',
                codigo: 'HORARIO_INVALIDO'
            });
        }

        // Produtos é opcional, mas precisa ser um array quando enviado.
        if (produtos !== undefined && !Array.isArray(produtos)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'A lista de produtos é inválida.',
                codigo: 'PRODUTOS_INVALIDOS'
            });
        }

        // Encaminha os dados ao service.
        // Os valores padrão são aplicados quando os campos opcionais
        // não são enviados pelo site.
        const agendamento = await agendamentoService.criarAgendamento({
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            produtos: produtos || [],
            raclub: raclub || { status: 'nao' }
        });

        // HTTP 201 indica que o agendamento foi criado.
        return res.status(201).json({
            sucesso: true,
            mensagem: 'Agendamento realizado com sucesso!',
            agendamento
        });

    } catch (error) {
        /*
         * Erros esperados:
         * O service utiliza a classe ErroAplicacao para informar
         * o status HTTP e o código correspondente.
         *
         * Não precisamos comparar mensagens de texto.
         */
        if (error.statusCode && error.code) {
            return res.status(error.statusCode).json({
                sucesso: false,
                mensagem: error.message,
                codigo: error.code
            });
        }

        if (error instanceof ErroAplicacao) {
    return res.status(error.statusCode).json({
        sucesso: false,
        mensagem: error.message,
        codigo: error.code
    });
}

        /*
         * Erros inesperados:
         * São registrados no terminal porque podem indicar
         * problemas de infraestrutura, Firestore ou programação.
         *
         * Não enviamos detalhes internos ao navegador.
         */
        console.error('Erro inesperado ao criar agendamento:', error);

        return res.status(500).json({
            sucesso: false,
            mensagem: 'Não foi possível realizar o agendamento.',
            codigo: 'ERRO_INTERNO'
        });
    }
}

// Exporta o controller para utilização nas rotas.
module.exports = {
    criar
};
