let usuarioLogado = null;
let rotas = [];
let filtroAtual = "";
let rotaEmEdicao = null;

document.addEventListener("DOMContentLoaded", async () => {
    setupAppShell("rotas");
    usuarioLogado = await requireAuth();
    if (!usuarioLogado) return;

    configurarPaineis();
    bindEventosRotas();
    await carregarRotas();
});

function ehGestor() {
    return usuarioLogado.tipo_perfil === "ADMIN" || usuarioLogado.tipo_perfil === "MOTORISTA";
}

function configurarPaineis() {
    document.getElementById("codigoPanel").classList.toggle("hidden", usuarioLogado.tipo_perfil !== "ALUNO");
    document.getElementById("adminPanel").classList.toggle("hidden", !ehGestor());
    // Só o administrador escolhe o motorista; o motorista que cadastra a rota já é o responsável por ela.
    document.getElementById("motoristaField").classList.toggle("hidden", usuarioLogado.tipo_perfil !== "ADMIN");
    document.getElementById("totalRotasRotulo").textContent = usuarioLogado.tipo_perfil === "ADMIN" ? "Total de rotas" : "Minhas rotas";
}

function bindEventosRotas() {
    document.getElementById("buscaRotas").addEventListener("input", (event) => {
        filtroAtual = event.target.value.trim().toLowerCase();
        renderRotas();
    });

    document.getElementById("codigoForm").addEventListener("submit", async (event) => {
        event.preventDefault();
        await entrarPorCodigo(document.getElementById("codigoRota").value.trim());
    });

    document.getElementById("rotaForm").addEventListener("submit", salvarRota);
    document.getElementById("rotaCancelarEdicao").addEventListener("click", sairDoModoEdicao);

    document.getElementById("rotasGrid").addEventListener("click", async (event) => {
        const botao = event.target.closest("[data-acao]");
        if (!botao) return;
        const rota = rotas.find((r) => String(r.id) === botao.dataset.id);
        if (!rota) return;
        if (botao.dataset.acao === "editar") iniciarEdicao(rota);
        if (botao.dataset.acao === "excluir") await excluirRota(rota, botao);
        if (botao.dataset.acao === "sair") await sairDaRota(rota, botao);
    });
}

async function carregarRotas() {
    const loading = document.getElementById("rotasLoading");
    const feedback = document.getElementById("rotasFeedback");

    try {
        setLoading(loading, true);
        clearMessage(feedback);
        const data = await apiFetch("/rotas");
        rotas = Array.isArray(data) ? data : [];
        document.getElementById("totalRotas").textContent = rotas.length;
        renderRotas();
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao carregar rotas.", "error");
    } finally {
        setLoading(loading, false);
    }
}

function renderRotas() {
    const grid = document.getElementById("rotasGrid");
    const filtradas = rotas.filter((rota) => {
        const alvo = [rota.nome, rota.codigo, rota.cidade_origem, rota.cidade_destino, rota.nome_veiculo, rota.placa_veiculo]
            .join(" ").toLowerCase();
        return alvo.includes(filtroAtual);
    });

    if (filtradas.length === 0) {
        const aluno = usuarioLogado.tipo_perfil === "ALUNO";
        grid.innerHTML = `
            <div class="empty-state" style="grid-column: 1 / -1;">
                <div class="empty-state-icon">🔎</div>
                <h3>${rotas.length === 0 ? "Nenhuma rota por aqui ainda" : "Nenhuma rota encontrada"}</h3>
                <p>${rotas.length === 0 && aluno
                    ? "Digite acima o código de uma rota para começar a confirmar suas viagens."
                    : "Verifique o termo pesquisado ou cadastre uma nova rota."}</p>
            </div>`;
        return;
    }

    grid.innerHTML = filtradas.map(renderRotaCard).join("");
}

function resumoHoje(sentido, lotacao) {
    const info = SENTIDO_INFO[sentido];
    return `<div class="today-trip"><strong>${info.icone} ${info.rotulo} hoje</strong>${lotacaoTexto(lotacao)}<div style="margin-top:6px">${lotacaoBadge(lotacao)}</div></div>`;
}

function renderRotaCard(rota) {
    const gerencia = usuarioLogado.tipo_perfil === "ADMIN"
        || (usuarioLogado.tipo_perfil === "MOTORISTA" && (rota.motorista_id === usuarioLogado.id || rota.criador_id === usuarioLogado.id));
    const veiculo = [rota.nome_veiculo, rota.cor_veiculo, rota.placa_veiculo].filter(Boolean).join(" · ");

    return `
        <article class="route-card">
            <div class="card-topline">
                <div>
                    <span class="route-code">${escapeHTML(rota.codigo)}</span>
                    <h3>${escapeHTML(rota.nome)}</h3>
                </div>
            </div>
            <div class="route-line">${escapeHTML(rota.cidade_origem)} → ${escapeHTML(rota.cidade_destino)} · 🌅 ${escapeHTML(rota.horario_ida)} · 🌇 ${escapeHTML(rota.horario_volta)}</div>
            ${rota.descricao ? `<p>${escapeHTML(rota.descricao)}</p>` : ""}

            <div class="meta-list">
                <div class="meta-item"><span>🚐</span><div><strong>Veículo</strong><br>${escapeHTML(veiculo || "Não informado")}</div></div>
                <div class="meta-item"><span>🧑‍✈️</span><div><strong>Motorista</strong><br>${escapeHTML(rota.motorista_nome || "Não definido")}</div></div>
                ${rota.pontos_parada ? `<div class="meta-item"><span>📍</span><div><strong>Paradas</strong><br>${escapeHTML(rota.pontos_parada)}</div></div>` : ""}
            </div>

            <div class="today-trips">
                ${resumoHoje("IDA", rota.lotacao_hoje.IDA)}
                ${resumoHoje("VOLTA", rota.lotacao_hoje.VOLTA)}
            </div>

            <div class="actions-row">
                <a class="button-link" href="confirmacao.html?rota=${rota.id}">Confirmar viagens</a>
                ${gerencia ? `<button class="btn btn-secondary" type="button" data-acao="editar" data-id="${rota.id}">Editar</button>
                              <button class="btn btn-danger" type="button" data-acao="excluir" data-id="${rota.id}">Excluir</button>` : ""}
                ${usuarioLogado.tipo_perfil === "ALUNO" ? `<button class="btn btn-secondary" type="button" data-acao="sair" data-id="${rota.id}">Sair da rota</button>` : ""}
            </div>
        </article>`;
}

async function entrarPorCodigo(codigo) {
    const feedback = document.getElementById("codigoFeedback");
    const botao = document.getElementById("codigoButton");

    if (!codigo) {
        showMessage(feedback, "Informe o código da rota.", "warning");
        return;
    }

    try {
        setButtonLoading(botao, true, "Entrando...");
        const resultado = await apiFetch("/participacao/entrar", { method: "POST", body: JSON.stringify({ codigo }) });
        showMessage(feedback, resultado.mensagem, "success");
        document.getElementById("codigoRota").value = "";
        await carregarRotas();
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao entrar na rota.", "error");
    } finally {
        setButtonLoading(botao, false);
    }
}

async function sairDaRota(rota, botao) {
    if (!window.confirm(`Sair da rota "${rota.nome}"? Suas confirmações futuras serão canceladas.`)) return;
    const feedback = document.getElementById("rotasFeedback");
    try {
        setButtonLoading(botao, true, "Saindo...");
        const resultado = await apiFetch(`/participacao/rota/${rota.id}`, { method: "DELETE" });
        showMessage(feedback, resultado.mensagem, "success");
        await carregarRotas();
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao sair da rota.", "error");
        setButtonLoading(botao, false);
    }
}

async function excluirRota(rota, botao) {
    if (!window.confirm(`Excluir a rota "${rota.nome}"? Os vínculos e confirmações dela também serão removidos.`)) return;
    const feedback = document.getElementById("rotasFeedback");
    try {
        setButtonLoading(botao, true, "Excluindo...");
        const resultado = await apiFetch(`/rotas/${rota.id}`, { method: "DELETE" });
        showMessage(feedback, resultado.mensagem, "success");
        await carregarRotas();
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao excluir rota.", "error");
        setButtonLoading(botao, false);
    }
}

// ---------- cadastro / edição de rota ----------

const CAMPOS_FORM = {
    nome: "nomeRota", codigo: "codigoNovaRota", cidade_origem: "cidadeOrigem", cidade_destino: "cidadeDestino",
    horario_ida: "horarioIda", horario_volta: "horarioVolta", capacidade: "capacidade",
    nome_veiculo: "nomeVeiculo", cor_veiculo: "corVeiculo", placa_veiculo: "placaVeiculo",
    pontos_parada: "pontosParada", descricao: "descricaoRota"
};

function iniciarEdicao(rota) {
    rotaEmEdicao = rota;
    for (const [campo, idCampo] of Object.entries(CAMPOS_FORM)) {
        document.getElementById(idCampo).value = rota[campo] ?? "";
    }
    document.getElementById("motoristaEmail").value = "";
    document.getElementById("admin-title").textContent = `Editar rota ${rota.codigo}`;
    document.getElementById("rotaButton").textContent = "Salvar alterações";
    document.getElementById("rotaCancelarEdicao").classList.remove("hidden");
    document.getElementById("adminPanel").scrollIntoView({ behavior: "smooth" });
}

function sairDoModoEdicao() {
    rotaEmEdicao = null;
    document.getElementById("rotaForm").reset();
    document.getElementById("admin-title").textContent = "Cadastrar nova rota";
    document.getElementById("rotaButton").textContent = "Cadastrar rota";
    document.getElementById("rotaCancelarEdicao").classList.add("hidden");
}

async function salvarRota(event) {
    event.preventDefault();

    const feedback = document.getElementById("adminFeedback");
    const botao = document.getElementById("rotaButton");
    const dados = {};
    for (const [campo, idCampo] of Object.entries(CAMPOS_FORM)) dados[campo] = document.getElementById(idCampo).value.trim();
    dados.capacidade = Number(dados.capacidade);

    const email = document.getElementById("motoristaEmail").value.trim();
    if (usuarioLogado.tipo_perfil === "ADMIN" && (email || !rotaEmEdicao)) dados.motorista_email = email;

    try {
        setButtonLoading(botao, true, "Salvando...");
        const resultado = rotaEmEdicao
            ? await apiFetch(`/rotas/${rotaEmEdicao.id}`, { method: "PUT", body: JSON.stringify(dados) })
            : await apiFetch("/rotas", { method: "POST", body: JSON.stringify(dados) });

        showMessage(feedback, resultado.mensagem, "success");
        sairDoModoEdicao();
        await carregarRotas();
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao salvar rota.", "error");
    } finally {
        setButtonLoading(botao, false);
        botao.textContent = rotaEmEdicao ? "Salvar alterações" : "Cadastrar rota";
    }
}
