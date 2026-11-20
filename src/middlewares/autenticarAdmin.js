
const { admin, db } = require('../config/firebase');

async function autenticarAdmin(req, res, next) {
    try {
        const authorization = req.headers.authorization;

        if (!authorization || !authorization.startsWith('Bearer ')) {
            return res.status(401).json({
                sucesso: false,
                mensagem: 'Autenticação necessária.'
            });
        }

        const token = authorization.split(' ')[1];

        const usuario = await admin.auth().verifyIdToken(token);

        const adminRef = db.collection('admins').doc(usuario.uid);
        const adminDoc = await adminRef.get();

        if (!adminDoc.exists || adminDoc.data().ativo !== true) {
            return res.status(403).json({
                sucesso: false,
                mensagem: 'Acesso permitido somente para administradores ativos.'
            });
        }

        req.usuario = usuario;
        req.admin = adminDoc.data();

        next();

    } catch (erro) {
        console.error('Erro na autenticação administrativa:', erro.message);

        return res.status(401).json({
            sucesso: false,
            mensagem: 'Token inválido ou expirado.'
        });
    }
}

module.exports = autenticarAdmin;
