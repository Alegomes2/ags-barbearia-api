
/*
 * ROTAS DE AGENDAMENTOS
 *
 * Responsabilidade:
 * Definir os endpoints HTTP utilizados
 * para criar e gerenciar agendamentos.
 */

const express = require('express');
const router = express.Router();

// Importa o controller.
const agendamentoController = require('../controllers/agendamentoController');

// Importa o middleware de autenticação.
const autenticarUsuario = require('../middlewares/autenticarUsuario');

// POST /api/agendamentos
// Primeiro verifica o token; depois executa o controller.
router.post('/', autenticarUsuario, agendamentoController.criar);

module.exports = router;
