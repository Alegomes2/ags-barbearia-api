/*
 * TESTES DO SERVIÇO DE CATÁLOGO
 *
 * Cobre a validação de serviços/produtos contra os catálogos
 * oficiais e o cálculo de valores em centavos.
 *
 * Não precisa de Firestore nem de credencial: o serviço só
 * depende dos catálogos locais (src/data/servicos.js e
 * src/data/produtos.js).
 *
 * Rodar com: npm test
 */

import { describe, it, expect } from 'vitest';
import catalogoService from '../src/services/catalogoService';

const { calcularPedido, validarServico, validarProdutos, paraCentavos } =
    catalogoService;

describe('paraCentavos', () => {
    it('converte R$ 39,99 em 3999 centavos', () => {
        expect(paraCentavos(39.99)).toBe(3999);
    });

    it('converte R$ 34,99 em 3499 centavos (sem erro de ponto flutuante)', () => {
        // 34.99 * 100 em ponto flutuante dá 3498.999...; o arredondamento corrige.
        expect(paraCentavos(34.99)).toBe(3499);
    });

    it('converte valores inteiros (R$ 75,00 em 7500 centavos)', () => {
        expect(paraCentavos(75)).toBe(7500);
    });
});

describe('validarServico', () => {
    it('retorna nome e valor em centavos do serviço do catálogo', () => {
        expect(validarServico('Corte + Barba')).toEqual({
            nome: 'Corte + Barba',
            valor: 7500
        });
    });

    it('aceita o nome do serviço com espaços extras', () => {
        expect(validarServico('  Corte + Barba  ').nome).toBe('Corte + Barba');
    });

    it('rejeita serviço inexistente no catálogo', () => {
        expect(() => validarServico('Corte Diamante')).toThrow(
            'O serviço selecionado não está disponível.'
        );
    });

    it('rejeita nome vazio ou não informado', () => {
        expect(() => validarServico('')).toThrow('Informe um serviço válido.');
        expect(() => validarServico('   ')).toThrow('Informe um serviço válido.');
        expect(() => validarServico(undefined)).toThrow('Informe um serviço válido.');
    });
});

describe('validarProdutos', () => {
    it('retorna os produtos com os preços oficiais em centavos', () => {
        expect(validarProdutos(['Leave-in', 'Balm Para Barba'])).toEqual([
            { nome: 'Leave-in', preco: 3999 },
            { nome: 'Balm Para Barba', preco: 3999 }
        ]);
    });

    it('ignora o preço enviado pelo navegador e usa o do catálogo', () => {
        const [produto] = validarProdutos([{ nome: 'Leave-in', preco: 0.01 }]);

        expect(produto.preco).toBe(3999);
    });

    it('aceita lista vazia de produtos', () => {
        expect(validarProdutos([])).toEqual([]);
    });

    it('rejeita produto inexistente informando o nome no erro', () => {
        expect(() => validarProdutos(['Shampoo Mágico'])).toThrow(
            'Produto não encontrado: Shampoo Mágico'
        );
    });

    it('rejeita lista de produtos que não é um array', () => {
        expect(() => validarProdutos('Leave-in')).toThrow(
            'A lista de produtos é inválida.'
        );
    });

    it('rejeita item sem nome válido', () => {
        expect(() => validarProdutos([{}])).toThrow(
            'Foi informado um produto inválido.'
        );
        expect(() => validarProdutos([null])).toThrow(
            'Foi informado um produto inválido.'
        );
    });
});

describe('calcularPedido', () => {
    it('calcula o total só com o serviço (R$ 75,00)', () => {
        expect(calcularPedido('Corte + Barba', [])).toEqual({
            servico: { nome: 'Corte + Barba', valor: 75 },
            produtos: [],
            totalProdutos: 0,
            total: 75
        });
    });

    it('soma serviço + produto em centavos, sem erro de ponto flutuante', () => {
        // 7500 + 3999 = 11499 centavos -> R$ 114,99.
        const pedido = calcularPedido('Corte + Barba', ['Leave-in']);

        expect(pedido.servico.valor).toBe(75);
        expect(pedido.totalProdutos).toBe(39.99);
        expect(pedido.total).toBe(114.99);
    });

    it('soma dois produtos com centavos (R$ 34,99 + R$ 34,99 = R$ 69,98)', () => {
        const pedido = calcularPedido('Acabamento', [
            'Pomada Modeladora - Efeito Teia',
            'Pomada Modeladora - Efeito Seco'
        ]);

        expect(pedido.totalProdutos).toBe(69.98);
        expect(pedido.total).toBe(89.98); // R$ 20,00 + R$ 69,98.
    });

    it('rejeita serviço inexistente', () => {
        expect(() => calcularPedido('Corte Diamante', [])).toThrow(
            'O serviço selecionado não está disponível.'
        );
    });

    it('rejeita produto inexistente', () => {
        expect(() => calcularPedido('Corte + Barba', ['Shampoo Mágico'])).toThrow(
            'Produto não encontrado: Shampoo Mágico'
        );
    });
});
