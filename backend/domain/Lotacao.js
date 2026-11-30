/**
 * Objeto de valor: situação de ocupação de uma viagem.
 * É apenas informativa. A lotação NÃO bloqueia confirmações, porque na prática
 * alguns alunos viajam em pé (ver RF6 em docs/requisitos.md).
 */
class Lotacao {
    constructor(capacidade, confirmados) {
        this.capacidade = Number(capacidade);
        this.confirmados = Number(confirmados);
    }

    get vagasLivres() { return Math.max(this.capacidade - this.confirmados, 0); }
    get emPe() { return Math.max(this.confirmados - this.capacidade, 0); }
    get percentual() {
        return this.capacidade > 0 ? Math.round((this.confirmados / this.capacidade) * 100) : 0;
    }

    /** DISPONIVEL (há assentos) | LOTADO (exatamente cheio) | EXCEDIDO (há gente em pé) */
    get situacao() {
        if (this.confirmados > this.capacidade) return "EXCEDIDO";
        if (this.confirmados === this.capacidade) return "LOTADO";
        return "DISPONIVEL";
    }

    paraJSON() {
        return {
            capacidade: this.capacidade,
            confirmados: this.confirmados,
            vagas_livres: this.vagasLivres,
            em_pe: this.emPe,
            percentual: this.percentual,
            situacao: this.situacao
        };
    }
}

module.exports = Lotacao;
