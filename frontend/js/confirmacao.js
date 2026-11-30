// Tela central do sistema: confirmar / cancelar ida e volta por data e acompanhar quem vai.
let usuarioLogado = null;
let rotas = [];
let rotaAtual = null;
let painel = null;

document.addEventListener("DOMContentLoaded", async () => {
    setupAppShell("confirmacao");
    usuarioLogado = await requireAuth();
    if (!usuarioLogado) return;

    const inputData = document.getElementById("dataViagem");
    inputData.value = getQueryParam("data") || hojeISO();
    if (usuarioLogado.tipo_perfil === "ALUNO") {
        inputData.min = hojeISO();
        inputData.max = somarDiasISO(hojeISO(), 14);
    }

    bindEventos();
    await carregarRotas();
});

function bindEventos() {
    document.getElementById("rotaSelect").addEventListener("change", carregarPainel);
    document.getElementById("dataViagem").addEventListener("change", carregarPainel);
    document.getElementById("btnHoje").addEventListener("click", () => definirData(hojeISO()));
    document.getElementById("btnAmanha").addEventListener("click", () => definirData(somarDiasISO(hojeISO(), 1)));
    document.getElementById("viagens").addEventListener("click", tratarCliqueAcao);
    document.getElementById("atalhoIdaVolta").addEventListener("click", tratarCliqueAcao);
}

function definirData(dataISO) {
    document.getElementById("dataViagem").value = dataISO;
    carregarPainel();
}

async function carregarRotas() {
    const loading = document.getElementById("loading");
    const mensagem = document.getElementById("mensagem");
    const select = document.getElementById("rotaSelect");

    try {
        setLoading(loading, true);
        const data = await apiFetch("/rotas");
        rotas = Array.isArray(data) ? data : [];

        if (rotas.length === 0) {
            select.innerHTML = '<option value="">Nenhuma rota disponível</option>';
            mostrarVazio(
                "Você ainda não tem rotas",
                usuarioLogado.tipo_perfil === "ALUNO"
                    ? 'Entre em uma rota informando o código na tela de <a href="rotas.html">Rotas</a>.'
                    : 'Cadastre uma rota na tela de <a href="rotas.html">Rotas</a>.'
            );
            return;
        }

        select.innerHTML = rotas.map((r) => `<option value="${r.id}">${escapeHTML(r.nome)} (${escapeHTML(r.codigo)})</option>`).join("");
        const inicial = rotas.find((r) => String(r.id) === String(getQueryParam("rota"))) || rotas[0];
        select.value = inicial.id;
        await carregarPainel();
    } catch (error) {
        showMessage(mensagem, error.message || "Erro ao carregar rotas.", "error");
    } finally {
        setLoading(loading, false);
    }
}

function mostrarVazio(titulo, htmlTexto) {
    document.getElementById("conteudo").classList.add("hidden");
    const vazio = document.getElementById("emptyState");
    vazio.classList.remove("hidden");
    vazio.innerHTML = `<div class="empty-state-icon">🚌</div><h3>${escapeHTML(titulo)}</h3><p>${htmlTexto}</p>`;
}

async function carregarPainel() {
    const loading = document.getElementById("loading");
    const mensagem = document.getElementById("mensagem");
    const rotaId = document.getElementById("rotaSelect").value;
    const data = document.getElementById("dataViagem").value;
    if (!rotaId || !data) return;

    try {
        setLoading(loading, true);
        painel = await apiFetch(`/confirmacoes/rota/${rotaId}?data=${encodeURIComponent(data)}`);
        rotaAtual = painel.rota;
        document.getElementById("emptyState").classList.add("hidden");
        document.getElementById("conteudo").classList.remove("hidden");
        renderPainel();
    } catch (error) {
        showMessage(mensagem, error.message || "Erro ao carregar a viagem.", "error");
    } finally {
        setLoading(loading, false);
    }
}

function podeAgir(viagem) {
    // O aluno só confirma/cancela antes da partida.
    return usuarioLogado.tipo_perfil === "ALUNO" && !viagem.ja_partiu;
}

function renderPainel() {
    document.getElementById("rotaCodigo").textContent = rotaAtual.codigo;
    document.getElementById("rotaNome").textContent = rotaAtual.nome;
    document.getElementById("rotaTrajeto").textContent =
        `${rotaAtual.cidade_origem} → ${rotaAtual.cidade_destino} · capacidade ${rotaAtual.capacidade} lugares · ${formatarData(painel.data)}`;

    const { IDA, VOLTA } = painel.viagens;
    const atalho = document.getElementById("atalhoIdaVolta");
    const livre = (v) => podeAgir(v) && (!v.minha_confirmacao || v.minha_confirmacao.status === "CANCELADA");
    atalho.innerHTML = livre(IDA) && livre(VOLTA)
        ? `<button class="btn btn-success" type="button" data-acao="confirmar" data-sentido="IDA_VOLTA">Confirmar ida e volta</button>`
        : "";

    document.getElementById("viagens").innerHTML = [IDA, VOLTA].map(renderViagem).join("");
}

function renderViagem(v) {
    const info = SENTIDO_INFO[v.sentido];
    const aviso = v.lotacao.em_pe > 0
        ? `<div class="trip-notice">⚠️ Acima da capacidade: ${v.lotacao.em_pe} passageiro(s) irão em pé. Ainda é possível confirmar.</div>`
        : "";

    return `
        <article class="card">
            <div class="trip-head">
                <h2>${info.icone} ${info.rotulo} · ${escapeHTML(v.horario)}</h2>
                ${lotacaoBadge(v.lotacao)}
            </div>
            <div class="trip-summary">${lotacaoTexto(v.lotacao)}</div>
            ${barraLotacao(v.lotacao)}
            ${aviso}
            ${renderMinhaConfirmacao(v)}
            <h3 style="margin: 18px 0 4px;">Passageiros (${v.passageiros.length})</h3>
            <div>${v.passageiros.length === 0
                ? '<p class="card-muted">Ninguém confirmou esta viagem ainda.</p>'
                : v.passageiros.map((p) => renderPassageiro(p, v)).join("")}</div>
        </article>`;
}

function renderMinhaConfirmacao(v) {
    if (usuarioLogado.tipo_perfil !== "ALUNO") return "";
    const minha = v.minha_confirmacao;
    const status = minha?.status;
    let acao = "";

    if (v.ja_partiu) {
        acao = '<span class="card-muted">Esta viagem já partiu.</span>';
    } else if (!status || status === "CANCELADA") {
        acao = `<button class="btn btn-success btn-sm" type="button" data-acao="confirmar" data-sentido="${v.sentido}">Confirmar ${SENTIDO_INFO[v.sentido].rotulo.toLowerCase()}</button>`;
    } else if (status === "CONFIRMADA") {
        acao = `<button class="btn btn-danger btn-sm" type="button" data-acao="cancelar" data-sentido="${v.sentido}">Cancelar</button>`;
    }

    return `<div class="trip-mine"><div><strong>Sua situação:</strong> ${statusBadge(status)}</div>${acao}</div>`;
}

function renderPassageiro(p, v) {
    const eu = p.usuario_id === usuarioLogado.id;
    const registrar = painel.pode_registrar_embarque && painel.data <= hojeISO();
    let botoes = "";
    if (registrar) {
        if (p.status === "CONFIRMADA" || p.status === "AUSENTE") botoes += `<button class="btn btn-success btn-sm" type="button" data-acao="situacao" data-id="${p.confirmacao_id}" data-status="EMBARCADA">Embarcou</button>`;
        if (p.status === "CONFIRMADA") botoes += `<button class="btn btn-secondary btn-sm" type="button" data-acao="situacao" data-id="${p.confirmacao_id}" data-status="AUSENTE">Ausente</button>`;
        if (p.status === "EMBARCADA" || p.status === "AUSENTE") botoes += `<button class="btn btn-secondary btn-sm" type="button" data-acao="situacao" data-id="${p.confirmacao_id}" data-status="CONFIRMADA">Desfazer</button>`;
    }

    return `
        <div class="passenger-row">
            <div>
                <strong>${escapeHTML(p.nome)}${eu ? " (você)" : ""}</strong>
                ${p.telefone ? `<small>📱 ${escapeHTML(p.telefone)}</small>` : ""}
            </div>
            <div class="passenger-badges">
                ${statusBadge(p.status)}
                ${botoes}
            </div>
        </div>`;
}

async function tratarCliqueAcao(event) {
    const botao = event.target.closest("[data-acao]");
    if (!botao) return;
    const mensagem = document.getElementById("mensagem");
    clearMessage(mensagem);

    const corpoBase = { rota_id: rotaAtual.id, data: painel.data };

    try {
        setButtonLoading(botao, true, "Aguarde...");
        if (botao.dataset.acao === "confirmar") {
            const r = await apiFetch("/confirmacoes", { method: "POST", body: JSON.stringify({ ...corpoBase, sentido: botao.dataset.sentido }) });
            showMessage(mensagem, [r.mensagem, ...(r.avisos || [])].join(" "), r.avisos?.length ? "warning" : "success");
        } else if (botao.dataset.acao === "cancelar") {
            if (!window.confirm("Cancelar sua confirmação desta viagem?")) { setButtonLoading(botao, false); return; }
            const r = await apiFetch("/confirmacoes/cancelar", { method: "POST", body: JSON.stringify({ ...corpoBase, sentido: botao.dataset.sentido }) });
            showMessage(mensagem, r.mensagem, "success");
        } else if (botao.dataset.acao === "situacao") {
            await apiFetch(`/confirmacoes/${botao.dataset.id}/situacao`, { method: "PATCH", body: JSON.stringify({ status: botao.dataset.status }) });
        }
        await carregarPainel();
    } catch (error) {
        showMessage(mensagem, error.message || "Não foi possível concluir a operação.", "error");
        setButtonLoading(botao, false);
    }
}
