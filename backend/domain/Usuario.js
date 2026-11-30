const { PERFIS } = require("./constantes");

class Usuario {
    constructor({ id, nome, email, telefone, cidade, tipoPerfil, instituicao = null, senhaHash = null }) {
        this.id = id;
        this.nome = nome;
        this.email = email;
        this.telefone = telefone;
        this.cidade = cidade;
        this.tipoPerfil = tipoPerfil;
        this.instituicao = instituicao;
        this.senhaHash = senhaHash;
    }

    ehAluno() { return this.tipoPerfil === PERFIS.ALUNO; }
    ehMotorista() { return this.tipoPerfil === PERFIS.MOTORISTA; }
    ehAdmin() { return this.tipoPerfil === PERFIS.ADMIN; }

    podeCriarRota() { return this.ehAdmin() || this.ehMotorista(); }

    /** Administrador gerencia qualquer rota; motorista, apenas as que dirige ou criou. */
    podeGerenciarRota(rota) {
        if (this.ehAdmin()) return true;
        return this.ehMotorista() && (rota.motoristaId === this.id || rota.criadorId === this.id);
    }

    paraJSON() {
        return {
            id: this.id, nome: this.nome, email: this.email, telefone: this.telefone,
            cidade: this.cidade, tipo_perfil: this.tipoPerfil, instituicao: this.instituicao
        };
    }
}

module.exports = Usuario;
