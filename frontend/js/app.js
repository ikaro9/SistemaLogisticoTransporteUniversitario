const API_BASE = window.location.port === "3000" ? "" : "http://localhost:3000";

async function apiFetch(path, options = {}) {
    const response = await fetch(`${API_BASE}${path}`, {
        credentials: "include",
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        },
        ...options
    });

    let data = null;
    const contentType = response.headers.get("content-type") || "";

    if (contentType.includes("application/json")) {
        data = await response.json();
    }

    if (!response.ok) {
        const message = data?.mensagem || data?.erro || "Não foi possível concluir a operação.";
        const error = new Error(message);
        error.status = response.status;
        error.data = data;
        throw error;
    }

    return data;
}

function escapeHTML(value) {
    return String(value ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}

function firstLetter(name) {
    return (name || "U").trim().charAt(0).toUpperCase() || "U";
}

function setLoading(element, active) {
    if (!element) return;
    element.classList.toggle("show", active);
}

function showMessage(element, message, type = "info") {
    if (!element) return;
    element.textContent = message;
    element.className = `message ${type}`;
}

function clearMessage(element) {
    if (!element) return;
    element.textContent = "";
    element.className = "message";
}

function setButtonLoading(button, active, textWhenLoading = "Processando...") {
    if (!button) return;
    if (active) {
        button.dataset.originalText = button.textContent;
        button.textContent = textWhenLoading;
        button.disabled = true;
        return;
    }
    button.textContent = button.dataset.originalText || button.textContent;
    button.disabled = false;
}

async function getSession() {
    try {
        const data = await apiFetch("/usuarios/sessao");
        return data.usuario;
    } catch (error) {
        return null;
    }
}

async function requireAuth() {
    const usuario = await getSession();
    if (!usuario) {
        window.location.href = "login.html";
        return null;
    }
    renderUserSummary(usuario);
    return usuario;
}

function renderUserSummary(usuario) {
    const userName = document.querySelector("[data-user-name]");
    const userRole = document.querySelector("[data-user-role]");
    if (userName) userName.textContent = usuario?.nome || "Usuário";
    if (userRole) userRole.textContent = usuario?.tipo_perfil || "Perfil";
}

function markActiveNav(page) {
    document.querySelectorAll(".nav-link").forEach((link) => {
        link.classList.toggle("active", link.dataset.page === page);
    });
}

async function logout() {
    try {
        await apiFetch("/usuarios/logout", { method: "POST" });
    } finally {
        window.location.href = "login.html";
    }
}

function bindLogout() {
    const button = document.getElementById("logoutButton");
    if (button) button.addEventListener("click", logout);
}

function setupAppShell(page) {
    markActiveNav(page);
    bindLogout();
}

function getQueryParam(name) {
    return new URLSearchParams(window.location.search).get(name);
}


// ---------- Confirmações, datas e lotação ----------

const FUSO = "America/Fortaleza";

const STATUS_INFO = {
    CONFIRMADA: { texto: "Confirmada", classe: "status-confirmado" },
    CANCELADA: { texto: "Cancelada", classe: "status-cancelado" },
    EMBARCADA: { texto: "Embarcou", classe: "status-embarcada" },
    AUSENTE: { texto: "Ausente", classe: "status-ausente" }
};

function statusBadge(status) {
    const info = STATUS_INFO[status] || { texto: "Sem confirmação", classe: "status-pendente" };
    return `<span class="status-badge ${info.classe}">${info.texto}</span>`;
}

const SENTIDO_INFO = {
    IDA: { rotulo: "Ida", icone: "🌅" },
    VOLTA: { rotulo: "Volta", icone: "🌇" }
};

/** Data de hoje (AAAA-MM-DD) no fuso da operação. */
function hojeISO() {
    return new Intl.DateTimeFormat("en-CA", { timeZone: FUSO, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function somarDiasISO(dataISO, dias) {
    const d = new Date(`${dataISO}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + dias);
    return d.toISOString().slice(0, 10);
}

function formatarData(dataISO) {
    const d = new Date(`${dataISO}T12:00:00Z`);
    const dia = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", day: "2-digit", month: "2-digit" }).format(d);
    const semana = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC", weekday: "short" }).format(d).replace(".", "");
    return `${dia} (${semana})`;
}

/** Ex.: "3/4 lugares" ou "6/4 lugares · 2 em pé". */
function lotacaoTexto(l) {
    const base = `${l.confirmados}/${l.capacidade} lugares`;
    return l.em_pe > 0 ? `${base} · ${l.em_pe} em pé` : base;
}

/** A lotação é só informativa: EXCEDIDO é um aviso (amarelo), não um bloqueio. */
function lotacaoBadge(l) {
    if (l.situacao === "EXCEDIDO") return `<span class="badge badge-warning">${l.em_pe} em pé</span>`;
    if (l.situacao === "LOTADO") return `<span class="badge badge-warning">Lotado</span>`;
    return `<span class="badge badge-success">${l.vagas_livres} vaga${l.vagas_livres === 1 ? "" : "s"}</span>`;
}

function barraLotacao(l) {
    const largura = Math.min(100, l.percentual);
    return `<div class="progress-bar"><div class="progress-fill ${l.em_pe > 0 ? "over" : ""}" style="width: ${largura}%"></div></div>`;
}
