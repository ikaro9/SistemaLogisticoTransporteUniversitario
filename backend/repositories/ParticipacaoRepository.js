class ParticipacaoRepository {
    constructor(db) { this.db = db; }

    async existe(usuarioId, rotaId) {
        const { rowCount } = await this.db.query(
            "SELECT 1 FROM participacao WHERE usuario_id = $1 AND rota_id = $2", [usuarioId, rotaId]
        );
        return rowCount > 0;
    }

    async criar(usuarioId, rotaId) {
        const { rows } = await this.db.query(
            "INSERT INTO participacao (usuario_id, rota_id) VALUES ($1, $2) RETURNING id, usuario_id, rota_id, data_entrada",
            [usuarioId, rotaId]
        );
        return rows[0];
    }

    async remover(usuarioId, rotaId) {
        const { rowCount } = await this.db.query(
            "DELETE FROM participacao WHERE usuario_id = $1 AND rota_id = $2", [usuarioId, rotaId]
        );
        return rowCount > 0;
    }

    async listarMembros(rotaId) {
        const { rows } = await this.db.query(
            `SELECT u.id, u.nome, u.telefone, u.email, p.data_entrada
               FROM participacao p JOIN usuario u ON u.id = p.usuario_id
              WHERE p.rota_id = $1 ORDER BY u.nome`, [rotaId]
        );
        return rows;
    }
}

module.exports = ParticipacaoRepository;
