
/*
 * CONTROLLER DE PROFISSIONAIS
 *
 * Responsabilidade:
 * Receber as requisições HTTP relacionadas aos profissionais,
 * chamar o serviço responsável e devolver a resposta ao cliente.
 */

const profissionalService = require('../services/profissionalService');

/*
 * GET /api/profissionais
 *
 * Retorna a lista de profissionais ativos.
 */
function listar(req, res) {
    try {
        // Solicita ao serviço a lista de profissionais.
        const profissionais = profissionalService.listarProfissionais();

        // Retorna os dados no formato JSON com status HTTP 200.
        return res.status(200).json({
            sucesso: true,
            quantidade: profissionais.length,
            profissionais
        });

    } catch (error) {
        // Registra o erro no terminal para facilitar o diagnóstico.
        console.error('Erro ao listar profissionais:', error);

        // Informa que ocorreu um erro interno no servidor.
        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro ao consultar profissionais.'
        });
    }
}

// Exporta o controller para ser utilizado pelas rotas.
module.exports = {
    listar
};
