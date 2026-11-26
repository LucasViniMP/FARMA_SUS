/* Área administrativa — FarmaSUS
 * Toda a comunicação com dados passa pelo objeto `api` (seção 2).
 * O painel exige uma sessão administrativa e consulta exclusivamente as rotas /api/admin/*. */
(function () {
  "use strict";

  /* ============ 1. CONFIGURAÇÃO ============ */
  const API_BASE = "/api/admin";
  const token = () => localStorage.getItem("firebase_token") || "";
  const INTERVALO_ATUALIZACAO_MS = 5000;

  // A tela é exclusiva para administradores autenticados.
  // A autorização definitiva permanece no backend, via require_roles("admin").
  try {
    const sessao = JSON.parse(
      sessionStorage.getItem("farmaSUSUsuario") || "null",
    );
    if (!sessao || sessao.role !== "admin" || !token()) {
      location.replace("index.html?acesso=admin");
      return;
    }
    if (sessao && sessao.name) {
      const partes = String(sessao.name).trim().split(/\s+/);
      const iniciais = (
        (partes[0]?.[0] || "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")
      ).toUpperCase() || "AD";
      const avatarEl = document.querySelector(".avatar-farmaceutico");
      const nomeEl = document.querySelector(".dados-farmaceutico strong");
      const emailEl = document.querySelector(".dados-farmaceutico small");
      if (avatarEl) avatarEl.textContent = iniciais;
      if (nomeEl) nomeEl.textContent = sessao.name;
      if (emailEl && sessao.email) emailEl.textContent = sessao.email;
    }
  } catch (_) {
    location.replace("index.html?acesso=admin");
    return;
  }

  function limparSessao() {
    localStorage.removeItem("firebase_token");
    localStorage.removeItem("firebase_refresh_token");
    sessionStorage.removeItem("farmaSUSUsuario");
  }

  /* ============ 2. CAMADA DE DADOS ============
   * NÍVEIS DE ACESSO (do menor para o maior privilégio):
   *   patient    -> padrão; todo cadastro novo (cadastro.html) nasce assim
   *   pharmacist -> criado pelo administrador com conta real no Firebase
   *   admin      -> criado fora da tela (python create_user.py ... admin)
   * Quem define o papel é sempre o servidor; o navegador nunca envia "role".
   *
   * Rotas esperadas do backend (todas exigem papel "admin"):
   *   GET   /api/admin/summary           -> resumo
   *   GET   /api/admin/units             -> { units: [{ id, name }] }
   *   GET   /api/admin/pharmacists       -> { pharmacists: [{ id, name, cpf, email,
   *                                          crf, unitId, unitName, active }] }
   *   POST  /api/admin/pharmacists       -> body: { userId, crf, unitId }
   *          Servidor: confirma que userId existe e hoje é "patient"; grava em
   *          users/<userId> role="pharmacist", active=true, crf, unitId, unitName
   *          (e quem concedeu + data). Resposta: { pharmacist }.
   *          Erros: 404 usuário não existe · 409 já é farmacêutico/admin · 422 dados.
   *   PATCH /api/admin/pharmacists/<id>  -> body: { crf?, unitId?, active? }
   *          Aceitar só esses 3 campos e só se o alvo já for farmacêutico.
   *          Nome, CPF e e-mail pertencem ao perfil do próprio usuário.
   *   GET   /api/admin/users             -> { users: [{ id, name, cpf, email,
   *                                          unitName, examStatus, medStatus,
   *                                          medicine }] }  (apenas role "patient")
   *   GET   /api/admin/stock             -> { stock: [{ id, medicine, unitName,
   *                                          quantity, minimum }] }
   *   PATCH /api/admin/stock/<id>        -> body: { quantity, minimum }
   * Erros: { "error": "mensagem em português" }. Use 401 só para sessão
   * inválida e 403 só para "não é admin" (a tela redireciona nesses casos);
   * regras de negócio devem usar 404/409/422. */

  async function renovarToken() {
    const refreshToken = localStorage.getItem("firebase_refresh_token");
    if (!refreshToken) return false;
    try {
      const r = await fetch("/api/auth/refresh", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken }),
      });
      if (!r.ok) return false;
      const d = await r.json();
      localStorage.setItem("firebase_token", d.token);
      if (d.refreshToken)
        localStorage.setItem("firebase_refresh_token", d.refreshToken);
      return true;
    } catch (_) {
      return false;
    }
  }

  async function http(metodo, caminho, corpo, jaRenovou) {
    const r = await fetch(API_BASE + caminho, {
      method: metodo,
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token(),
      },
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
    if (r.status === 401) {
      // O token do Firebase dura ~1 h: tenta renovar uma vez antes de desistir.
      if (!jaRenovou && (await renovarToken()))
        return http(metodo, caminho, corpo, true);
      limparSessao();
      location.replace("index.html?acesso=admin");
      throw new Error("Sua sessão administrativa expirou.");
    }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) {
      const erro = new Error(
        d.error || "Erro " + r.status + " ao falar com o servidor.",
      );
      erro.status = r.status;
      throw erro;
    }
    return d;
  }

  const api = {
    resumo: async () => http("GET", "/summary"),
    listarFarmaceuticos: async () => (await http("GET", "/pharmacists")).pharmacists,
    listarUnidades: async () => (await http("GET", "/units")).units,
    listarUsuarios: async () => (await http("GET", "/users")).users,
    listarEstoque: async () => (await http("GET", "/stock")).stock,
    criarContaFarmaceutico: async (dados) =>
      http("POST", "/pharmacists/accounts", dados),
    // Sem id: concede acesso de farmacêutico a um paciente ({ userId, crf, unitId }).
    // Com id: ajusta crf/unidade de quem já é farmacêutico ({ crf, unitId }).
    salvarFarmaceutico: async (dados, id) => {
      return http(
        id ? "PATCH" : "POST",
        "/pharmacists" + (id ? "/" + id : ""),
        dados,
      );
    },
    alternarFarmaceutico: async (id, ativo) => {
      return http("PATCH", "/pharmacists/" + id, { active: ativo });
    },
    ajustarEstoque: async (id, dados) => {
      return http("PATCH", "/stock/" + id, dados);
    },
  };

  /* ============ 3. UTILITÁRIOS ============ */
  const $ = (id) => document.getElementById(id);
  const esc = (t) =>
    String(t ?? "").replace(
      /[&<>"']/g,
      (c) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        })[c],
    );
  const norm = (t) =>
    String(t ?? "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const num = (n) => Number(n || 0).toLocaleString("pt-BR");
  const EXAME = {
    under_review: ["Em análise", "pendente"],
    approved: ["Aprovado", "aprovado"],
    denied: ["Reprovado", "reprovado"],
  };
  const MED = {
    out: ["Em falta", "indisponivel"],
    available: ["Disponível", "disponivel"],
    withdrawn: ["Retirado", "aprovado"],
  };
  const SITUACAO = {
    esgotado: ["Esgotado", "reprovado"],
    baixo: ["Estoque baixo", "pendente"],
    ok: ["Disponível", "disponivel"],
  };
  const situacao = (m) =>
    m.quantity === 0 ? "esgotado" : m.quantity < m.minimum ? "baixo" : "ok";
  const selo = ([rotulo, classe]) =>
    `<span class="status ${classe}">${rotulo}</span>`;

  function toast(msg, tipo) {
    const t = $("toast");
    t.textContent = msg;
    t.className = "toast-farmaceutico visivel " + (tipo || "");
    clearTimeout(toast.id);
    toast.id = setTimeout(() => (t.className = "toast-farmaceutico"), 3600);
  }
  const CRF_VALIDO = /^CRF[-/\s]?[A-Za-z]{2}[\s-]?\d{2,8}$/i;

  /* ============ 4. TELAS ============ */
  const estado = {
    resumo: {},
    farmaceuticos: [],
    usuarios: [],
    estoque: [],
    unidades: [],
  };
  const indicador = (valor, rotulo) =>
    `<article class="cartao-indicador"><div><span class="valor-indicador">${num(valor)}</span><span class="rotulo-indicador">${rotulo}</span></div></article>`;
  const vazio = (cols) =>
    `<tr><td colspan="${cols}"><div class="estado-vazio"><strong>Nada encontrado</strong><span>Ajuste a busca ou o filtro.</span></div></td></tr>`;

  function renderPainel() {
    const r = estado.resumo,
      semanas = r.weeks || [],
      max = Math.max(1, ...semanas);
    $("indicadores").innerHTML =
      indicador(r.patients, "Pacientes cadastrados") +
      indicador(r.reportsMonth, "Laudos este mês") +
      indicador(r.notifications, "Notificações enviadas") +
      indicador(r.activePharmacists, "Farmacêuticos ativos");
    $("grafico").innerHTML = semanas
      .map(
        (v, i) =>
          `<div title="${v} laudos"><i style="height:${(v / max) * 130}px"></i>S${i + 1}</div>`,
      )
      .join("");
    $("indicadores-usuarios").innerHTML =
      indicador(r.patients, "Total de usuários") +
      indicador((r.exams || {}).approved, "Com laudo aprovado") +
      indicador(r.awaitingMedicine, "Aguardando medicamento");
  }
  function renderFarmaceuticos() {
    const q = norm($("busca-farmaceuticos").value);
    const itens = estado.farmaceuticos.filter((f) =>
      norm(f.name + f.cpf + f.email + f.unitName + f.crf).includes(q),
    );
    $("lista-farmaceuticos").innerHTML =
      itens
        .map(
          (f) =>
            `<tr><td><div class="celula-principal"><strong>${esc(f.name)}</strong><span>${esc(f.crf || "Sem CRF")}</span></div></td><td>${esc(f.cpf)}</td><td>${esc(f.unitName)}</td><td><span class="status ${f.active ? "aprovado" : "desativado"}">${f.active ? "Ativo" : "Desativado"}</span></td><td><div class="acoes-linha"><button class="acao-tabela acao-secundaria" data-editar="${esc(f.id)}" type="button">Editar</button><button class="acao-tabela acao-secundaria${f.active ? " acao-desativar" : ""}" data-alternar="${esc(f.id)}" type="button">${f.active ? "Desativar" : "Reativar"}</button></div></td></tr>`,
        )
        .join("") || vazio(5);
  }
  function renderUsuarios() {
    const q = norm($("busca-usuarios").value);
    const itens = estado.usuarios.filter((u) =>
      norm(u.name + u.cpf + u.email + u.unitName).includes(q),
    );
    $("lista-usuarios").innerHTML =
      itens
        .map(
          (u) =>
            `<tr><td><div class="celula-principal"><strong>${esc(u.name)}</strong><span>${esc(u.cpf)}</span></div></td><td>${esc(u.unitName)}</td><td>${EXAME[u.examStatus] ? selo(EXAME[u.examStatus]) : "—"}</td><td>${MED[u.medStatus] ? selo(MED[u.medStatus]) : "—"}</td></tr>`,
        )
        .join("") || vazio(4);
  }
  function renderEstoque() {
    const q = norm($("busca-estoque").value),
      filtro = $("filtro-estoque").value;
    const itens = estado.estoque.filter(
      (m) =>
        norm(m.medicine + m.unitName).includes(q) &&
        (!filtro || situacao(m) === filtro),
    );
    $("lista-estoque").innerHTML =
      itens
        .map((m) => {
          const s = situacao(m),
            pct = Math.min(
              100,
              Math.round((m.quantity / Math.max(1, m.minimum * 2)) * 100),
            );
          return `<tr><td><div class="celula-principal"><strong>${esc(m.medicine)}</strong><span>Mínimo: ${num(m.minimum)} un.</span></div></td><td>${esc(m.unitName)}</td><td><span class="quantidade-estoque ${s === "baixo" ? "estoque-baixo" : s === "esgotado" ? "estoque-esgotado" : ""}"><strong>${num(m.quantity)}</strong><small>un.</small></span></td><td style="min-width:140px"><div class="trilho"><b class="${{ ok: "ok", baixo: "alerta", esgotado: "erro" }[s]}" style="width:${pct}%"></b></div></td><td>${selo(SITUACAO[s])}</td><td><button class="acao-tabela acao-secundaria" data-ajustar="${esc(m.id)}" type="button">Ajustar</button></td></tr>`;
        })
        .join("") || vazio(6);
  }
  function renderRelatorios() {
    const r = estado.resumo,
      e = r.exams || {},
      m = r.medicines || {};
    const bloco = (titulo, linhas) => {
      const total = Math.max(
        1,
        linhas.reduce((s, l) => s + (l[1] || 0), 0),
      );
      return `<div class="cartao-conteudo bloco-barras"><h2>${titulo}</h2>${linhas.map(([rot, v, cor]) => `<div class="linha-barra"><span><em style="font-style:normal">${rot}</em><strong>${num(v)}</strong></span><div class="trilho"><b class="${cor}" style="width:${((v || 0) / total) * 100}%"></b></div></div>`).join("")}</div>`;
    };
    $("barras-relatorio").innerHTML =
      bloco("Laudos por status", [
        ["Aprovados", e.approved, "ok"],
        ["Em análise", e.under_review, "alerta"],
        ["Reprovados", e.denied, "erro"],
      ]) +
      bloco("Medicamentos por status", [
        ["Retirados", m.withdrawn, "ok"],
        ["Disponíveis", m.available, "alerta"],
        ["Em falta", m.out, "erro"],
      ]);
    $("lista-relatorio").innerHTML =
      estado.usuarios
        .map(
          (u) =>
            `<tr><td><div class="celula-principal"><strong>${esc(u.medicine)}</strong></div></td><td>${esc(u.name)}</td><td>${MED[u.medStatus] ? selo(MED[u.medStatus]) : "—"}</td></tr>`,
        )
        .join("") || vazio(3);
  }
  const renderTudo = () => {
    renderPainel();
    renderFarmaceuticos();
    renderUsuarios();
    renderEstoque();
    renderRelatorios();
  };

  let atualizacaoEmAndamento = false;

  async function carregar() {
    if (atualizacaoEmAndamento) return;
    atualizacaoEmAndamento = true;
    try {
      const [resumo, farmaceuticos, usuarios, estoque, unidades] =
        await Promise.all([
          api.resumo(),
          api.listarFarmaceuticos(),
          api.listarUsuarios(),
          api.listarEstoque(),
          api.listarUnidades(),
        ]);
      Object.assign(estado, {
        resumo,
        farmaceuticos,
        usuarios,
        estoque,
        unidades,
      });
      renderTudo();
    } catch (erro) {
      // 403 = logado, mas sem papel de administrador.
      if (erro.status === 403) return location.replace("index.html?acesso=admin");
      toast(erro.message, "erro");
    } finally {
      atualizacaoEmAndamento = false;
    }
  }

  /* ============ 5. FORMULÁRIOS ============ */
  let editandoId = null,
    estoqueId = null;

  function abrirFarmaceutico(f) {
    editandoId = f ? f.id : null;
    const form = $("form-farmaceutico");
    form.reset();
    $("erro-farmaceutico").textContent = "";
    $("titulo-farmaceutico").textContent = f
      ? "Editar farmacêutico"
      : "Cadastrar farmacêutico";
    $("salvar-farmaceutico").textContent = f
      ? "Salvar alterações"
      : "Criar conta e acesso";
    // Edição altera apenas CRF e unidade. Cadastro cria Auth + Firestore.
    $("fm-name").readOnly = Boolean(f);
    $("fm-cpf").readOnly = Boolean(f);
    $("fm-email").readOnly = Boolean(f);
    $("bloco-senha-farmaceutico").hidden = Boolean(f);
    $("bloco-perfil-acesso").hidden = Boolean(f);
    $("fm-password").required = !f;
    if (f) {
      $("fm-name").value = f.name || "";
      $("fm-cpf").value = f.cpf || "";
      $("fm-email").value = f.email || "";
      form.elements.crf.value = f.crf || "";
      form.elements.unitName.value = f.unitName || "";
      $("fm-nivel").textContent = "Este profissional já possui acesso à tela do farmacêutico.";
    } else {
      $("fm-nivel").textContent = "A conta será criada no Firebase e terá acesso à tela do farmacêutico.";
      if (estado.unidades.length === 1)
        form.elements.unitName.value = estado.unidades[0].name;
    }
    $("modal-farmaceutico").showModal();
    (f ? form.elements.crf : form.elements.name).focus();
  }
  async function enviarFarmaceutico(evento) {
    evento.preventDefault();
    const form = evento.target;
    const dados = {
      crf: form.elements.crf.value.trim(),
      unitName: form.elements.unitName.value.trim(),
    };
    if (!editandoId) {
      dados.name = form.elements.name.value.trim();
      dados.cpf = form.elements.cpf.value.trim();
      dados.email = form.elements.email.value.trim();
      dados.password = form.elements.password.value;
      dados.accessRole = form.elements.accessRole.value;
    }
    const erro =
      !editandoId && !dados.name
        ? "Informe o nome completo."
        : !editandoId && !/^\S+@\S+\.\S+$/.test(dados.email)
          ? "Informe um e-mail válido."
          : !editandoId && dados.password.length < 8
            ? "A senha inicial deve ter pelo menos 8 caracteres."
            : !editandoId && dados.accessRole !== "pharmacist"
              ? "Selecione o perfil de farmacêutico."
        : !CRF_VALIDO.test(dados.crf)
          ? 'Informe o CRF no formato "CRF-PA 0000".'
          : !dados.unitName
            ? "Informe a unidade."
            : "";
    $("erro-farmaceutico").textContent = erro;
    if (erro) return;
    const botao = form.querySelector("[type=submit]");
    botao.disabled = true;
    try {
      const eraEdicao = Boolean(editandoId);
      await (eraEdicao
        ? api.salvarFarmaceutico(dados, editandoId)
        : api.criarContaFarmaceutico(dados));
      $("modal-farmaceutico").close();
      await carregar();
      toast(
        eraEdicao
          ? "Farmacêutico atualizado."
          : dados.name + " recebeu a conta de farmacêutico.",
      );
    } catch (e) {
      $("erro-farmaceutico").textContent = e.message;
    }
    botao.disabled = false;
  }
  let desativarId = null;
  function pedirConfirmacao(f) {
    desativarId = f.id;
    $("texto-confirmar").textContent =
      f.name +
      " perderá o acesso ao sistema. Você poderá reativar o cadastro depois.";
    $("modal-confirmar").showModal();
  }
  async function alternar(f) {
    try {
      await api.alternarFarmaceutico(f.id, !f.active);
      toast(f.name + (f.active ? " desativado." : " reativado."));
      await carregar();
    } catch (erro) {
      toast(erro.message, "erro");
    }
  }
  function abrirEstoque(m) {
    estoqueId = m.id;
    $("erro-estoque").textContent = "";
    $("est-nome").value = m.medicine + " — " + m.unitName;
    $("est-qtd").value = m.quantity;
    $("est-min").value = m.minimum;
    $("modal-estoque").showModal();
  }
  async function enviarEstoque(evento) {
    evento.preventDefault();
    const dados = {
      quantity: Number($("est-qtd").value),
      minimum: Number($("est-min").value),
    };
    const invalido = [dados.quantity, dados.minimum].some(
      (n) => !Number.isInteger(n) || n < 0,
    );
    $("erro-estoque").textContent = invalido
      ? "Use números inteiros iguais ou maiores que zero."
      : "";
    if (invalido) return;
    try {
      await api.ajustarEstoque(estoqueId, dados);
      $("modal-estoque").close();
      toast("Estoque atualizado.");
      await carregar();
    } catch (e) {
      $("erro-estoque").textContent = e.message;
    }
  }

  /* ============ 6. EXPORTAÇÃO, NAVEGAÇÃO E EVENTOS ============ */
  function exportar(tipo) {
    // Nomes vêm de cadastros feitos por qualquer pessoa: células que começam com
    // = + - @ viram fórmula no Excel. O apóstrofo força o texto literal.
    const S = (c) => {
      let t = String(c ?? "");
      if (/^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return '"' + t.replace(/"/g, '""') + '"';
    };
    const tabelas = {
      usuarios: [
        ["Paciente", "CPF", "Unidade", "Laudo", "Medicamento"],
        ...estado.usuarios.map((u) => [
          u.name,
          u.cpf,
          u.unitName,
          (EXAME[u.examStatus] || [""])[0],
          (MED[u.medStatus] || [""])[0],
        ]),
      ],
      relatorio: [
        ["Medicamento", "Paciente", "Situação"],
        ...estado.usuarios.map((u) => [
          u.medicine,
          u.name,
          (MED[u.medStatus] || [""])[0],
        ]),
      ],
      estoque: [
        ["Medicamento", "Unidade", "Quantidade", "Mínimo", "Situação"],
        ...estado.estoque.map((m) => [
          m.medicine,
          m.unitName,
          m.quantity,
          m.minimum,
          SITUACAO[situacao(m)][0],
        ]),
      ],
    };
    const csv =
      "\ufeff" + tabelas[tipo].map((l) => l.map(S).join(";")).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([csv], { type: "text/csv;charset=utf-8" }),
    );
    a.download = "farmasus-" + tipo + ".csv";
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Arquivo exportado.");
  }
  function exibir(view) {
    const paineis = [...document.querySelectorAll("[data-painel]")];
    if (!paineis.some((p) => p.dataset.painel === view)) view = "painel";
    paineis.forEach((p) => {
      const a = p.dataset.painel === view;
      p.hidden = !a;
      p.classList.toggle("ativo", a);
    });
    document
      .querySelectorAll(".item-menu-farmaceutico[data-view]")
      .forEach((l) => {
        const a = l.dataset.view === view;
        l.classList.toggle("ativo", a);
        a
          ? l.setAttribute("aria-current", "page")
          : l.removeAttribute("aria-current");
      });
  }

  document.addEventListener("click", async (e) => {
    // "Sair" precisa encerrar a sessão, senão o token continua no navegador.
    if (e.target.closest(".botao-sair")) limparSessao();
    const alvo = (attr) => e.target.closest("[" + attr + "]");
    const nav = alvo("data-view");
    if (nav) {
      e.preventDefault();
      history.replaceState(null, "", "#" + nav.dataset.view);
      return exibir(nav.dataset.view);
    }
    if (alvo("data-fechar"))
      return $(alvo("data-fechar").dataset.fechar).close();
    if (alvo("data-exportar"))
      return exportar(alvo("data-exportar").dataset.exportar);
    if (alvo("data-editar"))
      return abrirFarmaceutico(
        estado.farmaceuticos.find(
          (f) => f.id === alvo("data-editar").dataset.editar,
        ),
      );
    if (alvo("data-ajustar"))
      return abrirEstoque(
        estado.estoque.find(
          (m) => m.id === alvo("data-ajustar").dataset.ajustar,
        ),
      );
    if (alvo("data-alternar")) {
      const f = estado.farmaceuticos.find(
        (x) => x.id === alvo("data-alternar").dataset.alternar,
      );
      return f.active ? pedirConfirmacao(f) : alternar(f); // desativar pede confirmação; reativar não
    }
  });
  $("confirmar-desativar").addEventListener("click", async () => {
    const f = estado.farmaceuticos.find((x) => x.id === desativarId);
    $("modal-confirmar").close();
    if (f) await alternar(f);
  });
  $("novo-farmaceutico").addEventListener("click", () =>
    abrirFarmaceutico(null),
  );
  $("form-farmaceutico").addEventListener("submit", enviarFarmaceutico);
  $("form-estoque").addEventListener("submit", enviarEstoque);
  $("busca-farmaceuticos").addEventListener("input", renderFarmaceuticos);
  $("busca-usuarios").addEventListener("input", renderUsuarios);
  $("busca-estoque").addEventListener("input", renderEstoque);
  $("filtro-estoque").addEventListener("change", renderEstoque);
  window.addEventListener("hashchange", () => exibir(location.hash.slice(1)));
  window.addEventListener("visibilitychange", () => {
    if (!document.hidden) carregar();
  });

  exibir(location.hash.slice(1));
  carregar();
  window.setInterval(() => {
    if (!document.hidden) carregar();
  }, INTERVALO_ATUALIZACAO_MS);
})();
