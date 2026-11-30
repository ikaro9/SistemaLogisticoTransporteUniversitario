const express = require("express");

function criarRotaRoutes(controller, autenticar) {
    const router = express.Router();
    router.use(autenticar);

    router.get("/", controller.listar);
    router.get("/:id", controller.buscar);
    router.post("/", controller.criar);          // admin ou motorista (checado no serviço)
    router.put("/:id", controller.atualizar);    // admin ou o motorista da rota
    router.delete("/:id", controller.remover);

    return router;
}

module.exports = criarRotaRoutes;
