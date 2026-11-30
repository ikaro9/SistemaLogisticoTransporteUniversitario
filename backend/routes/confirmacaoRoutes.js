const express = require("express");

function criarConfirmacaoRoutes(controller, autenticar) {
    const router = express.Router();
    router.use(autenticar);

    router.post("/", controller.confirmar);                    // { rota_id, data, sentido: IDA | VOLTA | IDA_VOLTA }
    router.post("/cancelar", controller.cancelar);             // { rota_id, data, sentido }
    router.get("/minhas", controller.minhas);                  // próximas viagens do aluno
    router.get("/rota/:rotaId", controller.consultar);         // ?data=AAAA-MM-DD  (painel da viagem)
    router.patch("/:id/situacao", controller.registrarSituacao); // { status: EMBARCADA | AUSENTE | CONFIRMADA }

    return router;
}

module.exports = criarConfirmacaoRoutes;
