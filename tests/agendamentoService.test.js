/*
 * TESTES DO SERVIÇO DE AGENDAMENTOS
 *
 * Cobre as validações puras (data, horário, telefone, nome),
 * o cálculo via catálogo e o fluxo de criação com a transação
 * do Firestore simulada (mock).
 *
 * Não precisa de Firestore real nem de credencial: o banco falso
 * é injetado diretamente em criar(dados, { db, admin }).
 * O serviço só carrega src/config/firebase.js quando nenhuma
 * dependência é injetada, então importar o serviço aqui nunca
 * toca no Firebase real.
 *
 * NÃO usar vi.mock('../src/config/firebase') aqui: ele não
 * intercepta de forma confiável o require() CommonJS feito
 * dentro do serviço, e foi exatamente isso que fez uma execução
 * anterior gravar agendamentos de teste no Firestore real.
 *
 * Rodar com: npm test
 */

import { describe, it, expect, beforeEach } from 'vitest';

/*
 * Banco falso (fake) do Firebase, injetado explicitamente.
 *
 * O fake simula o mínimo que o agendamentoService usa:
 * - db.collection(nome).doc(id) e .where(campo, op, valor);
 * - db.collection('clientes') sem .where: devolve um objeto em
 *   forma de consulta (query), para que transaction.get() o
 *   reconheça como a consulta de clientes — é o mesmo caminho
 *   que o serviço usa em produção;
 * - db.runTransaction(fn), que executa fn com uma transação falsa;
 * - transaction.get(doc | query), .create, .update, .set e .delete;
 * - admin.firestore.FieldValue.serverTimestamp().
 *
 * O comportamento é controlado por `fake.state` em cada teste:
 * - slotExists: o documento slot_<data>_<hora>_<profissional> já existe;
 * - horariosDoDia: registros da coleção horarios_ocupados no dia;
 * - clientes: clientes já cadastrados (para o upsert por telefone).
 *
 * O fake NÃO persiste o que transaction.create grava: os
 * documentos criados não passam a "existir" para as leituras
 * seguintes. Isso é intencional e corresponde ao que os testes
 * descrevem via `fake.state` — por exemplo, o teste de ID
 * determinístico chama criarAgendamento duas vezes com os
 * mesmos dados e espera o mesmo ID, sem 409 na segunda chamada.
 */
const fake = (() => {
    const state = {
        slotExists: false,
        horariosDoDia: [],
        clientes: []
    };

    function docRef(collection, id) {
        return { _kind: 'doc', collection, id };
    }

    function queryRef(collection, field, value) {
        return { _kind: 'query', collection, field, value };
    }

    const transaction = {
        created: [],
        updated: [],
        setCalls: [],
        deleted: [],

        get: async (refOrQuery) => {
            if (!refOrQuery || typeof refOrQuery !== 'object') {
                return { docs: [] };
            }

            if (refOrQuery._kind === 'doc') {
                if (refOrQuery.collection === 'horarios_ocupados') {
                    return { exists: state.slotExists, data: () => undefined };
                }

                return { exists: false, data: () => undefined };
            }

            if (refOrQuery.collection === 'horarios_ocupados') {
                return {
                    docs: state.horariosDoDia.map((registro) => ({
                        data: () => registro
                    }))
                };
            }

            if (refOrQuery.collection === 'clientes') {
                return {
                    docs: state.clientes.map((cliente) => ({
                        id: cliente.id,
                        ref: docRef('clientes', cliente.id),
                        data: () => cliente
                    }))
                };
            }

            return { docs: [] };
        },

        create: (...args) => {
            transaction.created.push(args);
        },
        update: (...args) => {
            transaction.updated.push(args);
        },
        set: (...args) => {
            transaction.setCalls.push(args);
        },
        delete: (...args) => {
            transaction.deleted.push(args);
        }
    };

    const db = {
        collection: (name) => ({
            // Em forma de consulta: o serviço passa
            // db.collection('clientes') direto para transaction.get(),
            // que identifica a coleção por este campo.
            _kind: 'query',
            collection: name,
            doc: (id) => docRef(name, id === undefined ? 'cliente-auto-id' : id),
            where: (field, op, value) => queryRef(name, field, value)
        }),
        runTransaction: async (fn) => fn(transaction)
    };

    const admin = {
        firestore: {
            FieldValue: { serverTimestamp: () => 'server-timestamp' }
        }
    };

    return { state, db, admin, transaction };
})();

import agendamentoService from '../src/services/agendamentoService';

// Atalho: todo criarAgendamento dos testes recebe o banco falso
// injetado. Sem isso, o serviço carregaria o Firebase real.
function criar(dados) {
    return criarAgendamento(dados, { db: fake.db, admin: fake.admin });
}

const {
    criarAgendamento,
    validarDataAgendamento,
    validarHorarioAgendamento,
    normalizarTelefone,
    formatarTelefone,
    ErroAplicacao
} = agendamentoService;

// Data futura fixa para os testes não dependerem do dia atual.
const DATA_FUTURA = '2099-06-15';

const agendamentoValido = {
    data: DATA_FUTURA,
    hora: '10:00',
    profissionalId: 'carlos',
    clienteNome: 'João Silva',
    clienteTelefone: '+55 (21) 99999-8888',
    servico: 'Corte + Barba',
    produtos: ['Leave-in'],
    raclub: { status: 'nao' }
};

// Captura o erro lançado por uma função síncrona (ou falha se não lançar).
function capturarErroSync(fn) {
    try {
        fn();
    } catch (erro) {
        return erro;
    }

    throw new Error('Era esperado um erro, mas a função não lançou.');
}

// Captura o erro rejeitado por uma promessa (ou falha se resolver).
async function capturarErro(promise) {
    try {
        await promise;
    } catch (erro) {
        return erro;
    }

    throw new Error('Era esperado um erro, mas a promessa foi resolvida.');
}

beforeEach(() => {
    fake.state.slotExists = false;
    fake.state.horariosDoDia = [];
    fake.state.clientes = [];
    fake.transaction.created.length = 0;
    fake.transaction.updated.length = 0;
    fake.transaction.setCalls.length = 0;
    fake.transaction.deleted.length = 0;
});

describe('validarDataAgendamento', () => {
    it('aceita uma data futura válida', () => {
        expect(() => validarDataAgendamento(DATA_FUTURA)).not.toThrow();
    });

    it('rejeita formato diferente de YYYY-MM-DD', () => {
        const erro = capturarErroSync(() => validarDataAgendamento('15/06/2099'));

        expect(erro).toBeInstanceOf(ErroAplicacao);
        expect(erro.code).toBe('DATA_INVALIDA');
        expect(erro.statusCode).toBe(400);
    });

    it('rejeita mês ou dia sem dois dígitos', () => {
        const erro = capturarErroSync(() => validarDataAgendamento('2099-6-15'));

        expect(erro.code).toBe('DATA_INVALIDA');
    });

    it('rejeita data inexistente no calendário (30 de fevereiro)', () => {
        const erro = capturarErroSync(() => validarDataAgendamento('2099-02-30'));

        expect(erro.code).toBe('DATA_INEXISTENTE');
    });

    it('rejeita data passada', () => {
        const erro = capturarErroSync(() => validarDataAgendamento('2020-01-01'));

        expect(erro.code).toBe('DATA_PASSADA');
    });

    it('rejeita valor que não é string', () => {
        const erro = capturarErroSync(() => validarDataAgendamento(20990615));

        expect(erro.code).toBe('DATA_INVALIDA');
    });
});

describe('validarHorarioAgendamento', () => {
    it('aceita 09:00 (abertura) e 17:00 (último início)', () => {
        expect(() => validarHorarioAgendamento('09:00')).not.toThrow();
        expect(() => validarHorarioAgendamento('17:00')).not.toThrow();
    });

    it('rejeita horário antes da abertura (08:00)', () => {
        const erro = capturarErroSync(() => validarHorarioAgendamento('08:00'));

        expect(erro.code).toBe('HORARIO_FORA_EXPEDIENTE');
    });

    it('rejeita 18:00: o fechamento não é aceito como início', () => {
        const erro = capturarErroSync(() => validarHorarioAgendamento('18:00'));

        expect(erro.code).toBe('HORARIO_FORA_EXPEDIENTE');
    });

    it('rejeita horário fora do intervalo de 60 minutos (10:30)', () => {
        const erro = capturarErroSync(() => validarHorarioAgendamento('10:30'));

        expect(erro.code).toBe('HORARIO_FORA_EXPEDIENTE');
    });

    it('rejeita formato inválido (hora sem dois dígitos, hora impossível)', () => {
        expect(capturarErroSync(() => validarHorarioAgendamento('9:00')).code).toBe(
            'HORARIO_INVALIDO'
        );
        expect(capturarErroSync(() => validarHorarioAgendamento('24:00')).code).toBe(
            'HORARIO_INVALIDO'
        );
    });
});

describe('normalizarTelefone', () => {
    it('remove formatação e o código do Brasil (55)', () => {
        expect(normalizarTelefone('+55 (21) 99999-8888')).toBe('21999998888');
    });

    it('remove o 55 de número só com dígitos', () => {
        expect(normalizarTelefone('5521999998888')).toBe('21999998888');
    });

    it('mantém número de 10 dígitos sem código do país', () => {
        expect(normalizarTelefone('(21) 3333-4444')).toBe('2133334444');
    });

    it('retorna string vazia para valor que não é string', () => {
        expect(normalizarTelefone(undefined)).toBe('');
        expect(normalizarTelefone(21999998888)).toBe('');
    });
});

describe('formatarTelefone', () => {
    it('formata celular com 11 dígitos', () => {
        expect(formatarTelefone('21999998888')).toBe('(21) 99999-8888');
    });

    it('formata fixo com 10 dígitos', () => {
        expect(formatarTelefone('2133334444')).toBe('(21) 3333-4444');
    });

    it('normaliza antes de formatar (remove o 55)', () => {
        expect(formatarTelefone('+55 (21) 99999-8888')).toBe('(21) 99999-8888');
    });
});

describe('criarAgendamento', () => {
    it('cria o agendamento com IDs determinísticos e total do catálogo', async () => {
        const resultado = await criar(agendamentoValido);

        expect(resultado.id).toBe(`ag_${DATA_FUTURA}_10:00_carlos`);
        expect(resultado.profissional).toBe('Carlos');
        expect(resultado.clienteNome).toBe('João Silva');
        expect(resultado.clienteId).toBe('cliente-auto-id');
        // Corte + Barba (R$ 75,00) + Leave-in (R$ 39,99) = R$ 114,99.
        expect(resultado.pedido.total).toBe(114.99);
    });

    it('grava agendamento, slot ocupado e cliente novo na mesma transação', async () => {
        await criar(agendamentoValido);

        const criados = Object.fromEntries(
            fake.transaction.created.map(([ref, dados]) => [ref.id, dados])
        );

        expect(Object.keys(criados)).toHaveLength(3);
        expect(criados[`ag_${DATA_FUTURA}_10:00_carlos`].total).toBe(114.99);
        expect(criados[`ag_${DATA_FUTURA}_10:00_carlos`].clienteTelefone).toBe(
            '(21) 99999-8888'
        );
        expect(criados[`slot_${DATA_FUTURA}_10:00_carlos`].status).toBe('ocupado');
        expect(criados[`slot_${DATA_FUTURA}_10:00_carlos`].agendamentoId).toBe(
            `ag_${DATA_FUTURA}_10:00_carlos`
        );
        expect(criados['cliente-auto-id'].phone).toBe('(21) 99999-8888');
        expect(criados['cliente-auto-id'].name).toBe('João Silva');
    });

    it('gera o mesmo ID para os mesmos dados (ID determinístico)', async () => {
        const primeiro = await criar(agendamentoValido);

        fake.transaction.created.length = 0;

        const segundo = await criar(agendamentoValido);

        expect(segundo.id).toBe(primeiro.id);
        expect(segundo.id).toBe(`ag_${DATA_FUTURA}_10:00_carlos`);
    });

    it('rejeita com 409 HORARIO_INDISPONIVEL quando o slot já existe', async () => {
        fake.state.slotExists = true;

        const erro = await capturarErro(criar(agendamentoValido));

        expect(erro).toBeInstanceOf(ErroAplicacao);
        expect(erro.code).toBe('HORARIO_INDISPONIVEL');
        expect(erro.statusCode).toBe(409);
        expect(fake.transaction.created).toHaveLength(0);
    });

    it('rejeita com 409 quando há registro ocupado no mesmo horário', async () => {
        fake.state.horariosDoDia = [{ hora: '10:00', status: 'ocupado' }];

        const erro = await capturarErro(criar(agendamentoValido));

        expect(erro.code).toBe('HORARIO_INDISPONIVEL');
        expect(erro.statusCode).toBe(409);
    });

    it('não rejeita quando o horário ocupado é outro', async () => {
        fake.state.horariosDoDia = [{ hora: '11:00', status: 'ocupado' }];

        const resultado = await criar(agendamentoValido);

        expect(resultado.id).toBe(`ag_${DATA_FUTURA}_10:00_carlos`);
    });

    it('rejeita nome com menos de 2 caracteres', async () => {
        const erro = await capturarErro(
            criar({ ...agendamentoValido, clienteNome: 'A' })
        );

        expect(erro.code).toBe('CLIENTE_NOME_INVALIDO');
    });

    it('rejeita nome com mais de 100 caracteres', async () => {
        const erro = await capturarErro(
            criar({ ...agendamentoValido, clienteNome: 'A'.repeat(101) })
        );

        expect(erro.code).toBe('CLIENTE_NOME_INVALIDO');
    });

    it('rejeita telefone com 9 dígitos', async () => {
        const erro = await capturarErro(
            criar({ ...agendamentoValido, clienteTelefone: '999999999' })
        );

        expect(erro.code).toBe('CLIENTE_TELEFONE_INVALIDO');
    });

    it('rejeita profissional inexistente', async () => {
        const erro = await capturarErro(
            criar({ ...agendamentoValido, profissionalId: 'rodrigo' })
        );

        expect(erro.code).toBe('PROFISSIONAL_INVALIDO');
    });

    it('rejeita serviço fora do catálogo', async () => {
        const erro = await capturarErro(
            criar({ ...agendamentoValido, servico: 'Corte Diamante' })
        );

        expect(erro.code).toBe('CATALOGO_INVALIDO');
    });

    it('rejeita status do RA Club inválido', async () => {
        const erro = await capturarErro(
            criar({
                ...agendamentoValido,
                raclub: { status: 'vip' }
            })
        );

        expect(erro.code).toBe('RACLUB_INVALIDO');
    });

    it('reutiliza o cliente existente quando o telefone já está cadastrado', async () => {
        fake.state.clientes = [
            { id: 'cliente-123', phone: '(21) 99999-8888', name: 'João Silva' }
        ];

        const resultado = await criar(agendamentoValido);

        expect(resultado.clienteId).toBe('cliente-123');

        // Atualiza o cliente existente em vez de criar um novo.
        expect(fake.transaction.updated).toHaveLength(1);
        expect(fake.transaction.updated[0][0].id).toBe('cliente-123');
        expect(fake.transaction.updated[0][1].phone).toBe('(21) 99999-8888');

        // Só agendamento + slot foram criados; nenhum cliente novo.
        expect(fake.transaction.created).toHaveLength(2);
    });
});
