const Lotacao = require("../domain/Lotacao");
const { SENTIDOS } = require("../domain/constantes");
const { ErroValidacao, ErroProibido, ErroNaoEncontrado, ErroConflito } = require("../domain/erros");
const V = require("../utils/validacao");
const { hojeISO } = require("../utils/tempo");

const VALIDADORES = {
    nome: (v) => V.texto(v, "nome", { max: 150 }),
    descricao: (v) => V.texto(v, "descrição", { obrigatorio: false, max: 1000 }),
    codigo: (v) => V.texto(v, "código", { max: 20 }).replace(/\s+/g, "").toUpperCase(),
    cidade_origem: (v) => V.texto(v, "cidade de origem", { max: 80 }),
    cidade_destino: (v) => V.texto(v, "cidade de destino", { max: 80 }),
    pontos_parada: (v) => V.texto(v, "pontos de parada", { obrigatorio: false, max: 1000 }),
    horario_ida: (v) => V.horario(v, "horário de ida"),
    horario_volta: (v) => V.horario(v, "horário de volta"),
    capacidade: (v) => V.inteiroPositivo(v, "capacidade"),
    nome_veiculo: (v) => V.texto(v, "veículo", { obrigatorio: false, max: 100 }),
    cor_veiculo: (v) => V.texto(v, "cor do veículo", { obrigatorio: false, max: 50 }),
    placa_veiculo: (v) => {
        const placa = V.texto(v, "placa", { obrigatorio: false, max: 20 });
        return placa && placa.toUpperCase();
    }
};

// Sem capacidade ou sem horários a rota é rejeitada (critério de aceitação do RF2).
const OBRIGATORIOS = ["nome", "codigo", "cidade_origem", "cidade_destino", "horario_ida", "horario_volta", "capacidade"];

function traduzirErroBanco(erro) {
    if (erro.code === "23505") {
        if (String(erro.constraint).includes("codigo")) return new ErroConflito("Já existe uma rota com este código.");
        if (String(erro.constraint).includes("placa")) return new ErroConflito("Já existe uma rota com esta placa.");
    }
    return erro;
}

class RotaService {
    constructor({ rotas, usuarios, participacoes, confirmacoes, relogio }) {
        Object.assign(this, { rotas, usuarios, participacoes, confirmacoes, relogio });
    }

    _validar(dados, { criacao }) {
        const saida = {};
        const chaves = criacao ? OBRIGATORIOS : [];
        for (const chave of chaves) saida[chave] = VALIDADORES[chave](dados[chave]);
        for (const chave of Object.keys(VALIDADORES)) {
            if (dados[chave] !== undefined && !(chave in saida)) saida[chave] = VALIDADORES[chave](dados[chave]);
        }
        for (const chave of ["nome", "codigo", "cidade_origem", "cidade_destino", "horario_ida", "horario_volta", "capacidade"]) {
            if (chave in saida && saida[chave] === null) throw new ErroValidacao(`O campo "${chave}" não pode ficar vazio.`);
        }
        for (const chave of ["descricao", "pontos_parada", "nome_veiculo", "cor_veiculo", "placa_veiculo"]) {
            if (criacao && !(chave in saida)) saida[chave] = null;
        }
        return saida;
    }

    async _resolverMotorista(email) {
        if (email === undefined) return undefined;
        if (email === null || String(email).trim() === "") return null;
        const motorista = await this.usuarios.buscarPorEmail(V.email(email));
        if (!motorista || !motorista.ehMotorista()) {
            throw new ErroValidacao("Motorista não encontrado: informe o e-mail de um usuário com perfil MOTORISTA.");
        }
        return motorista.id;
    }

    async _ocupacaoHoje(rotas) {
        const ocupacao = await this.confirmacoes.contarOcupacao(rotas.map((r) => r.id), hojeISO(this.relogio.agora()));
        return Object.fromEntries(rotas.map((r) => [r.id, {
            [SENTIDOS.IDA]: new Lotacao(r.capacidade, ocupacao[r.id]?.IDA || 0).paraJSON(),
            [SENTIDOS.VOLTA]: new Lotacao(r.capacidade, ocupacao[r.id]?.VOLTA || 0).paraJSON()
        }]));
    }

    async listar(usuario) {
        const rotas = await this.rotas.listarVisiveis(usuario);
        const lotacoes = await this._ocupacaoHoje(rotas);
        return rotas.map((r) => ({ ...r.paraJSON(), lotacao_hoje: lotacoes[r.id] }));
    }

    async _carregar(id) {
        const rota = await this.rotas.buscarPorId(V.idNumerico(id));
        if (!rota) throw new ErroNaoEncontrado("Rota não encontrada.");
        return rota;
    }

    async buscar(id, usuario) {
        const rota = await this._carregar(id);
        const permitido = usuario.podeGerenciarRota(rota) || await this.participacoes.existe(usuario.id, rota.id);
        if (!permitido) throw new ErroProibido("Você não participa desta rota.");
        const lotacoes = await this._ocupacaoHoje([rota]);
        return { ...rota.paraJSON(), lotacao_hoje: lotacoes[rota.id] };
    }

    async criar(usuario, dados) {
        if (!usuario.podeCriarRota()) throw new ErroProibido("Apenas administradores e motoristas cadastram rotas.");
        const campos = this._validar(dados, { criacao: true });
        campos.criador_id = usuario.id;
        campos.motorista_id = usuario.ehMotorista()
            ? usuario.id
            : (await this._resolverMotorista(dados.motorista_email)) ?? null;
        try {
            return await this.rotas.inserir(campos);
        } catch (erro) {
            throw traduzirErroBanco(erro);
        }
    }

    async atualizar(id, usuario, dados) {
        const rota = await this._carregar(id);
        if (!usuario.podeGerenciarRota(rota)) throw new ErroProibido("Você não pode alterar esta rota.");
        const campos = this._validar(dados, { criacao: false });
        if (dados.motorista_email !== undefined) {
            if (!usuario.ehAdmin()) throw new ErroProibido("Somente administradores alteram o motorista da rota.");
            campos.motorista_id = await this._resolverMotorista(dados.motorista_email);
        }
        try {
            return await this.rotas.atualizar(rota.id, campos);
        } catch (erro) {
            throw traduzirErroBanco(erro);
        }
    }

    async remover(id, usuario) {
        const rota = await this._carregar(id);
        if (!usuario.podeGerenciarRota(rota)) throw new ErroProibido("Você não pode excluir esta rota.");
        return this.rotas.remover(rota.id);
    }
}

module.exports = RotaService;
