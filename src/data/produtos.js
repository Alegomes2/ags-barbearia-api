
/*
 * CATÁLOGO DE PRODUTOS
 *
 * Responsabilidade:
 * Centralizar os produtos adicionais vendidos
 * pela barbearia e seus respectivos preços.
 *
 * O backend utiliza esse catálogo para validar
 * os produtos escolhidos durante um agendamento.
 */

const produtos = [
    { nome: 'Pomada Líquida DA Force MEN', preco: 39.99 },
    { nome: 'Leave-in', preco: 39.99 },
    { nome: 'Tônico Capilar Dom Pelo', preco: 49.99 },
    { nome: 'Balm Para Barba', preco: 39.99 },
    { nome: 'Pomada Modeladora - Efeito Teia', preco: 34.99 },
    { nome: 'Pomada Modeladora - Efeito Seco', preco: 34.99 }
];

// Procura um produto pelo nome.
// Retorna o produto encontrado ou undefined.
function buscarProdutoPorNome(nome) {
    return produtos.find(
        produto => produto.nome.trim() === nome?.trim()
    );
}

// Exporta o catálogo e a função de busca.
module.exports = {
    produtos,
    buscarProdutoPorNome
};
