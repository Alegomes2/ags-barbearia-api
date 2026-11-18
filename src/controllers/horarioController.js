
/*
 * CONTROLLER DE HORÁRIOS
 *
 * Responsabilidade:
 * Receber os parâmetros da requisição,
 * validar os dados e chamar o serviço de horários.
 */

const horarioService = require('../services/horarioService');
const profissionalService = require('../services/profissionalService');

/*
 * Verifica se a data recebida existe no calendário.
 *
 * Além de verificar o formato YYYY-MM-DD,
 * impede datas inválidas como 2026-02-30.
 */
function validarData(data) {

    // Verifica se a data possui o formato esperado.
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        return false;
    }

    // Separa ano, mês e dia para validar o calendário.
    const [ano, mes, dia] = data.split('-').map(Number);

    // Cria uma data em UTC para evitar problemas de fuso horário.
    const dataConvertida = new Date(Date.UTC(ano, mes - 1, dia));

    // Compara os valores originais com os valores convertidos.
    return (
        dataConvertida.getUTCFullYear() === ano &&
        dataConvertida.getUTCMonth() === mes - 1 &&
        dataConvertida.getUTCDate() === dia
    );
}

/*
 * GET /api/horarios/ocupados
 *
 * Parâmetros esperados:
 * data=2026-11-20
 * profissionalId=carlos
 */
async function listarOcupados(req, res) {

    try {
        // Extrai os parâmetros enviados pela URL.
        const { data, profissionalId } = req.query;

        if (
    typeof data !== 'string' ||
    typeof profissionalId !== 'string' ||
    !data.trim() ||
    !profissionalId.trim()
) {
    return res.status(400).json({
        sucesso: false,
        mensagem: 'Informe uma data e um profissional válidos.'
    });
}
        // Valida se a data está no formato e calendário corretos.
        if (!validarData(data)) {
            return res.status(400).json({
                sucesso: false,
                mensagem: 'Data inválida. Utilize o formato YYYY-MM-DD.'
            });
        }

        // Verifica se o profissional existe e está ativo.
        const profissional = profissionalService.buscarProfissionalPorId(
            profissionalId
        );

        if (!profissional || !profissional.ativo) {
            return res.status(404).json({
                sucesso: false,
                mensagem: 'Profissional não encontrado ou inativo.'
            });
        }

        // Consulta os horários ocupados no serviço.
        const horarios = await horarioService.listarHorariosOcupados(
            data,
            profissionalId
        );

        // Retorna os horários encontrados.
        return res.status(200).json({
            sucesso: true,
            data,
            profissional: {
                id: profissional.id,
                nome: profissional.nome
            },
            quantidade: horarios.length,
            horariosOcupados: horarios
        });

    } catch (error) {
        // Registra o erro para investigação no terminal.
        console.error('Erro ao consultar horários:', error);

        // Retorna uma resposta de erro ao consumidor da API.
        return res.status(500).json({
            sucesso: false,
            mensagem: 'Erro interno ao consultar horários.'
        });
    }
}

// Exporta o controller para utilização nas rotas.
module.exports = {
    listarOcupados
};
