
const express = require('express');
const cors = require('cors');
require('dotenv').config();

// Importa a conexão com o Firebase.
const { db } = require('./config/firebase');

// Importa as rotas relacionadas aos profissionais.
const profissionalRoutes = require('./routes/profissionalRoutes');

// Importa as rotas responsáveis pela consulta de horários.
const horarioRoutes = require('./routes/horarioRoutes');

// Importa as rotas de agendamentos.
const agendamentoRoutes = require('./routes/agendamentoRoutes');

// Importa as rotas do Admin
const adminRoutes = require('./routes/adminRoutes');

// Importa as rotas relacionadas aos clientes.
// const clienteRoutes = require('./routes/clienteRoutes');

const app = express();

// Domínios autorizados a acessar a API.
const allowedOrigins = [
    'https://ags-barbearia-site.vercel.app',
    'https://ags-barbearia-admin.vercel.app',
    'http://localhost:5500'
];

// Configuração de segurança CORS.
app.use(cors({
    origin: (origin, callback) => {
        // Permite ferramentas sem origem de navegador, como Postman e chamadas servidor-servidor.
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }

        return callback(new Error('Origem não permitida pelo CORS'));
    }
}));

// Permite que o Express interprete requisições com JSON.
app.use(express.json());

// Registra o endpoint POST /api/agendamentos.
app.use('/api/agendamentos', agendamentoRoutes);

// Registra o endpoint POST /api/Admin
app.use('/api/admin', adminRoutes);

// Registra as rotas de clientes.
// app.use('/api/clientes', clienteRoutes);


// Define a porta do servidor.
const PORT = process.env.PORT || 3000;

// Rota principal para verificar se a API está funcionando.
app.get('/', (req, res) => {
    res.json({
        mensagem: 'API Barbearia Vitrine funcionando!',
        status: 'online'
    });
});

// Rota temporária para verificar a conexão com o Firestore.
app.get('/teste-firebase', async (req, res) => {
    try {
        // Consulta uma coleção existente sem modificar seus dados.
        await db.collection('horarios_ocupados').limit(1).get();

        // Retorna sucesso caso a consulta seja concluída.
        res.status(200).json({
            mensagem: 'Conexão com Firebase realizada com sucesso!',
            status: 'conectado'
        });

    } catch (error) {
        // Exibe o erro completo no terminal para facilitar o diagnóstico.
        console.error('Erro ao conectar com Firebase:', error);

        // Informa ao cliente que houve uma falha na conexão.
        res.status(500).json({
            mensagem: 'Não foi possível conectar ao Firebase.',
            status: 'erro'
        });
    }
});

// Registra as rotas de profissionais no endereço /api/profissionais.
app.use('/api/profissionais', profissionalRoutes);

// Registra as rotas de horários no endereço /api/horarios.
app.use('/api/horarios', horarioRoutes);

// Inicializa o servidor e disponibiliza as rotas.
app.listen(PORT, () => {
    console.log(`Servidor rodando na porta ${PORT}`);
});
