const { ErroValidacao, ErroProibido, ErroNaoEncontrado, ErroConflito } = require("../domain/erros");
const V = require("../utils/validacao");
const { hojeISO } = require("../utils/tempo");

class ParticipacaoService {
    constructor({ participacoes, rotas, confirmacoes, relogio }) {
        Object.assign(this, { participacoes, rotas, confirmacoes, relogio });
    }

    /** O aluno entra na rota informando o código dela (ex.: repassado pelo coordenador). */
    async entrar(usuario, codigo) {
        if (!usuario.ehAluno()) throw new ErroProibido("Apenas alunos entram em rotas pelo código.");
        const normalizado = V.texto(codigo, "código da rota", { max: 20 }).replace(/\s+/g, "").toUpperCase();
        const rota = await this.rotas.buscarPorCodigo(normalizado);
        if (!rota) throw new ErroNaoEncontrado("Código de rota inválido.");
        if (await this.participacoes.existe(usuario.id, rota.id)) throw new ErroConflito("Você já participa desta rota.");
        await this.participacoes.criar(usuario.id, rota.id);
        return rota;
    }

    /** Ao sair, as confirmações futuras são canceladas para não "reservar" lugar de quem saiu. */
    async sair(usuario, rotaId) {
        const id = V.idNumerico(rotaId, "rota_id");
        const removido = await this.participacoes.remover(usuario.id, id);
        if (!removido) throw new ErroNaoEncontrado("Você não participa desta rota.");
        await this.confirmacoes.cancelarFuturas(usuario.id, id, hojeISO(this.relogio.agora()));
    }

    /** Lista de integrantes: nomes para os membros; contato (telefone/e-mail) só para quem gerencia a rota. */
    async listarMembros(usuario, rotaId) {
        const rota = await this.rotas.buscarPorId(V.idNumerico(rotaId, "rota_id"));
        if (!rota) throw new ErroNaoEncontrado("Rota não encontrada.");
        const gerencia = usuario.podeGerenciarRota(rota);
        if (!gerencia && !(await this.participacoes.existe(usuario.id, rota.id))) {
            throw new ErroProibido("Você não participa desta rota.");
        }
        const membros = await this.participacoes.listarMembros(rota.id);
        return membros.map((m) => gerencia
            ? { id: m.id, nome: m.nome, telefone: m.telefone, email: m.email, data_entrada: m.data_entrada }
            : { id: m.id, nome: m.nome });
    }
}

module.exports = ParticipacaoService;
