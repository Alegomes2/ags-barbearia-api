
/*
 * ROTAS DE HORÁRIOS
 *
 * Responsabilidade:
 * Definir os endereços HTTP utilizados
 * para consultar a disponibilidade da agenda.
 */

const express = require('express');
const router = express.Router();

// Importa o controller que processa as requisições.
const horarioController = require('../controllers/horarioController');

// GET /api/horarios/ocupados
// Consulta os horários ocupados de um profissional em uma data.
router.get('/ocupados', horarioController.listarOcupados);

// Exporta as rotas para o servidor principal.
module.exports = router;
