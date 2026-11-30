const Usuario = require("../domain/Usuario");

const COLUNAS = "id, nome, email, senha, telefone, cidade, tipo_perfil, instituicao";

function paraUsuario(r) {
    return r && new Usuario({
        id: r.id, nome: r.nome, email: r.email, telefone: r.telefone, cidade: r.cidade,
        tipoPerfil: r.tipo_perfil, instituicao: r.instituicao, senhaHash: r.senha
    });
}

// Campos que podem ser atualizados (propriedade do domínio -> coluna).
const ATUALIZAVEIS = {
    nome: "nome", telefone: "telefone", cidade: "cidade", instituicao: "instituicao",
    tipoPerfil: "tipo_perfil", senhaHash: "senha"
};

class UsuarioRepository {
    constructor(db) { this.db = db; }

    async criar(u) {
        const { rows } = await this.db.query(
            `INSERT INTO usuario (nome, email, senha, telefone, cidade, tipo_perfil, instituicao)
             VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING ${COLUNAS}`,
            [u.nome, u.email, u.senhaHash, u.telefone, u.cidade, u.tipoPerfil, u.instituicao]
        );
        return paraUsuario(rows[0]);
    }

    async buscarPorEmail(email) {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} FROM usuario WHERE email = $1`, [email]);
        return paraUsuario(rows[0]);
    }

    async buscarPorId(id) {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} FROM usuario WHERE id = $1`, [id]);
        return paraUsuario(rows[0]);
    }

    async listar() {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} FROM usuario ORDER BY nome`);
        return rows.map(paraUsuario);
    }

    /** Atualiza apenas os campos informados (evita sobrescrever o resto com NULL). */
    async atualizar(id, campos) {
        const sets = [];
        const valores = [];
        for (const [prop, coluna] of Object.entries(ATUALIZAVEIS)) {
            if (campos[prop] !== undefined) {
                valores.push(campos[prop]);
                sets.push(`${coluna} = $${valores.length}`);
            }
        }
        if (sets.length === 0) return this.buscarPorId(id);
        valores.push(id);
        const { rows } = await this.db.query(
            `UPDATE usuario SET ${sets.join(", ")} WHERE id = $${valores.length} RETURNING ${COLUNAS}`, valores
        );
        return paraUsuario(rows[0]);
    }

    async remover(id) {
        const { rows } = await this.db.query(`DELETE FROM usuario WHERE id = $1 RETURNING ${COLUNAS}`, [id]);
        return paraUsuario(rows[0]);
    }
}

module.exports = UsuarioRepository;
