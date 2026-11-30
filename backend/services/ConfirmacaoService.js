const Confirmacao = require("../domain/Confirmacao");
const Lotacao = require("../domain/Lotacao");
const { SENTIDOS, STATUS_CONFIRMACAO: S } = require("../domain/constantes");
const { ErroValidacao, ErroProibido, ErroNaoEncontrado, ErroConflito } = require("../domain/erros");
const V = require("../utils/validacao");
const { dataValida, hojeISO, somarDias } = require("../utils/tempo");
const config = require("../config");

const ordemAlfabetica = new Intl.Collator("pt-BR", { sensitivity: "base" });

/**
 * Núcleo do sistema: confirmação de ida/volta.
 * Regras principais (ver docs/requisitos.md):
 *  - a confirmação é por viagem (rota + data + sentido);
 *  - só alunos que entraram na rota confirmam;
 *  - não se confirma nem cancela depois da partida;
 *  - a lotação é informativa e NUNCA bloqueia (alunos podem ir em pé);
 *  - o motorista registra embarque/ausência no dia da viagem.
 */
class ConfirmacaoService {
    constructor({ confirmacoes, rotas, participacoes, relogio, opcoes = config }) {
        Object.assign(this, { confirmacoes, rotas, participacoes, relogio, opcoes });
    }

    // ---------- helpers ----------

    _expandirSentidos(sentido) {
        const s = String(sentido || "").toUpperCase();
        if (s === "IDA_VOLTA") return [SENTIDOS.IDA, SENTIDOS.VOLTA];
        if (s === SENTIDOS.IDA || s === SENTIDOS.VOLTA) return [s];
        throw new ErroValidacao("Sentido inválido. Use IDA, VOLTA ou IDA_VOLTA.");
    }

    _validarJanela(dataISO, agora) {
        if (!dataValida(dataISO)) throw new ErroValidacao("Data inválida. Use o formato AAAA-MM-DD.");
        const hoje = hojeISO(agora);
        if (dataISO < hoje) throw new ErroValidacao("Não é possível alterar confirmações de datas passadas.");
        if (dataISO > somarDias(hoje, this.opcoes.maxDiasAntecedencia)) {
            throw new ErroValidacao(`Só é possível confirmar com até ${this.opcoes.maxDiasAntecedencia} dias de antecedência.`);
        }
    }

    async _rota(rotaId) {
        const rota = await this.rotas.buscarPorId(V.idNumerico(rotaId, "rota_id"));
        if (!rota) throw new ErroNaoEncontrado("Rota não encontrada.");
        return rota;
    }

    async _lotacao(rota, data, sentido) {
        const ocupacao = await this.confirmacoes.contarOcupacao([rota.id], data);
        return new Lotacao(rota.capacidade, ocupacao[rota.id]?.[sentido] || 0);
    }

    // ---------- casos de uso ----------

    async confirmar(usuario, { rota_id, data, sentido }) {
        if (!usuario.ehAluno()) throw new ErroProibido("Apenas alunos confirmam presença.");
        const agora = this.relogio.agora();
        const sentidos = this._expandirSentidos(sentido);
        this._validarJanela(data, agora);
        const rota = await this._rota(rota_id);

        if (!(await this.participacoes.existe(usuario.id, rota.id))) {
            throw new ErroProibido("Entre na rota com o código antes de confirmar presença.");
        }

        const alterar = [];
        for (const s of sentidos) {
            const viagem = rota.viagem(data, s);
            if (viagem.jaPartiu(agora)) {
                throw new ErroConflito(`A viagem de ${s} (${viagem.horario}) já partiu. Escolha outra viagem.`);
            }
            const existente = await this.confirmacoes.buscar(usuario.id, rota.id, data, s);
            if (existente && ![S.CANCELADA, S.CONFIRMADA].includes(existente.status)) {
                throw new ErroConflito(`A viagem de ${s} já foi registrada como ${existente.status}.`);
            }
            alterar.push(existente
                ? existente.confirmar()
                : Confirmacao.nova({ usuarioId: usuario.id, rotaId: rota.id, dataViagem: data, sentido: s }));
        }

        const salvas = await this.confirmacoes.persistir(alterar);

        // A lotação é só informativa: avisamos, mas a confirmação já foi aceita.
        const lotacao = {};
        const avisos = [];
        for (const s of sentidos) {
            lotacao[s] = (await this._lotacao(rota, data, s)).paraJSON();
            if (lotacao[s].em_pe > 0) {
                avisos.push(`A viagem de ${s} está acima da capacidade (${lotacao[s].em_pe} em pé).`);
            }
        }
        return { confirmacoes: salvas.map((c) => c.paraJSON()), lotacao, avisos };
    }

    async cancelar(usuario, { rota_id, data, sentido }) {
        if (!usuario.ehAluno()) throw new ErroProibido("Apenas alunos cancelam a própria confirmação.");
        const agora = this.relogio.agora();
        const sentidos = this._expandirSentidos(sentido);
        this._validarJanela(data, agora);
        const rota = await this._rota(rota_id);

        const alterar = [];
        for (const s of sentidos) {
            const c = await this.confirmacoes.buscar(usuario.id, rota.id, data, s);
            if (!c || c.status === S.CANCELADA) continue;
            const viagem = rota.viagem(data, s);
            if (viagem.jaPartiu(agora)) {
                throw new ErroConflito(`A viagem de ${s} (${viagem.horario}) já partiu e não pode mais ser cancelada.`);
            }
            alterar.push(c.cancelar());
        }
        if (alterar.length === 0) throw new ErroNaoEncontrado("Não há confirmação ativa para cancelar.");

        const salvas = await this.confirmacoes.persistir(alterar);
        const lotacao = {};
        for (const c of salvas) lotacao[c.sentido] = (await this._lotacao(rota, data, c.sentido)).paraJSON();
        return { confirmacoes: salvas.map((c) => c.paraJSON()), lotacao };
    }

    /** Motorista (ou admin) registra EMBARCADA / AUSENTE, ou desfaz (CONFIRMADA). */
    async registrarSituacao(usuario, confirmacaoId, novoStatus) {
        const confirmacao = await this.confirmacoes.buscarPorId(V.idNumerico(confirmacaoId, "confirmação"));
        if (!confirmacao) throw new ErroNaoEncontrado("Confirmação não encontrada.");
        const rota = await this._rota(confirmacao.rotaId);

        if (!usuario.podeGerenciarRota(rota)) {
            throw new ErroProibido("Somente o motorista da rota ou um administrador registra embarque.");
        }
        const status = String(novoStatus || "").toUpperCase();
        if (![S.EMBARCADA, S.AUSENTE, S.CONFIRMADA].includes(status)) {
            throw new ErroValidacao("Status inválido. Use EMBARCADA, AUSENTE ou CONFIRMADA (para desfazer).");
        }
        if (confirmacao.status === S.CANCELADA) {
            throw new ErroConflito("Esta confirmação foi cancelada pelo aluno e não pode ser alterada.");
        }
        const viagem = rota.viagem(confirmacao.dataViagem, confirmacao.sentido);
        if (!viagem.jaComecouNoDia(this.relogio.agora())) {
            throw new ErroConflito("O embarque só pode ser registrado a partir do dia da viagem.");
        }

        confirmacao.transitar(status);
        const [salva] = await this.confirmacoes.persistir([confirmacao]);
        return salva.paraJSON();
    }

    /** Painel de uma data: lotação e lista (ordem alfabética) de passageiros de cada sentido. */
    async consultarViagens(usuario, rotaId, data) {
        if (!dataValida(data)) throw new ErroValidacao("Data inválida. Use o formato AAAA-MM-DD.");
        const rota = await this._rota(rotaId);
        const gerencia = usuario.podeGerenciarRota(rota);
        if (!gerencia && !(await this.participacoes.existe(usuario.id, rota.id))) {
            throw new ErroProibido("Você não participa desta rota.");
        }

        const agora = this.relogio.agora();
        const registros = await this.confirmacoes.listarDaData(rota.id, data);
        const viagens = {};

        for (const s of [SENTIDOS.IDA, SENTIDOS.VOLTA]) {
            const viagem = rota.viagem(data, s);
            const doSentido = registros.filter((r) => r.confirmacao.sentido === s);
            const ativos = doSentido
                .filter((r) => r.confirmacao.status !== S.CANCELADA)
                .sort((a, b) => ordemAlfabetica.compare(a.nome, b.nome));
            const minha = doSentido.find((r) => r.confirmacao.usuarioId === usuario.id);

            viagens[s] = {
                sentido: s,
                horario: viagem.horario,
                partida: viagem.partida.toISOString(),
                ja_partiu: viagem.jaPartiu(agora),
                lotacao: new Lotacao(rota.capacidade, ativos.filter((r) => r.confirmacao.ocupaLugar()).length).paraJSON(),
                passageiros: ativos.map((r) => ({
                    confirmacao_id: r.confirmacao.id,
                    usuario_id: r.confirmacao.usuarioId,
                    nome: r.nome,
                    status: r.confirmacao.status,
                    ...(gerencia ? { telefone: r.telefone } : {})
                })),
                minha_confirmacao: minha ? { id: minha.confirmacao.id, status: minha.confirmacao.status } : null
            };
        }
        return { rota: rota.paraJSON(), data, pode_registrar_embarque: gerencia, viagens };
    }

    /** Próximas viagens confirmadas do aluno. */
    async minhasConfirmacoes(usuario) {
        const agora = this.relogio.agora();
        const itens = await this.confirmacoes.listarDoUsuario(usuario.id, hojeISO(agora));
        return itens.map(({ confirmacao: c, rotaNome, rotaCodigo, horario }) => {
            const partida = new Date(`${c.dataViagem}T${horario}:00${this.opcoes.fusoOffset}`);
            return {
                ...c.paraJSON(), rota_nome: rotaNome, rota_codigo: rotaCodigo, horario,
                pode_cancelar: c.status === S.CONFIRMADA && agora < partida
            };
        });
    }
}

module.exports = ConfirmacaoService;
