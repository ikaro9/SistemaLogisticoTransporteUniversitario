const express = require("express");

function criarParticipacaoRoutes(controller, autenticar) {
    const router = express.Router();
    router.use(autenticar);

    router.post("/entrar", controller.entrar);
    router.delete("/rota/:rotaId", controller.sair);
    router.get("/rota/:rotaId", controller.membros);

    return router;
}

module.exports = criarParticipacaoRoutes;
