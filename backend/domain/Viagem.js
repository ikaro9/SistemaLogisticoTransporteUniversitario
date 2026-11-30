const { instante, hojeISO } = require("../utils/tempo");

/** Uma ocorrência concreta de uma rota: (rota, data, sentido). Ex.: Rota X, 10/12, IDA. */
class Viagem {
    constructor(rota, dataISO, sentido) {
        this.rota = rota;
        this.data = dataISO;
        this.sentido = sentido;
    }

    get horario() { return this.rota.horarioDe(this.sentido); }
    get partida() { return instante(this.data, this.horario); }

    jaPartiu(agora = new Date()) { return agora >= this.partida; }

    /** A data da viagem já chegou (hoje ou antes)? Usado para liberar o registro de embarque. */
    jaComecouNoDia(agora = new Date()) { return this.data <= hojeISO(agora); }
}

module.exports = Viagem;
