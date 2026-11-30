# Sistema Logístico de Transporte Universitário

Aplicação web para organizar o transporte de estudantes entre municípios e a universidade, substituindo as
listas de WhatsApp. O foco é a **confirmação de ida e volta por data**: o aluno confirma ou cancela cada
viagem, o motorista vê a lotação, a lista nominal (ordem alfabética) e registra quem embarcou.

A lotação é **informativa**: o ônibus lotado não impede confirmações (alguns alunos viajam em pé); o sistema
apenas mostra "N em pé".

Equipe: Alexsandro Rocha dos Santos, Artur Carvalho Gama,
Ikaro Ferreira Brito e Paulo Gabriel Vieira de Souza Paiva.

## Tecnologias

Node.js (testado na v22) · Express 5 · PostgreSQL (testado na v16) · HTML/CSS/JavaScript puro · bcryptjs · express-session · `node:test`.

## Como executar

```bash
# 1. banco
createdb transporte_universitario

# 2. configuração
cd backend
cp .env.example .env        # ajuste DB_USER, DB_PASSWORD e SESSION_SECRET
npm install

# 3. tabelas e dados de demonstração (ATENÇÃO: apagam os dados existentes)
npm run db:init
npm run seed

# 4. servidor
npm start                   # http://localhost:3000
```

Logins de demonstração (senha **123456**): `admin@demo.com`, `motorista@demo.com`, `ana@demo.com`,
`bruno@demo.com`, `carla@demo.com`. Códigos de rota: `SAOMIGUEL` (4 lugares) e `ALEXANDRIA` (40 lugares).

Se abrir o frontend por outro servidor (ex.: Live Server na porta 5500), o `API_BASE` aponta para
`http://localhost:3000`; essa origem já é permitida no CORS.




