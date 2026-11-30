/** Erro previsto pelas regras de negócio; carrega o status HTTP correspondente. */
class ErroAplicacao extends Error {
    constructor(mensagem, status = 400) {
        super(mensagem);
        this.name = this.constructor.name;
        this.status = status;
    }
}

class ErroValidacao extends ErroAplicacao { constructor(m) { super(m, 400); } }
class ErroNaoAutenticado extends ErroAplicacao { constructor(m = "Acesso negado. Faça login para continuar.") { super(m, 401); } }
class ErroProibido extends ErroAplicacao { constructor(m = "Você não tem permissão para esta operação.") { super(m, 403); } }
class ErroNaoEncontrado extends ErroAplicacao { constructor(m = "Recurso não encontrado.") { super(m, 404); } }
class ErroConflito extends ErroAplicacao { constructor(m) { super(m, 409); } }

module.exports = { ErroAplicacao, ErroValidacao, ErroNaoAutenticado, ErroProibido, ErroNaoEncontrado, ErroConflito };
