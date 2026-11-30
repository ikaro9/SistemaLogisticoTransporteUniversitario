function criarParticipacaoController(service) {
    return {
        async entrar(req, res) {
            const rota = await service.entrar(req.usuario, req.body.codigo);
            res.status(201).json({ mensagem: `Você entrou na rota "${rota.nome}".`, rota: rota.paraJSON() });
        },

        async sair(req, res) {
            await service.sair(req.usuario, req.params.rotaId);
            res.json({ mensagem: "Você saiu da rota. Suas confirmações futuras foram canceladas." });
        },

        async membros(req, res) {
            res.json(await service.listarMembros(req.usuario, req.params.rotaId));
        }
    };
}

module.exports = criarParticipacaoController;
