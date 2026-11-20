
/*
 * ROTAS DE AGENDAMENTOS
 *
 * Define os endpoints HTTP para criação
 * e edição de agendamentos.
 */

const express = require('express');
const router = express.Router();

const agendamentoController = require('../controllers/agendamentoController');

const autenticarUsuario = require('../middlewares/autenticarUsuario');
const autenticarAdmin = require('../middlewares/autenticarAdmin');

// POST /api/agendamentos
// Criação pelo site público.
router.post(
    '/',
    autenticarUsuario,
    agendamentoController.criar
);

// POST /api/agendamentos/admin
// Criação manual pelo painel administrativo.
router.post(
    '/admin',
    autenticarAdmin,
    agendamentoController.criarAdmin
);

// PUT /api/agendamentos/admin/:id
// Edição completa pelo painel administrativo.
router.put(
    '/admin/:id',
    autenticarAdmin,
    agendamentoController.editarAdmin
);

// DELETE /api/agendamentos/admin/:id
// Cancelamento pelo painel administrativo.
router.delete(
    '/admin/:id',
    autenticarAdmin,
    agendamentoController.cancelarAdmin
);

module.exports = router;
