// Cenários funcionais de ponta a ponta (HTTP + PostgreSQL), com relógio simulado.
// Usa um banco de TESTES (o schema é recriado). Ex.: createdb transporte_universitario_test
process.env.DB_NAME = process.env.TEST_DB_NAME || "transporte_universitario_test";
require("dotenv").config();

const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const bcrypt = require("bcryptjs");

const pool = require("../config/db");
const criarApp = require("../app");
const { RelogioFixo } = require("../utils/relogio");
const { hojeISO, somarDias, instante } = require("../utils/tempo");

if (!/test/i.test(process.env.DB_NAME)) throw new Error("Os testes só rodam em banco cujo nome contenha 'test'.");

const HOJE = hojeISO();
const AMANHA = somarDias(HOJE, 1);
const ONTEM = somarDias(HOJE, -1);
const LONGE = somarDias(HOJE, 60);

class Cliente {
    constructor(base) { this.base = base; this.cookie = null; }
    async req(metodo, url, corpo) {
        const r = await fetch(this.base + url, {
            method: metodo,
            headers: { "Content-Type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}) },
            body: corpo ? JSON.stringify(corpo) : undefined
        });
        const set = r.headers.getSetCookie();
        if (set.length) this.cookie = set.map((c) => c.split(";")[0]).join("; ");
        let dados = null;
        try { dados = await r.json(); } catch { /* sem corpo */ }
        return { status: r.status, dados };
    }
    get(u) { return this.req("GET", u); }
    post(u, b) { return this.req("POST", u, b); }
    put(u, b) { return this.req("PUT", u, b); }
    patch(u, b) { return this.req("PATCH", u, b); }
    del(u) { return this.req("DELETE", u); }
    async login(email, senha = "123456") {
        const r = await this.post("/usuarios/login", { email, senha });
        assert.equal(r.status, 200, `login de ${email} falhou`);
        return r.dados.usuario;
    }
}

describe("Cenários funcionais do sistema de transporte", () => {
    let servidor, base;
    let anon, admin, motorista, motorista2, ana, bruno, carla, fora;
    let usuarioAna, rotaId;
    const dadosAluno = (n, email) => ({
        nome: n, email, senha: "123456", telefone: "(84) 98888-0000", cidade: "São Miguel",
        tipo_perfil: "ALUNO", instituicao: "UFERSA"
    });

    before(async () => {
        await pool.query(fs.readFileSync(path.join(__dirname, "../../database/schema.sql"), "utf8"));
        // Relógio simulado: hoje às 07:00 -> a IDA das 06:30 de hoje já partiu; a VOLTA das 17:30 ainda não.
        const app = criarApp({ relogio: new RelogioFixo(instante(HOJE, "07:00")) });
        servidor = app.listen(0);
        base = `http://127.0.0.1:${servidor.address().port}`;

        const hash = await bcrypt.hash("123456", 4);
        await pool.query(
            `INSERT INTO usuario (nome,email,senha,telefone,cidade,tipo_perfil,instituicao)
             VALUES ('Admin','admin@t.com',$1,'1','X','ADMIN','UFERSA')`, [hash]);

        anon = new Cliente(base);
        [admin, motorista, motorista2, ana, bruno, carla, fora] = Array.from({ length: 7 }, () => new Cliente(base));
        await admin.login("admin@t.com");

        for (const [nome, email] of [["Motorista Um", "mot1@t.com"], ["Motorista Dois", "mot2@t.com"]]) {
            const r = await anon.post("/usuarios/cadastro", {
                nome, email, senha: "123456", telefone: "(84) 97777-0000", cidade: "São Miguel", tipo_perfil: "MOTORISTA"
            });
            assert.equal(r.status, 201);
        }
        for (const [nome, email] of [["Ana Beatriz", "ana@t.com"], ["Bruno Costa", "bruno@t.com"], ["Carla Dias", "carla@t.com"], ["Zé de Fora", "fora@t.com"]]) {
            const r = await anon.post("/usuarios/cadastro", dadosAluno(nome, email));
            assert.equal(r.status, 201);
        }
        await motorista.login("mot1@t.com");
        await motorista2.login("mot2@t.com");
        usuarioAna = await ana.login("ana@t.com");
        await bruno.login("bruno@t.com");
        await carla.login("carla@t.com");
        await fora.login("fora@t.com");
    });

    after(async () => {
        await new Promise((r) => servidor.close(r));
        await pool.end();
    });

    describe("CT01 - Cadastro e autenticação (RF1)", () => {
        it("rejeita e-mail duplicado", async () => {
            const r = await anon.post("/usuarios/cadastro", dadosAluno("Outra Ana", "ana@t.com"));
            assert.equal(r.status, 409);
        });
        it("rejeita senha com menos de 6 caracteres", async () => {
            const r = await anon.post("/usuarios/cadastro", { ...dadosAluno("X", "x@t.com"), senha: "123" });
            assert.equal(r.status, 400);
        });
        it("não permite auto-cadastro como ADMIN", async () => {
            const r = await anon.post("/usuarios/cadastro", { ...dadosAluno("Hacker", "h@t.com"), tipo_perfil: "ADMIN" });
            assert.equal(r.status, 403);
        });
        it("aluno exige instituição", async () => {
            const r = await anon.post("/usuarios/cadastro", { ...dadosAluno("Sem Inst", "si@t.com"), instituicao: "" });
            assert.equal(r.status, 400);
        });
        it("login errado devolve 401 genérico e a resposta nunca traz a senha", async () => {
            const ruim = await new Cliente(base).post("/usuarios/login", { email: "ana@t.com", senha: "errada" });
            assert.equal(ruim.status, 401);
            const sessao = await ana.get("/usuarios/sessao");
            assert.equal(sessao.status, 200);
            assert.equal(sessao.dados.usuario.senha, undefined);
            assert.equal(sessao.dados.usuario.senhaHash, undefined);
        });
        it("logout encerra a sessão", async () => {
            const c = new Cliente(base);
            await c.login("fora@t.com");
            await c.post("/usuarios/logout");
            assert.equal((await c.get("/usuarios/sessao")).status, 401);
        });
    });

    describe("CT02 - Autorização por perfil", () => {
        it("lista de usuários exige login e perfil ADMIN", async () => {
            assert.equal((await anon.get("/usuarios")).status, 401);
            assert.equal((await ana.get("/usuarios")).status, 403);
            assert.equal((await admin.get("/usuarios")).status, 200);
        });
        it("aluno não exclui usuários", async () => {
            assert.equal((await ana.del(`/usuarios/${usuarioAna.id + 1}`)).status, 403);
        });
        it("aluno não consegue se promover a ADMIN pelo PUT", async () => {
            const r = await ana.put(`/usuarios/${usuarioAna.id}`, { tipo_perfil: "ADMIN" });
            assert.equal(r.status, 403);
        });
        it("aluno edita o próprio nome sem apagar os demais campos", async () => {
            const r = await ana.put(`/usuarios/${usuarioAna.id}`, { nome: "Ana B. Souza" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.nome, "Ana B. Souza");
            assert.equal(r.dados.email, "ana@t.com");
            assert.equal(r.dados.telefone, "(84) 98888-0000");
        });
        it("aluno não vê o perfil de outro aluno", async () => {
            assert.equal((await ana.get(`/usuarios/${usuarioAna.id + 1}`)).status, 403);
        });
    });

    describe("CT03 - Rotas e vínculo por código (RF2)", () => {
        it("aluno não cadastra rota", async () => {
            assert.equal((await ana.post("/rotas", { nome: "X" })).status, 403);
        });
        it("rejeita rota sem horários ou sem capacidade", async () => {
            const base = { nome: "R", codigo: "R1", cidade_origem: "A", cidade_destino: "B" };
            assert.equal((await admin.post("/rotas", { ...base, capacidade: 2 })).status, 400);
            assert.equal((await admin.post("/rotas", { ...base, horario_ida: "06:30", horario_volta: "17:30", capacidade: 0 })).status, 400);
            assert.equal((await admin.post("/rotas", { ...base, horario_ida: "25:00", horario_volta: "17:30", capacidade: 2 })).status, 400);
        });
        it("admin cadastra rota com motorista e rejeita código repetido", async () => {
            const dados = {
                nome: "São Miguel → UFERSA", codigo: "sm 01", cidade_origem: "São Miguel", cidade_destino: "Pau dos Ferros",
                horario_ida: "06:30", horario_volta: "17:30", capacidade: 2, placa_veiculo: "abc1d23",
                motorista_email: "mot1@t.com"
            };
            const r = await admin.post("/rotas", dados);
            assert.equal(r.status, 201);
            rotaId = r.dados.rota.id;
            assert.equal(r.dados.rota.codigo, "SM01");
            assert.equal(r.dados.rota.motorista_nome, "Motorista Um");
            assert.equal((await admin.post("/rotas", { ...dados, placa_veiculo: "ZZZ0000" })).status, 409);
        });
        it("atualização parcial altera só o enviado", async () => {
            const r = await admin.put(`/rotas/${rotaId}`, { descricao: "Linha diária" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.rota.descricao, "Linha diária");
            assert.equal(r.dados.rota.capacidade, 2);
        });
        it("aluno só vê rotas das quais participa; entra pelo código", async () => {
            assert.deepEqual((await ana.get("/rotas")).dados, []);
            assert.equal((await ana.post("/participacao/entrar", { codigo: "NAO-EXISTE" })).status, 404);
            assert.equal((await ana.post("/participacao/entrar", { codigo: "sm01" })).status, 201);
            assert.equal((await ana.post("/participacao/entrar", { codigo: "SM01" })).status, 409);
            assert.equal((await ana.get("/rotas")).dados.length, 1);
        });
        it("motorista não entra como passageiro, mas enxerga a rota que dirige", async () => {
            assert.equal((await motorista.post("/participacao/entrar", { codigo: "SM01" })).status, 403);
            assert.equal((await motorista.get("/rotas")).dados.length, 1);
            assert.equal((await motorista2.get("/rotas")).dados.length, 0);
        });
        it("demais alunos entram na rota", async () => {
            for (const c of [bruno, carla]) assert.equal((await c.post("/participacao/entrar", { codigo: "SM01" })).status, 201);
        });
        it("aluno de fora não acessa a rota", async () => {
            assert.equal((await fora.get(`/rotas/${rotaId}`)).status, 403);
        });
    });

    describe("CT04 - Confirmar ida e volta por data (RF3)", () => {
        it("ida e volta gera duas confirmações independentes", async () => {
            const r = await ana.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA_VOLTA" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.confirmacoes.length, 2);
            assert.deepEqual(r.dados.confirmacoes.map((c) => c.sentido).sort(), ["IDA", "VOLTA"]);
            assert.equal(r.dados.lotacao.IDA.confirmados, 1);
        });
        it("confirmar de novo é idempotente (não duplica)", async () => {
            await ana.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA" });
            const painel = await ana.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.equal(painel.dados.viagens.IDA.lotacao.confirmados, 1);
        });
        it("mesma rota em outra data é outra confirmação", async () => {
            const depois = somarDias(HOJE, 2);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: depois, sentido: "IDA" })).status, 200);
            const painel = await ana.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.equal(painel.dados.viagens.IDA.lotacao.confirmados, 1);
        });
        it("quem não entrou na rota não confirma", async () => {
            assert.equal((await fora.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA" })).status, 403);
        });
        it("rejeita data passada, data distante e sentido inválido", async () => {
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: ONTEM, sentido: "IDA" })).status, 400);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: LONGE, sentido: "IDA" })).status, 400);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "NOITE" })).status, 400);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: "10/12/2026", sentido: "IDA" })).status, 400);
        });
        it("não confirma viagem que já partiu (IDA de hoje às 07:00), mas a VOLTA de hoje ainda pode", async () => {
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: HOJE, sentido: "IDA" })).status, 409);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: HOJE, sentido: "IDA_VOLTA" })).status, 409);
            assert.equal((await ana.post("/confirmacoes", { rota_id: rotaId, data: HOJE, sentido: "VOLTA" })).status, 200);
        });
        it("falha em ida e volta não deixa confirmação pela metade", async () => {
            const painel = await ana.get(`/confirmacoes/rota/${rotaId}?data=${HOJE}`);
            assert.equal(painel.dados.viagens.IDA.minha_confirmacao, null);
        });
    });

    describe("CT05 - Lotação é informativa e não bloqueia (RF6)", () => {
        it("a 3ª confirmação em veículo de 2 lugares é aceita, com aviso de pessoas em pé", async () => {
            const r1 = await bruno.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA" });
            assert.equal(r1.status, 200);
            assert.equal(r1.dados.lotacao.IDA.situacao, "LOTADO");

            const r2 = await carla.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA" });
            assert.equal(r2.status, 200);
            assert.equal(r2.dados.lotacao.IDA.situacao, "EXCEDIDO");
            assert.equal(r2.dados.lotacao.IDA.em_pe, 1);
            assert.equal(r2.dados.avisos.length, 1);
        });
        it("o motorista vê a lotação excedida no painel", async () => {
            const painel = await motorista.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.equal(painel.dados.viagens.IDA.lotacao.confirmados, 3);
            assert.equal(painel.dados.viagens.IDA.lotacao.em_pe, 1);
        });
    });

    describe("CT06 - Cancelar e reconfirmar (RF4)", () => {
        it("cancelar libera o lugar imediatamente", async () => {
            const r = await carla.post("/confirmacoes/cancelar", { rota_id: rotaId, data: AMANHA, sentido: "IDA" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.lotacao.IDA.confirmados, 2);
            assert.equal(r.dados.lotacao.IDA.em_pe, 0);
        });
        it("cancelar de novo (ou o que nunca foi confirmado) devolve 404", async () => {
            assert.equal((await carla.post("/confirmacoes/cancelar", { rota_id: rotaId, data: AMANHA, sentido: "IDA" })).status, 404);
            assert.equal((await carla.post("/confirmacoes/cancelar", { rota_id: rotaId, data: AMANHA, sentido: "VOLTA" })).status, 404);
        });
        it("pode reconfirmar depois de cancelar (CANCELADA -> CONFIRMADA)", async () => {
            const r = await carla.post("/confirmacoes", { rota_id: rotaId, data: AMANHA, sentido: "IDA" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.confirmacoes[0].status, "CONFIRMADA");
            assert.equal(r.dados.lotacao.IDA.confirmados, 3);
        });
        it("a VOLTA de hoje ainda pode ser cancelada antes da partida", async () => {
            const r = await ana.post("/confirmacoes/cancelar", { rota_id: rotaId, data: HOJE, sentido: "VOLTA" });
            assert.equal(r.status, 200);
            assert.equal(r.dados.confirmacoes[0].status, "CANCELADA");
        });
    });

    describe("CT07 - Painel da viagem (RF5)", () => {
        it("lista passageiros em ordem alfabética", async () => {
            const painel = await ana.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            const nomes = painel.dados.viagens.IDA.passageiros.map((p) => p.nome);
            assert.deepEqual(nomes, [...nomes].sort((a, b) => a.localeCompare(b, "pt-BR")));
            assert.equal(nomes.length, 3);
        });
        it("passageiro não vê telefone dos colegas; motorista vê", async () => {
            const comoAluno = await bruno.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.equal(comoAluno.dados.viagens.IDA.passageiros[0].telefone, undefined);
            assert.equal(comoAluno.dados.pode_registrar_embarque, false);
            const comoMotorista = await motorista.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.ok(comoMotorista.dados.viagens.IDA.passageiros[0].telefone);
            assert.equal(comoMotorista.dados.pode_registrar_embarque, true);
        });
        it("cancelados não aparecem na lista", async () => {
            const painel = await ana.get(`/confirmacoes/rota/${rotaId}?data=${HOJE}`);
            assert.equal(painel.dados.viagens.VOLTA.passageiros.length, 0);
        });
        it("quem não participa da rota não vê o painel", async () => {
            assert.equal((await fora.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`)).status, 403);
            assert.equal((await motorista2.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`)).status, 403);
        });
        it("minhas confirmações traz as próximas viagens do aluno", async () => {
            const r = await ana.get("/confirmacoes/minhas");
            assert.equal(r.status, 200);
            assert.ok(r.dados.length >= 2);
            assert.ok(r.dados.every((c) => c.status !== "CANCELADA"));
        });
    });

    describe("CT08 - Embarque registrado pelo motorista (ciclo de vida)", () => {
        let idHoje, idAmanha;
        before(async () => {
            await bruno.post("/confirmacoes", { rota_id: rotaId, data: HOJE, sentido: "VOLTA" });
            const hoje = await motorista.get(`/confirmacoes/rota/${rotaId}?data=${HOJE}`);
            idHoje = hoje.dados.viagens.VOLTA.passageiros[0].confirmacao_id;
            const amanha = await motorista.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            idAmanha = amanha.dados.viagens.IDA.passageiros[0].confirmacao_id;
        });
        it("aluno não registra embarque", async () => {
            assert.equal((await bruno.patch(`/confirmacoes/${idHoje}/situacao`, { status: "EMBARCADA" })).status, 403);
        });
        it("motorista de outra rota não registra embarque", async () => {
            assert.equal((await motorista2.patch(`/confirmacoes/${idHoje}/situacao`, { status: "EMBARCADA" })).status, 403);
        });
        it("percorre CONFIRMADA -> EMBARCADA -> CONFIRMADA -> AUSENTE -> EMBARCADA", async () => {
            const seq = ["EMBARCADA", "CONFIRMADA", "AUSENTE", "EMBARCADA"];
            for (const status of seq) {
                const r = await motorista.patch(`/confirmacoes/${idHoje}/situacao`, { status });
                assert.equal(r.status, 200, `falhou ao ir para ${status}`);
                assert.equal(r.dados.confirmacao.status, status);
            }
        });
        it("rejeita transição inválida (EMBARCADA -> AUSENTE direto)", async () => {
            assert.equal((await motorista.patch(`/confirmacoes/${idHoje}/situacao`, { status: "AUSENTE" })).status, 409);
        });
        it("embarcado ocupa lugar; aluno não consegue cancelar o que já foi registrado", async () => {
            const r = await bruno.post("/confirmacoes/cancelar", { rota_id: rotaId, data: HOJE, sentido: "VOLTA" });
            assert.equal(r.status, 409);
            const conf = await bruno.post("/confirmacoes", { rota_id: rotaId, data: HOJE, sentido: "VOLTA" });
            assert.equal(conf.status, 409);
        });
        it("não registra embarque de viagem de amanhã", async () => {
            assert.equal((await motorista.patch(`/confirmacoes/${idAmanha}/situacao`, { status: "EMBARCADA" })).status, 409);
        });
        it("status inválido é rejeitado", async () => {
            assert.equal((await motorista.patch(`/confirmacoes/${idHoje}/situacao`, { status: "CANCELADA" })).status, 400);
        });
        it("administrador também pode registrar", async () => {
            assert.equal((await admin.patch(`/confirmacoes/${idHoje}/situacao`, { status: "CONFIRMADA" })).status, 200);
        });
    });

    describe("CT09 - Sair da rota", () => {
        it("sair cancela as confirmações futuras e remove o acesso", async () => {
            assert.equal((await carla.del(`/participacao/rota/${rotaId}`)).status, 200);
            const painel = await bruno.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`);
            assert.equal(painel.dados.viagens.IDA.passageiros.some((p) => p.nome === "Carla Dias"), false);
            assert.equal((await carla.get(`/confirmacoes/rota/${rotaId}?data=${AMANHA}`)).status, 403);
        });
        it("excluir rota remove vínculos e confirmações (cascata)", async () => {
            assert.equal((await ana.del(`/rotas/${rotaId}`)).status, 403);
            assert.equal((await admin.del(`/rotas/${rotaId}`)).status, 200);
            const { rows } = await pool.query("SELECT COUNT(*)::int AS n FROM confirmacao");
            assert.equal(rows[0].n, 0);
        });
    });
});
