const { SENTIDOS } = require("./constantes");
const Viagem = require("./Viagem");

class Rota {
    constructor({
        id, nome, descricao = null, codigo, cidadeOrigem, cidadeDestino, pontosParada = null,
        horarioIda, horarioVolta, capacidade, nomeVeiculo = null, corVeiculo = null, placaVeiculo = null,
        criadorId = null, motoristaId = null, motoristaNome = null
    }) {
        Object.assign(this, {
            id, nome, descricao, codigo, cidadeOrigem, cidadeDestino, pontosParada,
            horarioIda, horarioVolta, capacidade, nomeVeiculo, corVeiculo, placaVeiculo,
            criadorId, motoristaId, motoristaNome
        });
    }

    horarioDe(sentido) {
        return sentido === SENTIDOS.IDA ? this.horarioIda : this.horarioVolta;
    }

    viagem(dataISO, sentido) {
        return new Viagem(this, dataISO, sentido);
    }

    paraJSON() {
        return {
            id: this.id, nome: this.nome, descricao: this.descricao, codigo: this.codigo,
            cidade_origem: this.cidadeOrigem, cidade_destino: this.cidadeDestino,
            pontos_parada: this.pontosParada,
            horario_ida: this.horarioIda, horario_volta: this.horarioVolta,
            capacidade: this.capacidade,
            nome_veiculo: this.nomeVeiculo, cor_veiculo: this.corVeiculo, placa_veiculo: this.placaVeiculo,
            criador_id: this.criadorId, motorista_id: this.motoristaId, motorista_nome: this.motoristaNome
        };
    }
}

module.exports = Rota;
