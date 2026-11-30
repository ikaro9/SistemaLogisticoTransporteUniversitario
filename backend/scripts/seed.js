// Popula o banco com dados de demonstração. ATENÇÃO: apaga os dados existentes.
// Uso: npm run seed   (todos os usuários de teste têm a senha 123456)
const bcrypt = require("bcryptjs");
const pool = require("../config/db");
const { hojeISO, somarDias } = require("../utils/tempo");

const SENHA = "123456";

async function main() {
    const hash = await bcrypt.hash(SENHA, 10);
    const hoje = hojeISO();
    const amanha = somarDias(hoje, 1);

    await pool.query("TRUNCATE confirmacao, participacao, rota, usuario RESTART IDENTITY CASCADE");

    const usuarios = [
        ["Administrador Demo", "admin@demo.com", "ADMIN", "UFERSA", "Pau dos Ferros"],
        ["José Motorista", "motorista@demo.com", "MOTORISTA", null, "São Miguel"],
        ["Ana Beatriz", "ana@demo.com", "ALUNO", "UFERSA", "São Miguel"],
        ["Bruno Costa", "bruno@demo.com", "ALUNO", "UFERSA", "São Miguel"],
        ["Carla Dias", "carla@demo.com", "ALUNO", "IFRN", "São Miguel"],
        ["Daniel Evangelista", "daniel@demo.com", "ALUNO", "UFERSA", "Alexandria"],
        ["Elisa Fonseca", "elisa@demo.com", "ALUNO", "UFERSA", "São Miguel"],
        ["Felipe Gomes", "felipe@demo.com", "ALUNO", "UFERSA", "Alexandria"]
    ];
    const id = {};
    for (const [nome, email, tipo, inst, cidade] of usuarios) {
        const { rows } = await pool.query(
            `INSERT INTO usuario (nome, email, senha, telefone, cidade, tipo_perfil, instituicao)
             VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
            [nome, email, hash, "(84) 99999-0000", cidade, tipo, inst]
        );
        id[email.split("@")[0]] = rows[0].id;
    }

    // Capacidade pequena de propósito: com 6 confirmados em 4 lugares dá para demonstrar o "em pé".
    const rotaSM = (await pool.query(
        `INSERT INTO rota (nome, descricao, codigo, cidade_origem, cidade_destino, pontos_parada, horario_ida, horario_volta,
                           capacidade, nome_veiculo, cor_veiculo, placa_veiculo, criador_id, motorista_id)
         VALUES ('São Miguel → UFERSA','Linha diária para o campus de Pau dos Ferros','SAOMIGUEL','São Miguel','Pau dos Ferros',
                 'Praça central; Posto BR; Entrada do campus','06:30','17:30',4,'Van','Branca','ABC1D23',$1,$2) RETURNING id`,
        [id.admin, id.motorista]
    )).rows[0].id;
    const rotaAL = (await pool.query(
        `INSERT INTO rota (nome, descricao, codigo, cidade_origem, cidade_destino, horario_ida, horario_volta,
                           capacidade, nome_veiculo, cor_veiculo, placa_veiculo, criador_id)
         VALUES ('Alexandria → UFERSA','Linha diária Alexandria/Pau dos Ferros','ALEXANDRIA','Alexandria','Pau dos Ferros',
                 '06:00','17:45',40,'Ônibus','Azul','XYZ9K88',$1) RETURNING id`,
        [id.admin]
    )).rows[0].id;

    for (const aluno of ["ana", "bruno", "carla", "daniel", "elisa", "felipe"]) {
        await pool.query("INSERT INTO participacao (usuario_id, rota_id) VALUES ($1,$2)", [id[aluno], rotaSM]);
    }
    for (const aluno of ["daniel", "felipe"]) {
        await pool.query("INSERT INTO participacao (usuario_id, rota_id) VALUES ($1,$2)", [id[aluno], rotaAL]);
    }

    const confirmar = (aluno, data, sentido, status) => pool.query(
        `INSERT INTO confirmacao (usuario_id, rota_id, data_viagem, sentido, status, confirmada_em)
         VALUES ($1,$2,$3,$4,$5,NOW())`,
        [id[aluno], rotaSM, data, sentido, status]
    );

    // Hoje: demonstra o registro de embarque feito pelo motorista.
    await confirmar("ana", hoje, "IDA", "EMBARCADA");
    await confirmar("bruno", hoje, "IDA", "EMBARCADA");
    await confirmar("carla", hoje, "IDA", "CONFIRMADA");
    await confirmar("daniel", hoje, "IDA", "CONFIRMADA");
    await confirmar("elisa", hoje, "IDA", "CANCELADA");
    for (const a of ["ana", "bruno", "carla"]) await confirmar(a, hoje, "VOLTA", "CONFIRMADA");

    // Amanhã: IDA com 6 confirmados para 4 lugares (2 em pé).
    for (const a of ["ana", "bruno", "carla", "daniel", "elisa", "felipe"]) await confirmar(a, amanha, "IDA", "CONFIRMADA");
    for (const a of ["ana", "bruno", "carla"]) await confirmar(a, amanha, "VOLTA", "CONFIRMADA");

    console.log("Dados de demonstração criados. Logins (senha 123456):");
    console.log("  admin@demo.com | motorista@demo.com | ana@demo.com | bruno@demo.com | carla@demo.com ...");
    console.log("  Rotas: códigos SAOMIGUEL (capacidade 4) e ALEXANDRIA (capacidade 40)");
    await pool.end();
}

main().catch((erro) => {
    console.error("Falha ao popular o banco:", erro.message);
    process.exit(1);
});
