const { ErroNaoAutenticado } = require("../domain/erros");

/**
 * Exige sessão ativa e carrega o usuário do banco a cada requisição,
 * assim mudanças de perfil e exclusões valem imediatamente.
 */
function criarAuthMiddleware(usuarios) {
    return async function authMiddleware(req, res, next) {
        const id = req.session?.usuario_id;
        if (!id) throw new ErroNaoAutenticado();

        const usuario = await usuarios.buscarPorId(id);
        if (!usuario) {
            await new Promise((resolver) => req.session.destroy(resolver));
            throw new ErroNaoAutenticado("Sessão inválida. Faça login novamente.");
        }
        req.usuario = usuario;
        next();
    };
}

module.exports = criarAuthMiddleware;
