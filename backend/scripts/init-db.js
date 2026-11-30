// Recria as tabelas a partir de database/schema.sql. ATENÇÃO: apaga os dados existentes.
const fs = require("fs");
const path = require("path");
const pool = require("../config/db");

(async () => {
    const sql = fs.readFileSync(path.join(__dirname, "../../database/schema.sql"), "utf8");
    await pool.query(sql);
    console.log("Tabelas criadas com sucesso.");
    await pool.end();
})().catch((erro) => {
    console.error("Falha ao criar tabelas:", erro.message);
    process.exit(1);
});
