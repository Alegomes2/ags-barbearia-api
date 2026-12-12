# AGS Barbearia API

API REST desenvolvida para gerenciar os principais processos de agendamento de uma barbearia, conectando o site público e o painel administrativo a uma camada de backend responsável pelas validações, regras de negócio e persistência dos dados.

O projeto faz parte da solução **AGS Barbearia**, desenvolvida pela AGS Prime Technology, com foco em digitalizar o processo de agendamento, organizar a agenda dos profissionais e manter os dados dos clientes e atendimentos consistentes.

> Projeto em desenvolvimento, com funcionalidades implementadas e integrações sendo evoluídas.

---

## 📌 Sobre o projeto

A AGS Barbearia API foi desenvolvida para centralizar regras importantes do sistema de agendamento, evitando que toda a lógica de negócio fique exclusivamente no frontend.

O backend recebe requisições HTTP, valida os dados enviados, verifica a disponibilidade dos profissionais, calcula os valores dos serviços e produtos com base nos catálogos oficiais e registra os agendamentos no Cloud Firestore.

Além do fluxo público de agendamento, a API possui operações administrativas para criação, edição e cancelamento de agendamentos, protegidas por autenticação e autorização.

O objetivo é construir uma base segura, organizada e preparada para evoluir junto com os demais componentes da solução.

## 🎯 Objetivos

- Disponibilizar uma API REST para o sistema de agendamento.
- Consultar profissionais disponíveis para atendimento.
- Consultar horários ocupados por profissional e data.
- Permitir a criação de agendamentos pelo site público.
- Permitir o gerenciamento de agendamentos pelo painel administrativo.
- Validar informações antes de persistir os dados.
- Evitar conflitos e reservas duplicadas.
- Manter os registros de agendamento e ocupação de horário consistentes.
- Integrar o backend ao Firebase Authentication e Cloud Firestore.

## 🧰 Tecnologias utilizadas

| Tecnologia | Utilização |
|---|---|
| JavaScript | Linguagem principal do backend |
| Node.js | Ambiente de execução |
| Express.js | Criação do servidor e definição das rotas HTTP |
| Firebase Admin SDK | Acesso administrativo aos serviços Firebase |
| Cloud Firestore | Banco de dados NoSQL |
| Firebase Authentication | Verificação de identidade dos usuários |
| CORS | Controle das origens autorizadas |
| dotenv | Carregamento de variáveis de ambiente |
| Nodemon | Reinicialização automática durante o desenvolvimento |
| Vitest | Testes automatizados |
| Git e GitHub | Versionamento e gerenciamento do código |

## 🏗️ Arquitetura

O backend utiliza uma organização baseada na separação de responsabilidades entre rotas, controllers, services e configurações.

```text
Cliente / Site / Painel Administrativo
                  |
                  v
             API REST
                  |
                  v
              Routes
                  |
                  v
             Controllers
                  |
                  v
              Services
                  |
                  v
       Firebase Admin SDK
                  |
                  v
          Cloud Firestore
```

### Routes

Responsáveis por definir os endpoints HTTP e direcionar as requisições para os controllers correspondentes.

### Controllers

Recebem as requisições, validam a estrutura inicial dos dados, chamam os serviços e retornam respostas HTTP em JSON.

### Services

Concentram as regras de negócio, validações mais específicas, consultas ao banco de dados e operações de persistência.

### Firebase Configuration

Centraliza a inicialização do Firebase Admin SDK e disponibiliza a conexão com o Firestore para os demais módulos.

## 📁 Estrutura do projeto

```text
ags-barbearia-api/
│
├── src/
│   │
│   ├── config/
│   │   └── firebase.js
│   │
│   ├── controllers/
│   │   ├── agendamentoController.js
│   │   ├── horarioController.js
│   │   └── profissionalController.js
│   │
│   ├── data/
│   │   ├── servicos.js
│   │   └── produtos.js
│   │
│   ├── middlewares/
│   │   ├── autenticarUsuario.js
│   │   └── autenticarAdmin.js
│   │
│   ├── routes/
│   │   ├── agendamentoRoutes.js
│   │   ├── adminRoutes.js
│   │   ├── horarioRoutes.js
│   │   └── profissionalRoutes.js
│   │
│   ├── services/
│   │   ├── agendamentoService.js
│   │   ├── catalogoService.js
│   │   ├── horarioService.js
│   │   └── profissionalService.js
│   │
│   └── server.js
│
├── tests/
│   ├── agendamentoService.test.js
│   └── catalogoService.test.js
│
├── .gitignore
├── package.json
└── package-lock.json
```

## 🔐 Autenticação e autorização

A API utiliza o Firebase Authentication para verificar a identidade dos usuários através de tokens JWT emitidos pelo Firebase.

As rotas protegidas recebem o token no cabeçalho HTTP:

```http
Authorization: Bearer <firebase_id_token>
```

O backend utiliza o método `verifyIdToken()` do Firebase Admin SDK para validar o token antes de permitir a execução da operação.

### Autenticação de usuário

O middleware `autenticarUsuario.js` protege o fluxo público de criação de agendamentos.

Além de verificar a validade do token, o middleware permite somente usuários autenticados anonimamente pelo Firebase Authentication.

Isso possibilita que o cliente realize um agendamento pelo site sem precisar criar uma conta tradicional.

### Autenticação administrativa

O middleware `autenticarAdmin.js` realiza uma verificação adicional de autorização.

Após validar o token, o backend consulta a coleção `admins` do Firestore utilizando o UID do usuário autenticado.

O acesso administrativo é permitido somente quando:

- O documento do administrador existe.
- O campo `ativo` está definido como `true`.

Essa abordagem diferencia autenticação de autorização: estar autenticado não significa, automaticamente, possuir permissão administrativa.

## 🗄️ Banco de dados

O projeto utiliza o **Cloud Firestore**, banco de dados NoSQL baseado em documentos e coleções.

Entre as coleções utilizadas pelo backend estão:

| Coleção | Finalidade |
|---|---|
| `agendamentos` | Armazenar os registros dos agendamentos |
| `horarios_ocupados` | Controlar a ocupação dos horários |
| `clientes` | Armazenar e atualizar informações dos clientes |
| `admins` | Identificar administradores autorizados |

### Controle de horários

Cada horário ocupado possui informações relacionadas à data, hora e profissional.

O backend utiliza identificadores determinísticos para os registros de agendamento e ocupação, permitindo localizar de forma consistente o slot correspondente.

Exemplo conceitual de identificador:

```text
slot_2026-11-20_09:00_carlos
```

A combinação de data, horário e profissional permite distinguir horários de profissionais diferentes e identificar conflitos de reserva.

## 📅 Sistema de agendamentos

O fluxo de criação de agendamentos contém validações para garantir que os dados recebidos sejam consistentes antes de serem gravados.

### Validações implementadas

- Verificação dos campos obrigatórios.
- Validação do formato da data.
- Verificação de existência da data no calendário.
- Impedimento de agendamentos em datas passadas.
- Validação do formato do horário.
- Verificação do expediente e dos intervalos permitidos.
- Verificação da existência e atividade do profissional.
- Validação do nome e telefone do cliente.
- Validação do serviço selecionado.
- Validação dos produtos adicionais.
- Verificação de disponibilidade do horário.

### Prevenção de agendamentos duplicados

Um dos pontos importantes da implementação é a prevenção de conflitos na agenda.

O backend utiliza transações do Firestore para realizar operações relacionadas ao agendamento e à ocupação do horário de forma consistente.

No fluxo público, a transação verifica se o horário já está reservado antes de criar os documentos correspondentes.

Quando o agendamento é confirmado, o sistema registra:

1. O documento do agendamento.
2. O documento que representa o horário ocupado.

Essas operações são realizadas dentro da mesma transação, evitando que uma reserva seja registrada sem o controle de ocupação correspondente.

O backend também verifica registros existentes para reduzir o risco de conflitos com dados antigos ou inconsistentes.

### Cálculo de serviços e produtos

O serviço `catalogoService.js` valida os serviços e produtos selecionados utilizando os catálogos oficiais do backend.

Os valores enviados pelo navegador não são considerados como fonte confiável de preços.

O backend recupera os valores oficiais e calcula:

- Valor do serviço.
- Valor total dos produtos.
- Valor total do pedido.

Para reduzir problemas de precisão em cálculos monetários, os valores são convertidos para centavos durante as operações de soma.

## 🔄 Operações administrativas

O backend disponibiliza operações administrativas para gerenciamento dos agendamentos.

### Criação manual

Permite que um administrador registre um agendamento diretamente pelo painel, informando o cliente, profissional, serviço, data, horário e valor.

### Edição

Permite atualizar informações de um agendamento existente.

Quando a data, o horário ou o profissional são alterados, o backend verifica a disponibilidade do novo horário e atualiza os registros relacionados dentro de uma transação.

### Cancelamento

Permite cancelar um agendamento e liberar o horário correspondente.

A operação verifica se o registro de ocupação pertence ao agendamento antes de removê-lo.

Essas operações são protegidas pelo middleware de autenticação administrativa.

## 🌐 Endpoints

A API utiliza JSON como formato de comunicação.

### Status da API

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/` | Verifica se a API está online |
| GET | `/teste-firebase` | Verifica a conexão com o Firestore |

Exemplo de resposta da rota principal:

```json
{
  "mensagem": "API Barbearia Vitrine funcionando!",
  "status": "online"
}
```

### Profissionais

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/api/profissionais` | Lista os profissionais ativos |

Exemplo de resposta:

```json
{
  "sucesso": true,
  "quantidade": 2,
  "profissionais": [
    {
      "id": "carlos",
      "nome": "Carlos",
      "ativo": true
    },
    {
      "id": "marcos",
      "nome": "Marcos",
      "ativo": true
    }
  ]
}
```

### Horários

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/api/horarios/ocupados` | Consulta os horários ocupados de um profissional em uma data |

Parâmetros de consulta:

| Parâmetro | Obrigatório | Exemplo |
|---|---|---|
| `data` | Sim | `2026-11-20` |
| `profissionalId` | Sim | `carlos` |

Exemplo de requisição:

```http
GET /api/horarios/ocupados?data=2026-11-20&profissionalId=carlos
```

Exemplo de resposta:

```json
{
  "sucesso": true,
  "data": "2026-11-20",
  "profissional": {
    "id": "carlos",
    "nome": "Carlos"
  },
  "quantidade": 2,
  "horariosOcupados": [
    "09:00",
    "10:00"
  ]
}
```

### Agendamentos

| Método | Endpoint | Autenticação | Descrição |
|---|---|---|---|
| POST | `/api/agendamentos` | Usuário Firebase anônimo | Cria um agendamento pelo site |
| POST | `/api/agendamentos/admin` | Administrador | Cria um agendamento manual |
| PUT | `/api/agendamentos/admin/:id` | Administrador | Edita um agendamento |
| DELETE | `/api/agendamentos/admin/:id` | Administrador | Cancela um agendamento |

#### Criar agendamento público

Endpoint:

```http
POST /api/agendamentos
```

Cabeçalho:

```http
Authorization: Bearer <firebase_id_token>
Content-Type: application/json
```

Exemplo de corpo da requisição:

```json
{
  "data": "2026-11-20",
  "hora": "09:00",
  "profissionalId": "carlos",
  "clienteNome": "João Silva",
  "clienteTelefone": "11999999999",
  "servico": "Corte masculino",
  "produtos": [],
  "raclub": {
    "status": "nao"
  }
}
```

O backend valida os dados, calcula os valores oficiais do pedido, verifica a disponibilidade e registra o agendamento.

#### Criar agendamento administrativo

Endpoint:

```http
POST /api/agendamentos/admin
```

Exemplo de corpo:

```json
{
  "data": "2026-11-20",
  "hora": "09:00",
  "profissionalId": "carlos",
  "clienteNome": "João Silva",
  "servico": "Corte masculino",
  "valor": 40
}
```

#### Editar agendamento

Endpoint:

```http
PUT /api/agendamentos/admin/:id
```

Exemplo de corpo:

```json
{
  "data": "2026-11-20",
  "hora": "10:00",
  "profissionalId": "carlos",
  "clienteNome": "João Silva",
  "servico": "Corte masculino",
  "valor": 40,
  "pagamentoForma": "pix"
}
```

#### Cancelar agendamento

Endpoint:

```http
DELETE /api/agendamentos/admin/:id
```

O identificador do agendamento deve ser informado na URL.

### Administradores

| Método | Endpoint | Descrição |
|---|---|---|
| GET | `/api/admin/me` | Verifica a autenticação e autorização administrativa |

A rota retorna informações básicas do administrador autenticado quando o token é válido e o usuário possui acesso administrativo ativo.

## ⚠️ Respostas e tratamento de erros

A API utiliza códigos HTTP para indicar o resultado das operações.

| Código | Significado |
|---|---|
| `200` | Requisição concluída com sucesso |
| `201` | Recurso criado com sucesso |
| `400` | Dados inválidos ou campos obrigatórios ausentes |
| `401` | Autenticação necessária ou token inválido |
| `403` | Usuário autenticado, mas sem permissão |
| `404` | Recurso ou profissional não encontrado |
| `409` | Conflito de horário ou agendamento duplicado |
| `500` | Erro interno do servidor |

Exemplo de resposta de conflito:

```json
{
  "sucesso": false,
  "mensagem": "Este horário já foi reservado. Escolha outro.",
  "codigo": "HORARIO_INDISPONIVEL"
}
```

## 🚀 Como executar localmente

### 1. Clone o repositório

```bash
git clone https://github.com/Alegomes2/ags-barbearia-api.git
```

### 2. Acesse a pasta

```bash
cd ags-barbearia-api
```

### 3. Instale as dependências

```bash
npm install
```

### 4. Configure as credenciais do Firebase

Para executar localmente, o projeto utiliza um arquivo de credenciais do Firebase Admin SDK.

Coloque o arquivo de credenciais privado na raiz do projeto com o nome:

```text
serviceAccountKey.json
```

Esse arquivo é utilizado pela configuração local do Firebase.

**Importante:** nunca publique esse arquivo no GitHub. Ele contém credenciais sensíveis de acesso ao projeto Firebase.

### 5. Inicie o servidor

Modo desenvolvimento:

```bash
npm run dev
```

Modo normal:

```bash
npm start
```

Por padrão, o servidor utiliza a porta `3000`.

Após iniciar, acesse:

```text
http://localhost:3000
```

A resposta deverá indicar que a API está online.

## 🧪 Testes

O projeto possui testes automatizados com [Vitest](https://vitest.dev/), cobrindo as regras de negócio do agendamento sem precisar de Firestore real ou credencial do Firebase (o acesso ao banco é simulado nos testes).

### O que é testado

- Validação de data (formato `YYYY-MM-DD`, data existente no calendário, data passada) e horário (expediente 09:00–18:00, intervalos de 60 minutos).
- Normalização e formatação de telefone (remoção do código do Brasil, 10–11 dígitos).
- Validação do nome do cliente (2–100 caracteres).
- Validação de serviço e produtos contra os catálogos oficiais.
- Cálculo de valores em centavos (sem erro de ponto flutuante) e rejeição de preços enviados pelo navegador.
- IDs determinísticos de agendamento e slot (`ag_<data>_<hora>_<profissional>` / `slot_<data>_<hora>_<profissional>`).
- Rejeição com `409 HORARIO_INDISPONIVEL` quando o horário já está reservado.

### Como rodar

```bash
npm install
npm test
```

Os testes ficam em `tests/` e usam `vitest run` (execução única, sem watch).

## ⚙️ Variáveis de ambiente

O backend permite configurar a porta e as credenciais do Firebase por variáveis de ambiente.

| Variável | Descrição |
|---|---|
| `PORT` | Porta utilizada pelo servidor |
| `FIREBASE_SERVICE_ACCOUNT` | Credencial do Firebase Admin SDK em formato JSON |

Exemplo de configuração:

```env
PORT=3000
FIREBASE_SERVICE_ACCOUNT={"type":"service_account","project_id":"seu-projeto"}
```

A variável `FIREBASE_SERVICE_ACCOUNT` deve conter o JSON completo da conta de serviço, devidamente configurado no ambiente de execução.

Em ambiente de produção, prefira configurar as credenciais diretamente no serviço de hospedagem, utilizando variáveis de ambiente ou um gerenciador de secrets.

Não compartilhe credenciais, chaves privadas ou tokens em commits, screenshots ou documentação pública.

## 🌍 Configuração CORS

O backend possui uma configuração de CORS que autoriza origens específicas para acessar a API pelo navegador.

Atualmente, estão configuradas as seguintes origens:

```text
https://ags-barbearia-site.vercel.app
https://ags-barbearia-admin.vercel.app
http://localhost:5500
```

Requisições sem origem de navegador, como algumas chamadas realizadas por ferramentas de desenvolvimento, também são permitidas pela configuração atual.

Para adicionar um novo frontend, a origem correspondente deve ser incluída na lista de origens autorizadas.

## 🔗 Integração com os demais projetos

O backend faz parte de uma solução composta por diferentes aplicações:

- **Site público:** apresentação dos serviços e fluxo de agendamento.
- **Painel administrativo:** gerenciamento da agenda e informações operacionais.
- **API backend:** validação, regras de negócio e operações de agendamento.
- **Firebase:** autenticação e persistência de dados.
- **Automações e agente de atendimento:** componentes complementares em desenvolvimento e integração.

A API foi estruturada para servir como uma camada de backend para os fluxos de agendamento e administração, permitindo que a solução evolua com novas funcionalidades.

## 🧠 Aprendizados e desafios técnicos

Durante o desenvolvimento, alguns dos principais desafios envolveram:

- Separar responsabilidades entre rotas, controllers e services.
- Implementar autenticação com Firebase Authentication.
- Diferenciar usuários autenticados de administradores autorizados.
- Validar dados recebidos do frontend antes de persistir.
- Manter consistência entre agendamentos e horários ocupados.
- Utilizar transações do Firestore para operações relacionadas.
- Evitar conflitos de horário em operações concorrentes.
- Validar preços no backend em vez de confiar nos valores enviados pelo navegador.
- Integrar diferentes aplicações utilizando uma API REST.

Esses desafios contribuíram para o desenvolvimento de uma visão mais prática sobre arquitetura backend, segurança, persistência de dados e regras de negócio.

## 📌 Próximos passos

O projeto continua evoluindo com foco em:

- Finalização e validação das integrações entre site, painel e backend.
- Evolução do gerenciamento de clientes e agenda.
- Integração progressiva do agente de atendimento com os dados do sistema.
- Conexão das automações com os fluxos operacionais da barbearia.
- Melhorias de segurança, documentação e tratamento de erros.
- Preparação para uma operação mais completa em ambiente de produção.

## 👨‍💻 Desenvolvido por

**AGS Prime Technology**

Projeto desenvolvido como parte da construção de soluções web, automações e sistemas inteligentes para negócios locais.

GitHub: [Alegomes2](https://github.com/Alegomes2)

Repositório: [ags-barbearia-api](https://github.com/Alegomes2/ags-barbearia-api)
