require("dotenv").config();

const producao = process.env.NODE_ENV === "production";

if (producao && !process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET é obrigatório em produção.");
}

module.exports = {
    porta: Number(process.env.PORT) || 3000,
    producao,
    sessionSecret: process.env.SESSION_SECRET || "segredo-apenas-para-desenvolvimento",
    corsOrigens: (process.env.CORS_ORIGENS || "http://localhost:5500,http://127.0.0.1:5500")
        .split(",").map((o) => o.trim()).filter(Boolean),

    // O Brasil não tem horário de verão desde 2019, então um deslocamento fixo é suficiente.
    fusoHorario: process.env.FUSO_HORARIO || "America/Fortaleza",
    fusoOffset: process.env.FUSO_OFFSET || "-03:00",

    // Regras de negócio
    maxDiasAntecedencia: Number(process.env.MAX_DIAS_ANTECEDENCIA) || 14
};
