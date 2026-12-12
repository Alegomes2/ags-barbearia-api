
/*
 * SERVIÇO DE VALIDAÇÃO DO CATÁLOGO
 *
 * Responsabilidade:
 * Validar os serviços e produtos escolhidos pelo cliente
 * e calcular os valores utilizando os catálogos oficiais.
 *
 * Importante:
 * Não confiamos nos preços enviados pelo navegador.
 * Os valores sempre são recuperados do catálogo do backend.
 */

// Importa as funções responsáveis por localizar
// serviços e produtos nos respectivos catálogos.
const { buscarServicoPorNome } = require('../data/servicos');
const { buscarProdutoPorNome } = require('../data/produtos');

/*
 * Converte um valor monetário para centavos.
 *
 * Exemplo:
 * R$ 39,99 passa a ser 3999.
 *
 * Trabalhar com números inteiros evita problemas
 * de precisão em operações com valores decimais.
 */
function paraCentavos(valor) {
    return Math.round(valor * 100);
}

/*
 * Valida o serviço escolhido pelo cliente.
 *
 * Recebe o nome do serviço e procura no catálogo oficial.
 * Se não encontrar, interrompe o processamento.
 */
function validarServico(nomeServico) {
    // Verifica se o nome foi informado corretamente.
    if (typeof nomeServico !== 'string' || !nomeServico.trim()) {
        throw new Error('Informe um serviço válido.');
    }

    // Busca o serviço no catálogo do backend.
    const servicoEncontrado = buscarServicoPorNome(nomeServico);

    // Impede a utilização de serviços inexistentes.
    if (!servicoEncontrado) {
        throw new Error('O serviço selecionado não está disponível.');
    }

    // Retorna o nome e o preço oficiais.
    return {
        nome: servicoEncontrado.nome.trim(),
        valor: paraCentavos(servicoEncontrado.valor)
    };
}

/*
 * Valida os produtos escolhidos pelo cliente.
 *
 * Recebe uma lista de nomes ou objetos com a propriedade nome.
 * Os preços enviados pelo navegador são ignorados.
 */
function validarProdutos(produtosSelecionados = []) {
    // Garante que o formato recebido seja uma lista.
    if (!Array.isArray(produtosSelecionados)) {
        throw new Error('A lista de produtos é inválida.');
    }

    // Percorre todos os produtos selecionados.
    return produtosSelecionados.map(item => {
        // Aceita tanto um nome diretamente quanto
        // um objeto que contenha a propriedade nome.
        const nomeProduto = typeof item === 'string'
            ? item
            : item?.nome;

        // Verifica se o produto foi informado corretamente.
        if (typeof nomeProduto !== 'string' || !nomeProduto.trim()) {
            throw new Error('Foi informado um produto inválido.');
        }

        // Busca o produto no catálogo oficial.
        const produtoEncontrado = buscarProdutoPorNome(nomeProduto);

        // Impede a utilização de produtos inexistentes.
        if (!produtoEncontrado) {
            throw new Error(`Produto não encontrado: ${nomeProduto}`);
        }

        // Retorna os dados oficiais do produto.
        return {
            nome: produtoEncontrado.nome.trim(),
            preco: paraCentavos(produtoEncontrado.preco)
        };
    });
}

/*
 * Calcula os valores oficiais de um pedido.
 *
 * Recebe:
 * - nomeServico: nome do serviço escolhido.
 * - produtosSelecionados: lista de produtos adicionais.
 *
 * Retorna:
 * - serviço validado;
 * - produtos validados;
 * - total dos produtos;
 * - valor total do pedido.
 *
 * Todos os valores monetários são retornados em centavos.
 */
function calcularPedido(nomeServico, produtosSelecionados = []) {
    // Valida o serviço escolhido.
    const servico = validarServico(nomeServico);

    // Valida os produtos selecionados.
    const produtos = validarProdutos(produtosSelecionados);

    // Soma os preços de todos os produtos em centavos.
    const totalProdutos = produtos.reduce(
        (total, produto) => total + produto.preco,
        0
    );

    // Soma o valor do serviço com os produtos.
    const total = servico.valor + totalProdutos;

    // Retorna todos os dados calculados.
    return {
        servico: {
            nome: servico.nome,
            valor: servico.valor / 100
        },

        produtos: produtos.map(produto => ({
            nome: produto.nome,
            preco: produto.preco / 100
        })),

        totalProdutos: totalProdutos / 100,
        total: total / 100
    };
}

// Exporta a função principal para utilização
// pelo controller de agendamentos.
// As funções puras também são exportadas para
// os testes automatizados (tests/catalogoService.test.js).
module.exports = {
    calcularPedido,
    validarServico,
    validarProdutos,
    paraCentavos
};
