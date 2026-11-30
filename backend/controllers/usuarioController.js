function criarUsuarioController(service) {
    return {
        async cadastrar(req, res) {
            const usuario = await service.cadastrar(req.body);
            res.status(201).json({ mensagem: "Usuário cadastrado com sucesso!", usuario: usuario.paraJSON() });
        },

        async login(req, res) {
            const usuario = await service.autenticar(req.body.email, req.body.senha);
            // Nova sessão a cada login (evita fixação de sessão).
            await new Promise((resolver, rejeitar) => req.session.regenerate((e) => (e ? rejeitar(e) : resolver())));
            req.session.usuario_id = usuario.id;
            res.json({ mensagem: `Bem-vindo, ${usuario.nome}!`, usuario: usuario.paraJSON() });
        },

        async logout(req, res) {
            await new Promise((resolver) => req.session.destroy(resolver));
            res.clearCookie("connect.sid");
            res.json({ mensagem: "Sessão encerrada com sucesso." });
        },

        async sessao(req, res) {
            res.json({ mensagem: "Sessão ativa", usuario: req.usuario.paraJSON() });
        },

        async listar(req, res) {
            const usuarios = await service.listar();
            res.json(usuarios.map((u) => u.paraJSON()));
        },

        async buscar(req, res) {
            const usuario = await service.buscar(req.params.id, req.usuario);
            res.json(usuario.paraJSON());
        },

        async atualizar(req, res) {
            const usuario = await service.atualizar(req.params.id, req.body, req.usuario);
            res.json(usuario.paraJSON());
        },

        async remover(req, res) {
            const usuario = await service.remover(req.params.id, req.usuario);
            res.json({ mensagem: "Usuário removido com sucesso.", usuario: usuario.paraJSON() });
        }
    };
}

module.exports = criarUsuarioController;
