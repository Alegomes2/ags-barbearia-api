
const admin = require('firebase-admin');

// Verifica se as credenciais foram configuradas no ambiente.
let serviceAccount;

if (process.env.FIREBASE_SERVICE_ACCOUNT) {
    // Produção: carrega as credenciais da variável de ambiente.
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT);
} else {
    // Desenvolvimento local: utiliza o arquivo JSON privado.
    serviceAccount = require('../../serviceAccountKey.json');
}

// Inicializa o Firebase Admin SDK.
admin.initializeApp({
    credential: admin.credential.cert(serviceAccount)
});

// Cria a conexão com o Firestore.
const db = admin.firestore();

// Exporta o banco e o Admin SDK.
module.exports = {
    db,
    admin
};
