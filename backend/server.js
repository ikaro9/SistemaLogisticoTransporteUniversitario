const config = require("./config");
const pool = require("./config/db");
const criarApp = require("./app");

const app = criarApp();

app.listen(config.porta, async () => {
    console.log(`Servidor rodando na porta ${config.porta}`);
    try {
        await pool.query("SELECT 1");
        console.log("🟢 Conectado ao PostgreSQL");
    } catch (erro) {
        console.error("🔴 Erro na conexão com o banco:", erro.message);
    }
});
