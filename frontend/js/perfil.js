document.addEventListener("DOMContentLoaded", async () => {
    setupAppShell("perfil");
    const usuario = await requireAuth();
    if (!usuario) return;

    await carregarPerfil(usuario);
    configurarEdicao();
    await carregarProximasViagens(usuario);
});

let usuarioAtual = null;

function preencherPerfil(usuario) {
    document.getElementById("avatarPerfil").textContent = firstLetter(usuario.nome);
    document.getElementById("nome").textContent = usuario.nome || "Não informado";
    document.getElementById("email").textContent = usuario.email || "Não informado";
    document.getElementById("telefone").textContent = usuario.telefone || "Não informado";
    document.getElementById("cidade").textContent = usuario.cidade || "Não informada";
    document.getElementById("tipo").textContent = usuario.tipo_perfil || "Não informado";
    document.getElementById("instituicao").textContent = usuario.tipo_perfil === "MOTORISTA" ? "Não se aplica" : (usuario.instituicao || "Não informada");
    renderUserSummary(usuario);
}

async function carregarPerfil(usuarioSessao) {
    const loading = document.getElementById("perfilLoading");
    const feedback = document.getElementById("perfilFeedback");

    try {
        setLoading(loading, true);
        clearMessage(feedback);

        const usuario = usuarioSessao || await getSession();
        if (!usuario) {
            window.location.href = "login.html";
            return;
        }

        usuarioAtual = usuario;
        preencherPerfil(usuario);
    } catch (error) {
        showMessage(feedback, error.message || "Erro ao carregar perfil.", "error");
    } finally {
        setLoading(loading, false);
    }
}

async function carregarProximasViagens(usuario) {
    const container = document.getElementById("proximasViagens");

    if (usuario.tipo_perfil !== "ALUNO") {
        document.getElementById("viagensSubtitulo").textContent = "Painel de quem gerencia rotas.";
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">🧑‍✈️</div>
                <h3>Acompanhe suas rotas</h3>
                <p>Veja quem vai em cada viagem e registre embarques na tela de confirmação.</p>
                <a class="button-link" href="confirmacao.html">Abrir painel</a>
            </div>`;
        return;
    }

    try {
        const viagens = await apiFetch("/confirmacoes/minhas");

        if (viagens.length === 0) {
            container.innerHTML = `
                <div class="empty-state">
                    <div class="empty-state-icon">🗓️</div>
                    <h3>Nenhuma viagem confirmada</h3>
                    <p>Escolha uma rota e confirme sua ida e volta para os próximos dias.</p>
                    <a class="button-link" href="confirmacao.html">Confirmar viagem</a>
                </div>`;
            return;
        }

        container.innerHTML = viagens.map((v) => `
            <div class="upcoming-item">
                <div>
                    <strong>${SENTIDO_INFO[v.sentido].icone} ${SENTIDO_INFO[v.sentido].rotulo} · ${formatarData(v.data_viagem)} · ${escapeHTML(v.horario)}</strong>
                    <small class="card-muted" style="display:block">${escapeHTML(v.rota_nome)}</small>
                </div>
                <div class="passenger-badges">
                    ${statusBadge(v.status)}
                    ${v.pode_cancelar ? `<button class="btn btn-danger btn-sm" type="button" data-cancelar data-rota="${v.rota_id}" data-data="${v.data_viagem}" data-sentido="${v.sentido}">Cancelar</button>` : ""}
                </div>
            </div>`).join("");

        container.onclick = async (event) => {
            const botao = event.target.closest("[data-cancelar]");
            if (!botao || !window.confirm("Cancelar esta viagem?")) return;
            try {
                setButtonLoading(botao, true, "Cancelando...");
                await apiFetch("/confirmacoes/cancelar", {
                    method: "POST",
                    body: JSON.stringify({ rota_id: Number(botao.dataset.rota), data: botao.dataset.data, sentido: botao.dataset.sentido })
                });
                await carregarProximasViagens(usuario);
            } catch (error) {
                showMessage(document.getElementById("perfilFeedback"), error.message, "error");
                setButtonLoading(botao, false);
            }
        };
    } catch (error) {
        container.innerHTML = `
            <div class="empty-state">
                <div class="empty-state-icon">⚠️</div>
                <h3>Erro ao carregar suas viagens</h3>
                <p>${escapeHTML(error.message)}</p>
            </div>`;
    }
}

// ---------- edição do próprio perfil ----------

function configurarEdicao() {
    document.getElementById("btnEditarPerfil").addEventListener("click", abrirEdicao);
    document.getElementById("editarForm").addEventListener("submit", salvarPerfil);
    document.getElementById("senhaForm").addEventListener("submit", alterarSenha);
}

function abrirEdicao() {
    if (!usuarioAtual) return;
    const painel = document.getElementById("editarPanel");
    const abrir = painel.classList.contains("hidden");
    painel.classList.toggle("hidden", !abrir);
    document.getElementById("btnEditarPerfil").textContent = abrir ? "Fechar edição" : "Editar perfil";
    if (!abrir) return;

    document.getElementById("editNome").value = usuarioAtual.nome || "";
    document.getElementById("editTelefone").value = usuarioAtual.telefone || "";
    document.getElementById("editCidade").value = usuarioAtual.cidade || "";

    // Motorista não tem instituição (a API ignora o campo para esse perfil).
    const campoInstituicao = document.getElementById("editInstituicaoField");
    const semInstituicao = usuarioAtual.tipo_perfil === "MOTORISTA";
    campoInstituicao.classList.toggle("hidden", semInstituicao);

    const select = document.getElementById("editInstituicao");
    if (usuarioAtual.instituicao && ![...select.options].some((o) => o.value === usuarioAtual.instituicao)) {
        select.add(new Option(usuarioAtual.instituicao, usuarioAtual.instituicao));
    }
    if (usuarioAtual.instituicao) select.value = usuarioAtual.instituicao;

    clearMessage(document.getElementById("editarFeedback"));
    clearMessage(document.getElementById("senhaFeedback"));
    painel.scrollIntoView({ behavior: "smooth" });
}

async function salvarPerfil(event) {
    event.preventDefault();
    const feedback = document.getElementById("editarFeedback");
    const botao = document.getElementById("editarButton");

    const dados = {
        nome: document.getElementById("editNome").value.trim(),
        telefone: document.getElementById("editTelefone").value.trim(),
        cidade: document.getElementById("editCidade").value.trim()
    };
    if (usuarioAtual.tipo_perfil !== "MOTORISTA") dados.instituicao = document.getElementById("editInstituicao").value;

    if (!dados.nome || !dados.telefone || !dados.cidade) {
        showMessage(feedback, "Preencha nome, telefone e cidade.", "warning");
        return;
    }

    try {
        setButtonLoading(botao, true, "Salvando...");
        const atualizado = await apiFetch(`/usuarios/${usuarioAtual.id}`, { method: "PUT", body: JSON.stringify(dados) });
        usuarioAtual = atualizado;
        preencherPerfil(atualizado);
        showMessage(feedback, "Dados atualizados com sucesso.", "success");
    } catch (error) {
        showMessage(feedback, error.message || "Não foi possível salvar os dados.", "error");
    } finally {
        setButtonLoading(botao, false);
    }
}

async function alterarSenha(event) {
    event.preventDefault();
    const feedback = document.getElementById("senhaFeedback");
    const botao = document.getElementById("senhaButton");

    const senhaAtual = document.getElementById("senhaAtual").value;
    const senhaNova = document.getElementById("senhaNova").value;
    const confirmar = document.getElementById("senhaConfirmar").value;

    if (senhaNova.length < 6) {
        showMessage(feedback, "A nova senha deve ter pelo menos 6 caracteres.", "warning");
        return;
    }
    if (senhaNova !== confirmar) {
        showMessage(feedback, "A confirmação não confere com a nova senha.", "warning");
        return;
    }

    try {
        setButtonLoading(botao, true, "Alterando...");
        await apiFetch(`/usuarios/${usuarioAtual.id}`, {
            method: "PUT",
            body: JSON.stringify({ senha_atual: senhaAtual, senha: senhaNova })
        });
        document.getElementById("senhaForm").reset();
        showMessage(feedback, "Senha alterada com sucesso.", "success");
    } catch (error) {
        showMessage(feedback, error.message || "Não foi possível alterar a senha.", "error");
    } finally {
        setButtonLoading(botao, false);
    }
}
