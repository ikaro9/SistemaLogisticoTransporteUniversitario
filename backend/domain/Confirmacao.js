const { STATUS_CONFIRMACAO: S } = require("./constantes");
const { ErroConflito } = require("./erros");

/**
 * Transições permitidas do ciclo de vida de uma confirmação.
 * É a mesma tabela do diagrama de estados em docs/modelagem.md.
 */
const TRANSICOES = Object.freeze({
    [S.CONFIRMADA]: [S.CANCELADA, S.EMBARCADA, S.AUSENTE],
    [S.CANCELADA]: [S.CONFIRMADA],
    [S.EMBARCADA]: [S.CONFIRMADA],
    [S.AUSENTE]: [S.EMBARCADA, S.CONFIRMADA]
});

/**
 * Confirmação de presença de um aluno em UMA viagem (rota + data + sentido).
 * "Ida e volta" gera duas confirmações independentes.
 */
class Confirmacao {
    constructor({ id = null, usuarioId, rotaId, dataViagem, sentido, status = S.CONFIRMADA, confirmadaEm = new Date(), atualizadaEm = new Date() }) {
        Object.assign(this, { id, usuarioId, rotaId, dataViagem, sentido, status, confirmadaEm, atualizadaEm });
    }

    static nova({ usuarioId, rotaId, dataViagem, sentido }) {
        return new Confirmacao({ usuarioId, rotaId, dataViagem, sentido });
    }

    podeIrPara(novoStatus) {
        return TRANSICOES[this.status].includes(novoStatus);
    }

    transitar(novoStatus) {
        if (!this.podeIrPara(novoStatus)) {
            throw new ErroConflito(`Operação inválida: a confirmação está "${this.status}" e não pode passar para "${novoStatus}".`);
        }
        const agora = new Date();
        this.status = novoStatus;
        this.atualizadaEm = agora;
        if (novoStatus === S.CONFIRMADA) this.confirmadaEm = agora;
        return this;
    }

    /** Idempotente: confirmar algo já confirmado não é erro. */
    confirmar() { return this.status === S.CONFIRMADA ? this : this.transitar(S.CONFIRMADA); }
    cancelar() { return this.transitar(S.CANCELADA); }
    registrarEmbarque() { return this.transitar(S.EMBARCADA); }
    registrarAusencia() { return this.transitar(S.AUSENTE); }

    /** Ocupa lugar no veículo (conta para a lotação)? */
    ocupaLugar() { return this.status === S.CONFIRMADA || this.status === S.EMBARCADA; }


    paraJSON() {
        return {
            id: this.id, usuario_id: this.usuarioId, rota_id: this.rotaId,
            data_viagem: this.dataViagem, sentido: this.sentido, status: this.status,
            confirmada_em: this.confirmadaEm, atualizada_em: this.atualizadaEm
        };
    }
}

module.exports = Confirmacao;
module.exports.TRANSICOES = TRANSICOES;
