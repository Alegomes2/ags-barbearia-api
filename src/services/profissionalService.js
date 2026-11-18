
/*
 * SERVIÇO DE PROFISSIONAIS
 *
 * Responsabilidade:
 * Centralizar os dados e as operações relacionadas
 * aos profissionais da Barbearia Vitrine.
 *
 * Os IDs são identificadores permanentes.
 * Mesmo que o nome visível mude, o ID deve continuar igual.
 */

// Lista de profissionais disponíveis para atendimento.
const profissionais = [
    {
        id: 'carlos',
        nome: 'Carlos',
        ativo: true
    },
    {
        id: 'marcos',
        nome: 'Marcos',
        ativo: true
    }
];

/*
 * Retorna somente os profissionais que estão ativos.
 *
 * O método filter percorre a lista e mantém
 * apenas os registros cuja propriedade ativo seja true.
 */
function listarProfissionais() {
    return profissionais.filter(profissional => profissional.ativo);
}

/*
 * Procura um profissional pelo seu ID.
 *
 * O método find retorna o primeiro registro
 * que corresponde à condição informada.
 *
 * Caso não encontre, retorna undefined.
 */
function buscarProfissionalPorId(id) {
    return profissionais.find(profissional => profissional.id === id);
}

// Exporta as funções para utilização em outros arquivos.
module.exports = {
    listarProfissionais,
    buscarProfissionalPorId
};
