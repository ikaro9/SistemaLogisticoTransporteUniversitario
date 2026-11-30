const Confirmacao = require("../domain/Confirmacao");

const COLUNAS = "id, usuario_id, rota_id, data_viagem, sentido, status, confirmada_em, atualizada_em";

function paraConfirmacao(r) {
    return r && new Confirmacao({
        id: r.id, usuarioId: r.usuario_id, rotaId: r.rota_id, dataViagem: r.data_viagem,
        sentido: r.sentido, status: r.status, confirmadaEm: r.confirmada_em, atualizadaEm: r.atualizada_em
    });
}

class ConfirmacaoRepository {
    /** @param db pool do pg (precisa de .connect() para as transações) */
    constructor(db) { this.db = db; }

    async buscar(usuarioId, rotaId, dataViagem, sentido) {
        const { rows } = await this.db.query(
            `SELECT ${COLUNAS} FROM confirmacao
              WHERE usuario_id = $1 AND rota_id = $2 AND data_viagem = $3 AND sentido = $4`,
            [usuarioId, rotaId, dataViagem, sentido]
        );
        return paraConfirmacao(rows[0]);
    }

    async buscarPorId(id) {
        const { rows } = await this.db.query(`SELECT ${COLUNAS} FROM confirmacao WHERE id = $1`, [id]);
        return paraConfirmacao(rows[0]);
    }

    /**
     * Grava (insere ou atualiza) várias confirmações em uma única transação,
     * para que "ida e volta" nunca fique pela metade.
     */
    async persistir(confirmacoes) {
        const client = await this.db.connect();
        try {
            await client.query("BEGIN");
            const salvas = [];
            for (const c of confirmacoes) {
                const { rows } = await client.query(
                    `INSERT INTO confirmacao (usuario_id, rota_id, data_viagem, sentido, status, confirmada_em, atualizada_em)
                     VALUES ($1,$2,$3,$4,$5,$6,$7)
                     ON CONFLICT (usuario_id, rota_id, data_viagem, sentido)
                     DO UPDATE SET status = EXCLUDED.status,
                                   confirmada_em = EXCLUDED.confirmada_em,
                                   atualizada_em = EXCLUDED.atualizada_em
                     RETURNING ${COLUNAS}`,
                    [c.usuarioId, c.rotaId, c.dataViagem, c.sentido, c.status, c.confirmadaEm, c.atualizadaEm]
                );
                salvas.push(paraConfirmacao(rows[0]));
            }
            await client.query("COMMIT");
            return salvas;
        } catch (erro) {
            await client.query("ROLLBACK");
            throw erro;
        } finally {
            client.release();
        }
    }

    /** Confirmações de uma data numa rota, já com os dados do passageiro. */
    async listarDaData(rotaId, dataViagem) {
        const { rows } = await this.db.query(
            `SELECT c.${COLUNAS.split(", ").join(", c.")}, u.nome AS usuario_nome, u.telefone AS usuario_telefone
               FROM confirmacao c JOIN usuario u ON u.id = c.usuario_id
              WHERE c.rota_id = $1 AND c.data_viagem = $2`,
            [rotaId, dataViagem]
        );
        return rows.map((r) => ({
            confirmacao: paraConfirmacao(r), nome: r.usuario_nome, telefone: r.usuario_telefone
        }));
    }

    /** Próximas viagens do aluno (a partir de uma data), com os dados da rota. */
    async listarDoUsuario(usuarioId, aPartirDe) {
        const { rows } = await this.db.query(
            `SELECT c.${COLUNAS.split(", ").join(", c.")}, r.nome AS rota_nome, r.codigo AS rota_codigo,
                    to_char(r.horario_ida, 'HH24:MI') AS horario_ida, to_char(r.horario_volta, 'HH24:MI') AS horario_volta
               FROM confirmacao c JOIN rota r ON r.id = c.rota_id
              WHERE c.usuario_id = $1 AND c.data_viagem >= $2 AND c.status <> 'CANCELADA'
              ORDER BY c.data_viagem, c.sentido`,
            [usuarioId, aPartirDe]
        );
        return rows.map((r) => ({
            confirmacao: paraConfirmacao(r), rotaNome: r.rota_nome, rotaCodigo: r.rota_codigo,
            horario: r.sentido === "IDA" ? r.horario_ida : r.horario_volta
        }));
    }

    /** Quantos lugares estão ocupados por rota/sentido em uma data. Retorna { rotaId: { IDA: n, VOLTA: n } } */
    async contarOcupacao(rotaIds, dataViagem) {
        if (rotaIds.length === 0) return {};
        const { rows } = await this.db.query(
            `SELECT rota_id, sentido, COUNT(*)::int AS total
               FROM confirmacao
              WHERE rota_id = ANY($1) AND data_viagem = $2 AND status IN ('CONFIRMADA', 'EMBARCADA')
              GROUP BY rota_id, sentido`,
            [rotaIds, dataViagem]
        );
        const mapa = {};
        for (const r of rows) {
            (mapa[r.rota_id] ||= {})[r.sentido] = r.total;
        }
        return mapa;
    }

    /** Usado ao sair de uma rota: cancela o que ainda está por vir. */
    async cancelarFuturas(usuarioId, rotaId, aPartirDe) {
        await this.db.query(
            `UPDATE confirmacao SET status = 'CANCELADA', atualizada_em = NOW()
              WHERE usuario_id = $1 AND rota_id = $2 AND data_viagem >= $3 AND status = 'CONFIRMADA'`,
            [usuarioId, rotaId, aPartirDe]
        );
    }
}

module.exports = ConfirmacaoRepository;
