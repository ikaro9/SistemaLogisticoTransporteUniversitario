const { ErroAplicacao } = require("../domain/erros");

// Último middleware: converte erros em respostas JSON sem vazar detalhes internos.
// eslint-disable-next-line no-unused-vars
function errorHandler(erro, req, res, next) {
    if (erro instanceof ErroAplicacao) {
        return res.status(erro.status).json({ mensagem: erro.message });
    }
    if (erro.type === "entity.parse.failed") {
        return res.status(400).json({ mensagem: "Corpo da requisição não é um JSON válido." });
    }
    console.error(erro);
    return res.status(500).json({ mensagem: "Erro interno do servidor." });
}

module.exports = errorHandler;
