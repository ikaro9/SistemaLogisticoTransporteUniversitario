const path = require("path");
const express = require("express");
const cors = require("cors");
const session = require("express-session");

const config = require("./config");
const pool = require("./config/db");
const { relogioSistema } = require("./utils/relogio");

const UsuarioRepository = require("./repositories/UsuarioRepository");
const RotaRepository = require("./repositories/RotaRepository");
const ParticipacaoRepository = require("./repositories/ParticipacaoRepository");
const ConfirmacaoRepository = require("./repositories/ConfirmacaoRepository");

const UsuarioService = require("./services/UsuarioService");
const RotaService = require("./services/RotaService");
const ParticipacaoService = require("./services/ParticipacaoService");
const ConfirmacaoService = require("./services/ConfirmacaoService");

const criarUsuarioController = require("./controllers/usuarioController");
const criarRotaController = require("./controllers/rotaController");
const criarParticipacaoController = require("./controllers/participacaoController");
const criarConfirmacaoController = require("./controllers/confirmacaoController");

const criarUsuarioRoutes = require("./routes/usuarioRoutes");
const criarRotaRoutes = require("./routes/rotaRoutes");
const criarParticipacaoRoutes = require("./routes/participacaoRoutes");
const criarConfirmacaoRoutes = require("./routes/confirmacaoRoutes");

const criarAuthMiddleware = require("./middlewares/authMiddleware");
const errorHandler = require("./middlewares/errorHandler");

/**
 * Raiz de composição: cria os objetos e injeta as dependências (repositórios -> serviços -> controllers).
 * Receber `db` e `relogio` por parâmetro permite testar com banco de testes e horário simulado.
 */
function criarApp({ db = pool, relogio = relogioSistema } = {}) {
    const usuarios = new UsuarioRepository(db);
    const rotas = new RotaRepository(db);
    const participacoes = new ParticipacaoRepository(db);
    const confirmacoes = new ConfirmacaoRepository(db);

    const usuarioService = new UsuarioService({ usuarios });
    const rotaService = new RotaService({ rotas, usuarios, participacoes, confirmacoes, relogio });
    const participacaoService = new ParticipacaoService({ participacoes, rotas, confirmacoes, relogio });
    const confirmacaoService = new ConfirmacaoService({ confirmacoes, rotas, participacoes, relogio });

    const autenticar = criarAuthMiddleware(usuarios);

    const app = express();
    if (config.producao) app.set("trust proxy", 1);

    app.use(cors({
        origin: (origem, cb) => cb(null, !origem || config.corsOrigens.includes(origem)),
        credentials: true
    }));
    app.use(express.json({ limit: "100kb" }));
    app.use(session({
        secret: config.sessionSecret,
        resave: false,
        saveUninitialized: false,
        cookie: { httpOnly: true, sameSite: "lax", secure: config.producao, maxAge: 1000 * 60 * 60 * 24 }
    }));

    app.use("/usuarios", criarUsuarioRoutes(criarUsuarioController(usuarioService), autenticar));
    app.use("/rotas", criarRotaRoutes(criarRotaController(rotaService), autenticar));
    app.use("/participacao", criarParticipacaoRoutes(criarParticipacaoController(participacaoService), autenticar));
    app.use("/confirmacoes", criarConfirmacaoRoutes(criarConfirmacaoController(confirmacaoService, relogio), autenticar));

    const frontendPath = path.join(__dirname, "../frontend");
    app.get("/", (req, res) => res.sendFile(path.join(frontendPath, "login.html")));
    app.use(express.static(frontendPath));

    app.use((req, res) => res.status(404).json({ mensagem: "Recurso não encontrado." }));
    app.use(errorHandler);

    return app;
}

module.exports = criarApp;
