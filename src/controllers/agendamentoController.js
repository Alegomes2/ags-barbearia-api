
/*
 * CONTROLLER DE AGENDAMENTOS
 *
 * Recebe as requisições HTTP e encaminha os dados
 * para os serviços responsáveis pelas regras de negócio.
 */

const {
    criarAgendamento,
    criarAgendamentoAdmin,
    editarAgendamentoAdmin,
    cancelarAgendamentoAdmin
} = require('../services/agendamentoService');

/*
 * POST /api/agendamentos
 *
 * Criação de agendamento pelo site público.
 */
async function criar(req, res) {
    try {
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

        const {
            data,
            hora,
            profissionalId,
            clienteNome,
            clienteTelefone,
            servico,
            produtos,
            raclub
        } = req.body;

        if (
            !data ||
            !hora ||
            !profissionalId ||
            !clienteNome ||
            !clienteTelefone ||
            !servico
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Informe todos os dados obrigatórios do agendamento.',
                codigo: 'CAMPOS_OBRIGATORIOS'
            });
        }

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

        if (produtos !== undefined && !Array.isArray(produtos)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'A lista de produtos é inválida.',
                codigo: 'PRODUTOS_INVALIDOS'
            });
        }

        const agendamento = await criarAgendamento({
            data,
            hora,
            profissionalId,
            clienteNome,
            clienteTelefone,
            servico,
            produtos: produtos || [],
            raclub: raclub || { status: 'nao' }
        });

        return res.status(201).json({
            sucesso: true,
            mensagem: 'Agendamento realizado com sucesso!',
            agendamento
        });

    } catch (error) {
        return tratarErroAgendamento(error, res);
    }
}

/*
 * POST /api/agendamentos/admin
 *
 * Criação manual de agendamento pelo painel administrativo.
 */
async function criarAdmin(req, res) {
    try {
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

        const {
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            valor
        } = req.body;

        if (
            !data ||
            !hora ||
            !profissionalId ||
            !clienteNome ||
            !servico ||
            valor === undefined
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Informe todos os dados obrigatórios do agendamento.',
                codigo: 'CAMPOS_OBRIGATORIOS'
            });
        }

        const agendamento = await criarAgendamentoAdmin({
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            valor
        });

        return res.status(201).json({
            sucesso: true,
            mensagem: 'Agendamento administrativo criado com sucesso!',
            agendamento
        });

    } catch (error) {
        return tratarErroAgendamento(error, res);
    }
}


/*
 * PUT /api/agendamentos/admin/:id
 *
 * Edição completa de agendamento pelo painel administrativo.
 */
async function editarAdmin(req, res) {
    try {
        const { id } = req.params;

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

        const {
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            valor,
            pagamentoForma
        } = req.body;

        if (
            !data ||
            !hora ||
            !profissionalId ||
            !clienteNome ||
            !servico ||
            valor === undefined ||
            pagamentoForma === undefined
        ) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Informe todos os dados obrigatórios para editar o agendamento.',
                codigo: 'CAMPOS_OBRIGATORIOS'
            });
        }

        const agendamento = await editarAgendamentoAdmin(id, {
            data,
            hora,
            profissionalId,
            clienteNome,
            servico,
            valor,
            pagamentoForma
        });

        return res.status(200).json({
            sucesso: true,
            mensagem: 'Agendamento atualizado com sucesso!',
            agendamento
        });

    } catch (error) {
        return tratarErroAgendamento(error, res);
    }
}


/*
 * DELETE /api/agendamentos/admin/:id
 *
 * Cancelamento de agendamento pelo painel administrativo.
 */
async function cancelarAdmin(req, res) {
    try {
        const { id } = req.params;

        const agendamento = await cancelarAgendamentoAdmin(id);

        return res.status(200).json({
            sucesso: true,
            mensagem: 'Agendamento cancelado com sucesso!',
            agendamento
        });

    } catch (error) {
        return tratarErroAgendamento(error, res);
    }
}



/*
 * Centraliza o tratamento de erros dos dois fluxos.
 */
function tratarErroAgendamento(error, res) {

    if (error.statusCode && error.code) {
        return res.status(error.statusCode).json({
            sucesso: false,
            mensagem: error.message,
            codigo: error.code
        });
    }

    console.error('Erro inesperado ao criar agendamento:', error);

    return res.status(500).json({
        sucesso: false,
        mensagem: 'Não foi possível realizar o agendamento.',
        codigo: 'ERRO_INTERNO'
    });
}

module.exports = {
    criar,
    criarAdmin,
    editarAdmin,
    cancelarAdmin
};
