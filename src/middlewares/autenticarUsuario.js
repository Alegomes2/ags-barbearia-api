
/*
 * MIDDLEWARE DE AUTENTICAÇÃO
 *
 * Responsabilidade:
 * Verificar se a requisição possui um token válido
 * emitido pelo Firebase Authentication.
 */

const { admin } = require('../config/firebase');

async function autenticarUsuario(req, res, next) {
    try {
        // Recupera o cabeçalho Authorization.
        const authorization = req.headers.authorization;

        // Verifica se o token foi enviado no formato Bearer.
        if (!authorization || !authorization.startsWith('Bearer ')) {
            return res.status(401).json({
                sucesso: false,
                mensagem: 'Autenticação necessária.'
            });
        }

        // Extrai o token enviado pelo site.
        const token = authorization.split(' ')[1];

        // Verifica a validade do token no Firebase.
        const usuario = await admin.auth().verifyIdToken(token);

        // Permite somente usuários autenticados anonimamente.
        if (usuario.firebase?.sign_in_provider !== 'anonymous') {
            return res.status(403).json({
                sucesso: false,
                mensagem: 'Tipo de autenticação não permitido.'
            });
        }

        // Disponibiliza os dados do usuário para os próximos middlewares.
        req.usuario = usuario;

        // Continua para o controller.
        next();

    } catch (erro) {
        console.error('Erro na autenticação:', erro.message);

        return res.status(401).json({
            sucesso: false,
            mensagem: 'Token inválido ou expirado.'
        });
    }
}

module.exports = autenticarUsuario;
