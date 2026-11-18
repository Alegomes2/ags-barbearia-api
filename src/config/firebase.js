
const admin = require('firebase-admin');

// Importa as credenciais privadas da conta de serviço.
// Este arquivo fica somente no backend e nunca deve ser publicado.
const serviceAccount = require('../../serviceAccountKey.json');

// Inicializa o Firebase Admin SDK.
// Ele permite que nosso backend acesse os serviços do Firebase.
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

// Cria a conexão com o banco de dados Firestore.
const db = admin.firestore();

// Exporta o banco e o Admin SDK para serem utilizados
// pelos controllers e services do restante da aplicação.
module.exports = {
    db,
    admin
};
