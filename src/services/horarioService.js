
/*
 * SERVIÇO DE HORÁRIOS
 *
 * Responsabilidade:
 * Consultar os horários ocupados no Firestore.
 *
 * Este serviço não confirma nem cria agendamentos.
 * Ele apenas informa quais horários já estão ocupados.
 */

// Importa a conexão com o Firestore.
const { db } = require('../config/firebase');

/*
 * Lista os horários ocupados de um profissional em uma data.
 *
 * @param {string} data - Data no formato YYYY-MM-DD.
 * @param {string} profissionalId - Identificador do profissional.
 *
 * @returns {Promise<string[]>} Lista de horários ocupados.
 */
async function listarHorariosOcupados(data, profissionalId) {

    // Combina a data com o ID do profissional.
    // Exemplo: 2026-11-20#carlos.
    const dataProf = `${data}#${profissionalId}`;

    // Consulta no Firestore os documentos referentes
    // à data e ao profissional informados.
    const snapshot = await db
        .collection('horarios_ocupados')
        .where('dataProf', '==', dataProf)
        .get();

    // Transforma os documentos retornados em uma lista
    // contendo somente os horários com status "ocupado".
    const horariosOcupados = snapshot.docs
        .map(documento => documento.data())
        .filter(registro =>
            registro.status === 'ocupado' &&
            typeof registro.hora === 'string'
        )
        .map(registro => registro.hora);

    // Ordena os horários cronologicamente.
    horariosOcupados.sort();

    // Devolve a lista para quem chamou o serviço.
    return horariosOcupados;
}

// Exporta a função para utilização pelo controller.
module.exports = {
    listarHorariosOcupados
};
