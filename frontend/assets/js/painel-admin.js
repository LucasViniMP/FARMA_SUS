/* Área administrativa — FarmaSUS
 * Toda a comunicação com dados passa pelo objeto `api` (seção 2).
 * O painel exige uma sessão administrativa e consulta exclusivamente as rotas /api/admin/*. */
(function () {
  "use strict";

  /* ============ 1. CONFIGURAÇÃO ============ */
  const API_BASE = "/api/admin";
  const PAGINA_LOGIN = "login-admin.html";
  const token = () => localStorage.getItem("firebase_token") || "";
  const INTERVALO_ATUALIZACAO_MS = 5000;
  const contasDemo = window.FarmaSUSContasDemo;
  let modoDemonstracao = false;

  // A conta de demonstração só manipula dados locais. Contas reais continuam
  // dependendo do token e da autorização definitiva do backend.
  try {
    const sessao = JSON.parse(
      sessionStorage.getItem("farmaSUSUsuario") || "null",
    );
    modoDemonstracao = Boolean(sessao?.demo);
    if (!sessao || sessao.role !== "admin" || (!modoDemonstracao && !token())) {
      location.replace(PAGINA_LOGIN);
      return;
    }
    const nome = String(sessao.name || "").trim() || "Administrador";
    const partes = nome.split(/\s+/);
    const iniciais = partes.length > 1
      ? partes[0][0] + partes[partes.length - 1][0]
      : partes[0].slice(0, 2);
    document.querySelectorAll(".avatar-farmaceutico, .avatar-perfil-grande").forEach((avatar) => {
      avatar.textContent = iniciais.toUpperCase();
    });
    document.querySelectorAll(".dados-farmaceutico strong, #titulo-perfil, #perfil-nome").forEach((alvo) => {
      alvo.textContent = nome;
    });
    document.getElementById("perfil-email").textContent = sessao.email || "—";
    document.getElementById("perfil-email-topo").textContent = sessao.email || "";
  } catch (_) {
    location.replace(PAGINA_LOGIN);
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

  const DADOS_ADMIN_DEMO = {
    resumo: {
      patients: 4,
      reportsMonth: 7,
      notifications: 12,
      activePharmacists: 2,
      awaitingMedicine: 2,
      weeks: [2, 4, 3, 6, 5],
      exams: { approved: 2, under_review: 1, denied: 1 },
      medicines: { withdrawn: 1, available: 2, out: 1 },
    },
    farmaceuticos: [
      { id: "demo-ph-1", name: "Marina Costa", cpf: "318.542.760-09", email: "marina.costa@farmasus.demo", crf: "CRF-PA 7842", unitId: "centro", unitName: "Farmácia Municipal Centro", active: true },
      { id: "demo-ph-2", name: "Carlos Almeida", cpf: "706.193.240-60", email: "carlos.almeida@farmasus.demo", crf: "CRF-PA 6159", unitId: "sul", unitName: "Unidade de Saúde Sul", active: true },
    ],
    usuarios: [
      { id: "demo-u-1", name: "Ana Paula Ribeiro", cpf: "482.731.690-17", email: "ana.ribeiro@farmasus.demo", unitName: "Farmácia Municipal Centro", examStatus: "approved", medStatus: "available", medicine: "Losartana 50 mg" },
      { id: "demo-u-2", name: "João Victor Santos", cpf: "159.684.320-20", email: "joao.santos@farmasus.demo", unitName: "Unidade de Saúde Sul", examStatus: "under_review", medStatus: "out", medicine: "Insulina NPH" },
      { id: "demo-u-3", name: "Beatriz Lima", cpf: "905.247.130-79", email: "beatriz.lima@farmasus.demo", unitName: "Farmácia Municipal Centro", examStatus: "approved", medStatus: "withdrawn", medicine: "Metformina 850 mg" },
      { id: "demo-u-4", name: "Paulo Souza", cpf: "274.830.610-01", email: "paulo.souza@farmasus.demo", unitName: "Unidade de Saúde Sul", examStatus: "denied", medStatus: "available", medicine: "Sinvastatina 20 mg" },
    ],
    estoque: [
      { id: "demo-med-1", medicine: "Losartana 50 mg", unitName: "Farmácia Municipal Centro", quantity: 86, minimum: 30 },
      { id: "demo-med-2", medicine: "Insulina NPH", unitName: "Unidade de Saúde Sul", quantity: 8, minimum: 20 },
      { id: "demo-med-3", medicine: "Metformina 850 mg", unitName: "Farmácia Municipal Centro", quantity: 140, minimum: 45 },
      { id: "demo-med-4", medicine: "Sinvastatina 20 mg", unitName: "Unidade de Saúde Sul", quantity: 0, minimum: 25 },
    ],
    unidades: [
      { id: "centro", name: "Farmácia Municipal Centro" },
      { id: "sul", name: "Unidade de Saúde Sul" },
    ],
  };

  function copiar(valor) {
    return JSON.parse(JSON.stringify(valor));
  }

  function carregarDemo() {
    const salvo = contasDemo.carregarPainel();
    if (salvo?.farmaceuticos && salvo?.usuarios && salvo?.estoque) return salvo;
    return copiar(DADOS_ADMIN_DEMO);
  }

  function perfilFarmaceuticoDemo({ credencial, ...perfil }) {
    return perfil;
  }

  function persistirDemo(demo) {
    localStorage.setItem(contasDemo.CHAVE_PAINEL, JSON.stringify(demo));
  }

  async function httpDemonstracao(metodo, caminho, corpo) {
    const credencial = corpo?.password ? await contasDemo.gerarCredencial(corpo.password) : null;
    const demo = carregarDemo();
    if (metodo === "GET" && caminho === "/summary") {
      demo.resumo.patients = demo.usuarios.length;
      demo.resumo.activePharmacists = demo.farmaceuticos.filter((item) => item.active).length;
      return copiar(demo.resumo);
    }
    if (metodo === "GET" && caminho === "/pharmacists") {
      return { pharmacists: demo.farmaceuticos.map(perfilFarmaceuticoDemo) };
    }
    if (metodo === "GET" && caminho === "/users") return { users: copiar(demo.usuarios) };
    if (metodo === "GET" && caminho === "/stock") return { stock: copiar(demo.estoque) };
    if (metodo === "GET" && caminho === "/units") return { units: copiar(demo.unidades) };

    if (metodo === "POST" && caminho === "/pharmacists/accounts") {
      const email = corpo.email.toLowerCase();
      const reservados = ["farmaceutico@farmasus.demo", "admin@farmasus.demo", "usuario@farmasus.demo"];
      if (reservados.includes(email) || demo.farmaceuticos.some(f => f.email?.toLowerCase() === email)) {
        throw new Error("Este e-mail já está cadastrado.");
      }
      const unidadeExistente = demo.unidades.find((item) => item.name === corpo.unitName);
      const unidade = unidadeExistente || { id: `demo-unit-${Date.now()}`, name: corpo.unitName };
      if (!unidadeExistente) demo.unidades.push(unidade);
      const farmacêutico = {
        id: `demo-ph-${Date.now()}`,
        name: corpo.name,
        cpf: corpo.cpf,
        email,
        crf: corpo.crf,
        unitId: unidade.id,
        unitName: unidade.name,
        active: true,
        credencial,
      };
      demo.farmaceuticos.push(farmacêutico);
      persistirDemo(demo);
      return { pharmacist: perfilFarmaceuticoDemo(farmacêutico) };
    }

    const idFarmaceutico = caminho.match(/^\/pharmacists\/(.+)$/)?.[1];
    if (metodo === "PATCH" && idFarmaceutico) {
      const farmacêutico = demo.farmaceuticos.find((item) => item.id === decodeURIComponent(idFarmaceutico));
      if (!farmacêutico) throw new Error("Farmacêutico não encontrado.");
      if (typeof corpo.active === "boolean") farmacêutico.active = corpo.active;
      if (corpo.crf) farmacêutico.crf = corpo.crf;
      if (corpo.unitName) farmacêutico.unitName = corpo.unitName;
      if (credencial) farmacêutico.credencial = credencial;
      persistirDemo(demo);
      return { pharmacist: perfilFarmaceuticoDemo(farmacêutico) };
    }

    const idEstoque = caminho.match(/^\/stock\/(.+)$/)?.[1];
    if (metodo === "PATCH" && idEstoque) {
      const medicamento = demo.estoque.find((item) => item.id === decodeURIComponent(idEstoque));
      if (!medicamento) throw new Error("Medicamento não encontrado.");
      medicamento.quantity = corpo.quantity;
      medicamento.minimum = corpo.minimum;
      persistirDemo(demo);
      return { stock: copiar(medicamento) };
    }

    throw new Error("Ação indisponível na demonstração.");
  }

  async function http(metodo, caminho, corpo, jaRenovou) {
    if (modoDemonstracao) return httpDemonstracao(metodo, caminho, corpo);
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
      location.replace(PAGINA_LOGIN);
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
      if (erro.status === 403) return location.replace(PAGINA_LOGIN);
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
    $("bloco-senha-farmaceutico").hidden = Boolean(f) && !modoDemonstracao;
    $("fm-password-label").textContent = f ? "Nova senha de teste (opcional)" : "Senha inicial *";
    $("bloco-perfil-acesso").hidden = Boolean(f);
    $("fm-password").required = !f;
    if (f) {
      $("fm-name").value = f.name || "";
      $("fm-cpf").value = f.cpf || "";
      $("fm-email").value = f.email || "";
      form.elements.crf.value = f.crf || "";
      form.elements.unitName.value = f.unitName || "";
      $("fm-nivel").textContent = modoDemonstracao
        ? "Defina uma nova senha de teste se o cadastro foi feito sem acesso ao login."
        : "Este profissional já possui acesso à tela do farmacêutico.";
    } else {
      $("fm-nivel").textContent = modoDemonstracao
        ? "A conta de teste poderá entrar com este e-mail e senha neste navegador e endereço."
        : "A conta será criada no Firebase e terá acesso à tela do farmacêutico.";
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
      dados.accessRole = form.elements.accessRole.value;
    }
    const senha = form.elements.password.value;
    if (!editandoId || (modoDemonstracao && senha)) dados.password = senha;
    const erro =
      !editandoId && !dados.name
        ? "Informe o nome completo."
        : !editandoId && !/^\S+@\S+\.\S+$/.test(dados.email)
          ? "Informe um e-mail válido."
          : dados.password !== undefined && dados.password.length < 8
            ? "A senha deve ter pelo menos 8 caracteres."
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
      .querySelectorAll(".item-menu-farmaceutico[data-view], .perfil-navegacao[data-view]")
      .forEach((l) => {
        const a = l.dataset.view === view;
        l.classList.toggle("ativo", a);
        a
          ? l.setAttribute("aria-current", "page")
          : l.removeAttribute("aria-current");
      });
  }

  document.addEventListener("click", async (e) => {
    const alvo = (attr) => e.target.closest("[" + attr + "]");
    const nav = alvo("data-view");
    if (nav) {
      e.preventDefault();
      history.replaceState(null, "", "#" + nav.dataset.view);
      exibir(nav.dataset.view);
      if (nav.dataset.view === "perfil") $("titulo-tela-perfil").focus();
      return;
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
  document.querySelector("[data-sair-perfil]").addEventListener("click", () => {
    limparSessao();
    location.replace(PAGINA_LOGIN);
  });
  window.addEventListener("pageshow", (e) => {
    if (e.persisted && !sessionStorage.getItem("farmaSUSUsuario")) location.replace(PAGINA_LOGIN);
  });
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
