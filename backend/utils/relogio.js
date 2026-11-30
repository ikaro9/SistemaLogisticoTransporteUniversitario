/** Relógio injetável: nos testes substituímos por um relógio fixo para simular horários. */
const relogioSistema = { agora: () => new Date() };

class RelogioFixo {
    constructor(instante) { this.instante = instante; }
    agora() { return new Date(this.instante); }
}

module.exports = { relogioSistema, RelogioFixo };
