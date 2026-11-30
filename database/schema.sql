-- Sistema Logístico de Transporte Universitário
-- ATENÇÃO: este script RECRIA as tabelas (apaga os dados). Use apenas em desenvolvimento.

DROP TABLE IF EXISTS confirmacao CASCADE;
DROP TABLE IF EXISTS participacao CASCADE;
DROP TABLE IF EXISTS rota CASCADE;
DROP TABLE IF EXISTS usuario CASCADE;

CREATE TABLE usuario (
    id          SERIAL PRIMARY KEY,
    nome        VARCHAR(100) NOT NULL,
    email       VARCHAR(100) UNIQUE NOT NULL,
    senha       VARCHAR(255) NOT NULL,
    telefone    VARCHAR(20)  NOT NULL,
    cidade      VARCHAR(50)  NOT NULL,
    tipo_perfil VARCHAR(20)  NOT NULL CHECK (tipo_perfil IN ('ALUNO', 'MOTORISTA', 'ADMIN')),
    instituicao VARCHAR(100)
);

-- Uma rota é o "serviço fixo" (ex.: São Miguel -> UFERSA, saindo às 06:30 e voltando às 17:30).
-- A capacidade é informativa: não impede confirmações (ver RF6).
CREATE TABLE rota (
    id             SERIAL PRIMARY KEY,
    nome           VARCHAR(150) NOT NULL,
    descricao      TEXT,
    codigo         VARCHAR(20)  NOT NULL UNIQUE,
    cidade_origem  VARCHAR(80)  NOT NULL,
    cidade_destino VARCHAR(80)  NOT NULL,
    pontos_parada  TEXT,
    horario_ida    TIME NOT NULL,
    horario_volta  TIME NOT NULL,
    capacidade     INTEGER NOT NULL CHECK (capacidade > 0),

    nome_veiculo   VARCHAR(100),
    cor_veiculo    VARCHAR(50),
    placa_veiculo  VARCHAR(20) UNIQUE,

    criador_id     INTEGER REFERENCES usuario(id) ON DELETE SET NULL,
    motorista_id   INTEGER REFERENCES usuario(id) ON DELETE SET NULL
);

-- Vínculo do aluno com a rota (entrou usando o código da rota).
CREATE TABLE participacao (
    id           SERIAL PRIMARY KEY,
    usuario_id   INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    rota_id      INTEGER NOT NULL REFERENCES rota(id)    ON DELETE CASCADE,
    data_entrada TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (usuario_id, rota_id)
);

-- Confirmação de presença em UMA viagem (rota + data + sentido).
-- "Ida e volta" = duas linhas. O ciclo de vida está em docs/modelagem.md (diagrama de estados).
CREATE TABLE confirmacao (
    id            SERIAL PRIMARY KEY,
    usuario_id    INTEGER NOT NULL REFERENCES usuario(id) ON DELETE CASCADE,
    rota_id       INTEGER NOT NULL REFERENCES rota(id)    ON DELETE CASCADE,
    data_viagem   DATE        NOT NULL,
    sentido       VARCHAR(10) NOT NULL CHECK (sentido IN ('IDA', 'VOLTA')),
    status        VARCHAR(15) NOT NULL DEFAULT 'CONFIRMADA'
                  CHECK (status IN ('CONFIRMADA', 'CANCELADA', 'EMBARCADA', 'AUSENTE')),
    confirmada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    atualizada_em TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (usuario_id, rota_id, data_viagem, sentido)
);

CREATE INDEX idx_confirmacao_viagem  ON confirmacao (rota_id, data_viagem, sentido);
CREATE INDEX idx_confirmacao_usuario ON confirmacao (usuario_id, data_viagem);
