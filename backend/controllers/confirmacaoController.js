const { hojeISO } = require("../utils/tempo");

function criarConfirmacaoController(service, relogio) {
    return {
        async confirmar(req, res) {
            const resultado = await service.confirmar(req.usuario, req.body);
            res.json({ mensagem: "Presença confirmada com sucesso.", ...resultado });
        },

        async cancelar(req, res) {
            const resultado = await service.cancelar(req.usuario, req.body);
            res.json({ mensagem: "Confirmação cancelada com sucesso.", ...resultado });
        },

        async registrarSituacao(req, res) {
            const confirmacao = await service.registrarSituacao(req.usuario, req.params.id, req.body.status);
            res.json({ mensagem: "Situação do passageiro atualizada.", confirmacao });
        },

        async consultar(req, res) {
            const data = req.query.data || hojeISO(relogio.agora());
            res.json(await service.consultarViagens(req.usuario, req.params.rotaId, data));
        },

        async minhas(req, res) {
            res.json(await service.minhasConfirmacoes(req.usuario));
        }
    };
}

module.exports = criarConfirmacaoController;
