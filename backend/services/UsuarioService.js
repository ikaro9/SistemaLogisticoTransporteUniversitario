const bcrypt = require("bcryptjs");
const Usuario = require("../domain/Usuario");
const { PERFIS } = require("../domain/constantes");
const { ErroValidacao, ErroNaoAutenticado, ErroProibido, ErroNaoEncontrado, ErroConflito } = require("../domain/erros");
const V = require("../utils/validacao");

class UsuarioService {
    constructor({ usuarios }) { this.usuarios = usuarios; }

    async cadastrar(dados) {
        const tipo = String(dados.tipo_perfil || "").toUpperCase();
        if (tipo === PERFIS.ADMIN) {
            throw new ErroProibido("Administradores não podem ser cadastrados pelo formulário público.");
        }
        if (![PERFIS.ALUNO, PERFIS.MOTORISTA].includes(tipo)) {
            throw new ErroValidacao("Tipo de perfil inválido. Escolha ALUNO ou MOTORISTA.");
        }

        const usuario = new Usuario({
            nome: V.texto(dados.nome, "nome", { max: 100 }),
            email: V.email(dados.email),
            telefone: V.texto(dados.telefone, "telefone", { max: 20 }),
            cidade: V.texto(dados.cidade, "cidade", { max: 50 }),
            tipoPerfil: tipo,
            instituicao: tipo === PERFIS.MOTORISTA ? null : V.texto(dados.instituicao, "instituição", { max: 100 })
        });
        V.senha(dados.senha);

        if (await this.usuarios.buscarPorEmail(usuario.email)) throw new ErroConflito("E-mail já cadastrado.");
        usuario.senhaHash = await bcrypt.hash(dados.senha, 10);

        try {
            return await this.usuarios.criar(usuario);
        } catch (erro) {
            if (erro.code === "23505") throw new ErroConflito("E-mail já cadastrado.");
            throw erro;
        }
    }

    async autenticar(email, senha) {
        if (!email || !senha) throw new ErroValidacao("E-mail e senha são obrigatórios.");
        const usuario = await this.usuarios.buscarPorEmail(String(email).trim().toLowerCase());
        const ok = usuario && await bcrypt.compare(String(senha), usuario.senhaHash);
        if (!ok) throw new ErroNaoAutenticado("E-mail ou senha inválidos.");
        return usuario;
    }

    async listar() { return this.usuarios.listar(); }

    async buscar(id, solicitante) {
        id = V.idNumerico(id);
        if (!solicitante.ehAdmin() && solicitante.id !== id) throw new ErroProibido();
        const usuario = await this.usuarios.buscarPorId(id);
        if (!usuario) throw new ErroNaoEncontrado("Usuário não encontrado.");
        return usuario;
    }

    /** Só altera o que foi enviado e só campos permitidos (e-mail e perfil não vêm do próprio usuário). */
    async atualizar(id, dados, solicitante) {
        id = V.idNumerico(id);
        const alvo = await this.buscar(id, solicitante);
        const campos = {};

        if (dados.nome !== undefined) campos.nome = V.texto(dados.nome, "nome", { max: 100 });
        if (dados.telefone !== undefined) campos.telefone = V.texto(dados.telefone, "telefone", { max: 20 });
        if (dados.cidade !== undefined) campos.cidade = V.texto(dados.cidade, "cidade", { max: 50 });
        if (dados.instituicao !== undefined && !alvo.ehMotorista()) {
            campos.instituicao = V.texto(dados.instituicao, "instituição", { max: 100 });
        }

        if (dados.senha !== undefined) {
            V.senha(dados.senha);
            if (solicitante.id === id) {
                const atual = await this.usuarios.buscarPorEmail(alvo.email);
                const confere = dados.senha_atual && await bcrypt.compare(String(dados.senha_atual), atual.senhaHash);
                if (!confere) throw new ErroValidacao("Informe corretamente a senha atual para definir uma nova.");
            }
            campos.senhaHash = await bcrypt.hash(dados.senha, 10);
        }

        if (dados.tipo_perfil !== undefined) {
            if (!solicitante.ehAdmin()) throw new ErroProibido("Somente administradores alteram o perfil de acesso.");
            if (solicitante.id === id) throw new ErroProibido("Você não pode alterar o seu próprio perfil.");
            const tipo = String(dados.tipo_perfil).toUpperCase();
            if (!Object.values(PERFIS).includes(tipo)) throw new ErroValidacao("Tipo de perfil inválido.");
            campos.tipoPerfil = tipo;
        }

        return this.usuarios.atualizar(id, campos);
    }

    async remover(id, solicitante) {
        id = V.idNumerico(id);
        if (solicitante.id === id) throw new ErroProibido("Você não pode excluir a própria conta.");
        const removido = await this.usuarios.remover(id);
        if (!removido) throw new ErroNaoEncontrado("Usuário não encontrado.");
        return removido;
    }
}

module.exports = UsuarioService;
