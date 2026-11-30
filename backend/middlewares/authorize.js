const { ErroProibido } = require("../domain/erros");

/** Restringe a rota a determinados perfis. Deve vir depois do authMiddleware. */
function authorize(...perfisPermitidos) {
    return (req, res, next) => {
        if (!perfisPermitidos.includes(req.usuario.tipoPerfil)) throw new ErroProibido();
        next();
    };
}

module.exports = authorize;
