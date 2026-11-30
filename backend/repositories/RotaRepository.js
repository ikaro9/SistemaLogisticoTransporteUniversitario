const Rota = require("../domain/Rota");

const COLUNAS = `
    r.id, r.nome, r.descricao, r.codigo, r.cidade_origem, r.cidade_destino, r.pontos_parada,
    to_char(r.horario_ida, 'HH24:MI')   AS horario_ida,
    to_char(r.horario_volta, 'HH24:MI') AS horario_volta,
    r.capacidade, r.nome_veiculo, r.cor_veiculo, r.placa_veiculo,
    r.criador_id, r.motorista_id, m.nome AS motorista_nome`;

const FROM = "FROM rota r LEFT JOIN usuario m ON m.id = r.motorista_id";

function paraRota(r) {
    return r && new Rota({
        id: r.id, nome: r.nome, descricao: r.descricao, codigo: r.codigo,
        cidadeOrigem: r.cidade_origem, cidadeDestino: r.cidade_destino, pontosParada: r.pontos_parada,
        horarioIda: r.horario_ida, horarioVolta: r.horario_volta, capacidade: r.capacidade,
        nomeVeiculo: r.nome_veiculo, corVeiculo: r.cor_veiculo, placaVeiculo: r.placa_veiculo,
        criadorId: r.criador_id, motoristaId: r.motorista_id, motoristaNome: r.motorista_nome
    });
}

// Colunas atualizáveis (as chaves chegam já validadas pelo RotaService).
const ATUALIZAVEIS = [
    "nome", "descricao", "codigo", "cidade_origem", "cidade_destino", "pontos_parada",
    "horario_ida", "horario_volta", "capacidade", "nome_veiculo", "cor_veiculo", "placa_veiculo", "motorista_id"
];

class RotaRepository {
    constructor(db) { this.db = db; }

    async inserir(d) {
        const { rows } = await this.db.query(
            `INSERT INTO rota (nome, descricao, codigo, cidade_origem, cidade_destino, pontos_parada,
                               horario_ida, horario_volta, capacidade, nome_veiculo, cor_veiculo, placa_veiculo,
                               criador_id, motorista_id)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
            [d.nome, d.descricao, d.codigo, d.cidade_origem, d.cidade_destino, d.pontos_parada,
             d.horario_ida, d.horario_volta, d.capacidade, d.nome_veiculo, d.cor_veiculo, d.placa_veiculo,
             d.criador_id, d.motorista_id]
        );
        return this.buscarPorId(rows[0].id);
    }

    async buscarPorId(id) {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} ${FROM} WHERE r.id = $1`, [id]);
        return paraRota(rows[0]);
    }

    async buscarPorCodigo(codigo) {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} ${FROM} WHERE r.codigo = $1`, [codigo]);
        return paraRota(rows[0]);
    }

    /** Rotas que o usuário enxerga: admin = todas; motorista = as suas; aluno = as que participa. */
    async listarVisiveis(usuario) {
        let sql = `SELECT ${COLUNAS} ${FROM}`;
        const params = [];
        if (usuario.ehMotorista()) {
            sql += " WHERE r.motorista_id = $1 OR r.criador_id = $1";
            params.push(usuario.id);
        } else if (usuario.ehAluno()) {
            sql += " JOIN participacao p ON p.rota_id = r.id WHERE p.usuario_id = $1";
            params.push(usuario.id);
        }
        const { rows } = await this.db.query(`${sql} ORDER BY r.nome`, params);
        return rows.map(paraRota);
    }

    async atualizar(id, campos) {
        const sets = [];
        const valores = [];
        for (const coluna of ATUALIZAVEIS) {
            if (campos[coluna] !== undefined) {
                valores.push(campos[coluna]);
                sets.push(`${coluna} = $${valores.length}`);
            }
        }
        if (sets.length > 0) {
            valores.push(id);
            await this.db.query(`UPDATE rota SET ${sets.join(", ")} WHERE id = $${valores.length}`, valores);
        }
        return this.buscarPorId(id);
    }

    async remover(id) {
        const rota = await this.buscarPorId(id);
        if (!rota) return null;
        await this.db.query("DELETE FROM rota WHERE id = $1", [id]);
        return rota;
    }
}

module.exports = RotaRepository;
