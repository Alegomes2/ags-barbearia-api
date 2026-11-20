
const express = require('express');
const router = express.Router();

const autenticarAdmin = require('../middlewares/autenticarAdmin');

router.get('/me', autenticarAdmin, (req, res) => {
    return res.status(200).json({
        sucesso: true,
        mensagem: 'Administrador autenticado com sucesso.',
        usuario: {
            uid: req.usuario.uid,
            email: req.usuario.email
        }
    });
});

module.exports = router;
