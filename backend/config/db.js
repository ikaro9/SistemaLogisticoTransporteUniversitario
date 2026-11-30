const config = require("./index");
const { Pool, types } = require("pg");

// DATE (OID 1082) volta como texto "AAAA-MM-DD". Sem isso o driver cria um Date em UTC
// e a data pode "andar um dia" dependendo do fuso do servidor.
types.setTypeParser(1082, (valor) => valor);

const pool = new Pool({
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

module.exports = pool;
