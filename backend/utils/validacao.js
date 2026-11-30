const { ErroValidacao } = require("../domain/erros");

function texto(valor, campo, { obrigatorio = true, max = 255 } = {}) {
    if (valor === undefined || valor === null || String(valor).trim() === "") {
        if (obrigatorio) throw new ErroValidacao(`O campo "${campo}" é obrigatório.`);
        return null;
    }
    const limpo = String(valor).trim();
    if (limpo.length > max) throw new ErroValidacao(`O campo "${campo}" aceita no máximo ${max} caracteres.`);
    return limpo;
}

function email(valor) {
    const limpo = texto(valor, "e-mail", { max: 100 }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpo)) throw new ErroValidacao("E-mail inválido.");
    return limpo;
}

function senha(valor) {
    if (typeof valor !== "string" || valor.length < 6) {
        throw new ErroValidacao("A senha deve ter pelo menos 6 caracteres.");
    }
    if (valor.length > 72) throw new ErroValidacao("A senha aceita no máximo 72 caracteres.");
    return valor;
}

function horario(valor, campo) {
    if (typeof valor !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(valor.trim())) {
        throw new ErroValidacao(`O campo "${campo}" deve estar no formato HH:MM.`);
    }
    return valor.trim();
}

function inteiroPositivo(valor, campo) {
    const n = Number(valor);
    if (!Number.isInteger(n) || n <= 0) throw new ErroValidacao(`O campo "${campo}" deve ser um número inteiro maior que zero.`);
    if (n > 1000) throw new ErroValidacao(`O campo "${campo}" excede o limite permitido.`);
    return n;
}

function idNumerico(valor, campo = "id") {
    const n = Number(valor);
    if (!Number.isInteger(n) || n <= 0) throw new ErroValidacao(`Identificador inválido em "${campo}".`);
    return n;
}

module.exports = { texto, email, senha, horario, inteiroPositivo, idNumerico };
