
/*
 * ROTAS DE PROFISSIONAIS
 *
 * Responsabilidade:
 * Definir os endereços HTTP disponíveis para
 * consultar os profissionais da barbearia.
 */

const express = require('express');
const router = express.Router();

// Importa as funções responsáveis pelo processamento das requisições.
const profissionalController = require('../controllers/profissionalController');

// GET /api/profissionais
// Encaminha a requisição para o controller de listagem.
router.get('/', profissionalController.listar);

// Disponibiliza as rotas para o servidor principal.
module.exports = router;
