const express = require("express");
const authorize = require("../middlewares/authorize");
const { PERFIS } = require("../domain/constantes");

function criarUsuarioRoutes(controller, autenticar) {
    const router = express.Router();

    // públicas
    router.post("/cadastro", controller.cadastrar);
    router.post("/login", controller.login);
    router.post("/logout", controller.logout);

    // autenticadas
    router.get("/sessao", autenticar, controller.sessao);
    router.get("/", autenticar, authorize(PERFIS.ADMIN), controller.listar);
    router.get("/:id", autenticar, controller.buscar);          // o próprio usuário ou admin
    router.put("/:id", autenticar, controller.atualizar);       // o próprio usuário ou admin
    router.delete("/:id", autenticar, authorize(PERFIS.ADMIN), controller.remover);

    return router;
}

module.exports = criarUsuarioRoutes;
