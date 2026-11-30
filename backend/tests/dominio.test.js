const { test, describe } = require("node:test");
const assert = require("node:assert/strict");

const Confirmacao = require("../domain/Confirmacao");
const Lotacao = require("../domain/Lotacao");
const Rota = require("../domain/Rota");
const Usuario = require("../domain/Usuario");
const { STATUS_CONFIRMACAO: S } = require("../domain/constantes");
const { TRANSICOES } = Confirmacao;
const { hojeISO, instante } = require("../utils/tempo");

const nova = (status = S.CONFIRMADA) =>
    new Confirmacao({ usuarioId: 1, rotaId: 1, dataViagem: "2026-12-10", sentido: "IDA", status });

describe("Lotacao (informativa, nunca bloqueia)", () => {
    test("situações DISPONIVEL, LOTADO e EXCEDIDO", () => {
        assert.equal(new Lotacao(4, 3).situacao, "DISPONIVEL");
        assert.equal(new Lotacao(4, 4).situacao, "LOTADO");
        const excedida = new Lotacao(4, 6);
        assert.equal(excedida.situacao, "EXCEDIDO");
        assert.equal(excedida.emPe, 2);
        assert.equal(excedida.vagasLivres, 0);
    });
    test("percentual", () => assert.equal(new Lotacao(40, 10).percentual, 25));
});

describe("Confirmacao: máquina de estados", () => {
    // Percorre as 16 combinações e confere com a tabela TRANSICOES (a mesma do diagrama de estados).
    for (const de of Object.values(S)) {
        for (const para of Object.values(S)) {
            const esperado = TRANSICOES[de].includes(para);
            test(`${de} -> ${para} ${esperado ? "é permitida" : "é rejeitada"}`, () => {
                const c = nova(de);
                if (esperado) assert.equal(c.transitar(para).status, para);
                else assert.throws(() => c.transitar(para), /Operação inválida/);
            });
        }
    }

    test("confirmar é idempotente", () => {
        const c = nova();
        assert.equal(c.confirmar().status, S.CONFIRMADA);
    });
    test("cancelar e reconfirmar atualizam confirmadaEm", () => {
        const c = nova();
        c.confirmadaEm = new Date("2020-01-01");
        c.cancelar();
        c.confirmar();
        assert.ok(c.confirmadaEm > new Date("2020-01-02"));
    });
    test("só CONFIRMADA e EMBARCADA ocupam lugar", () => {
        assert.equal(nova(S.CONFIRMADA).ocupaLugar(), true);
        assert.equal(nova(S.EMBARCADA).ocupaLugar(), true);
        assert.equal(nova(S.CANCELADA).ocupaLugar(), false);
        assert.equal(nova(S.AUSENTE).ocupaLugar(), false);
    });
});

describe("Rota e Viagem", () => {
    const rota = new Rota({
        id: 1, nome: "R", codigo: "R1", cidadeOrigem: "A", cidadeDestino: "B",
        horarioIda: "06:30", horarioVolta: "17:30", capacidade: 4
    });
    test("horário depende do sentido", () => {
        assert.equal(rota.viagem("2026-12-10", "IDA").horario, "06:30");
        assert.equal(rota.viagem("2026-12-10", "VOLTA").horario, "17:30");
    });
    test("jaPartiu compara com o horário de partida", () => {
        const v = rota.viagem("2026-12-10", "IDA");
        assert.equal(v.jaPartiu(instante("2026-12-10", "06:29")), false);
        assert.equal(v.jaPartiu(instante("2026-12-10", "06:30")), true);
    });
});

describe("Usuario: permissões", () => {
    const rota = { motoristaId: 7, criadorId: 1 };
    test("admin gerencia qualquer rota", () => assert.equal(new Usuario({ id: 99, tipoPerfil: "ADMIN" }).podeGerenciarRota(rota), true));
    test("motorista gerencia só a própria", () => {
        assert.equal(new Usuario({ id: 7, tipoPerfil: "MOTORISTA" }).podeGerenciarRota(rota), true);
        assert.equal(new Usuario({ id: 8, tipoPerfil: "MOTORISTA" }).podeGerenciarRota(rota), false);
    });
    test("aluno não gerencia nem cria rota", () => {
        const aluno = new Usuario({ id: 7, tipoPerfil: "ALUNO" });
        assert.equal(aluno.podeGerenciarRota(rota), false);
        assert.equal(aluno.podeCriarRota(), false);
    });
});

describe("Tempo", () => {
    test("hojeISO usa o fuso de Fortaleza, não o do servidor", () => {
        // 02:00 UTC de 10/12 ainda é 23:00 de 09/12 em Fortaleza (UTC-3)
        assert.equal(hojeISO(new Date("2026-12-10T02:00:00Z")), "2026-12-09");
        assert.equal(hojeISO(new Date("2026-12-10T03:00:00Z")), "2026-12-10");
    });
});
