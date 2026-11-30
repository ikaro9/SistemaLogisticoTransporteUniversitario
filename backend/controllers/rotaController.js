function criarRotaController(service) {
    return {
        async listar(req, res) {
            res.json(await service.listar(req.usuario));
        },

        async buscar(req, res) {
            res.json(await service.buscar(req.params.id, req.usuario));
        },

        async criar(req, res) {
            const rota = await service.criar(req.usuario, req.body);
            res.status(201).json({ mensagem: "Rota criada com sucesso.", rota: rota.paraJSON() });
        },

        async atualizar(req, res) {
            const rota = await service.atualizar(req.params.id, req.usuario, req.body);
            res.json({ mensagem: "Rota atualizada com sucesso.", rota: rota.paraJSON() });
        },

        async remover(req, res) {
            const rota = await service.remover(req.params.id, req.usuario);
            res.json({ mensagem: "Rota removida com sucesso.", rota: rota.paraJSON() });
        }
    };
}

module.exports = criarRotaController;
