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
  const demoFarmacia = window.FarmaSUSDemoFarmacia;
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
   *   pharmacist -> concedido a uma conta existente pelo administrador
   *   admin      -> criado fora da tela (python create_user.py ... admin)
   * Quem define o papel é sempre o servidor; o navegador nunca envia "role".
   *
   * Rotas esperadas do backend (todas exigem papel "admin"):
   *   GET   /api/admin/summary           -> resumo
   *   GET   /api/admin/units             -> { units: [{ id, name }] }
   *   GET   /api/admin/pharmacists       -> { pharmacists: [{ id, name, cpf, email,
   *                                          crf, unitId, unitName, active }] }
   *   GET   /api/admin/pharmacist-candidates -> contas elegíveis para promoção
   *   POST  /api/admin/pharmacists       -> { userId, crf, unitId ou unitName }
   *   PATCH /api/admin/pharmacists/<id>  -> edita CRF e unidade
   *          { active: false } retira o acesso profissional da conta.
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

  function perfilFarmaceuticoDemo({ credencial, dataNascimento, ...perfil }) {
    return perfil;
  }

  function unidadeDemo(demo, dados) {
    let unidade = demo.unidades.find(u => u.id === dados.unitId || norm(u.name) === norm(dados.unitName));
    if (!unidade) {
      if (!dados.unitName) throw new Error("Unidade não encontrada.");
      unidade = { id: crypto.randomUUID(), name: dados.unitName };
      demo.unidades.push(unidade);
    }
    return { unitId: unidade.id, unitName: unidade.name };
  }

  const { STATUS } = demoFarmacia;
  const STATUS_RELATORIO = {
    [STATUS.PENDENTE]: "under_review",
    [STATUS.ANALISE]: "under_review",
    [STATUS.APROVADO]: "approved",
    [STATUS.VINCULADO]: "approved",
    [STATUS.LIBERADO]: "approved",
    [STATUS.REPROVADO]: "denied",
  };

  function relatorioDemo(farmacia, { farmaceuticos, usuarios: contas }) {
    const agora = new Date();
    const inicioMes = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(), 1);
    const inicioSemana = Date.UTC(agora.getUTCFullYear(), agora.getUTCMonth(),
      agora.getUTCDate() - (agora.getUTCDay() + 6) % 7);
    const duracaoSemana = 7 * 24 * 60 * 60 * 1000;
    const weeks = Array(7).fill(0);
    const exams = { approved: 0, under_review: 0, denied: 0 };
    const medicines = { withdrawn: 0, available: 0, out: 0 };
    const pacientes = new Map(farmacia.clientes.map(p => [p.id, p]));
    const ultimos = new Map();
    const estoquePorId = new Map(farmacia.medicamentos.map(m => [m.id, m]));
    const disponivel = m => Boolean(m && Number(m.quantidade) > 0 && m.disponivel !== false);
    const nomesDisponiveis = new Set(farmacia.medicamentos.filter(disponivel).map(m => norm(m.nome)));
    let reportsMonth = 0;

    for (const laudo of farmacia.laudos) {
      const status = STATUS_RELATORIO[laudo.status];
      if (status) exams[status]++;
      const envio = Date.parse(laudo.envio);
      if (envio >= inicioMes && envio <= agora.getTime()) reportsMonth++;
      const analise = Date.parse(laudo.aprovadoEm || laudo.reprovadoEm);
      const semana = 6 + Math.floor((analise - inicioSemana) / duracaoSemana);
      if (semana >= 0 && semana < weeks.length && analise <= agora.getTime()) weeks[semana]++;

      const paciente = laudo.paciente;
      if (!paciente?.id) continue;
      if (!pacientes.has(paciente.id)) pacientes.set(paciente.id, paciente);
      const anterior = ultimos.get(paciente.id);
      if (!anterior || (envio || 0) > (Date.parse(anterior.envio) || 0)) {
        ultimos.set(paciente.id, laudo);
      }
    }

    let awaitingMedicine = 0;
    for (const conta of contas) {
      pacientes.set(conta.id, { nome: conta.name, email: conta.email, cpf: conta.cpf });
    }
    const profissionais = new Set(farmaceuticos.map(f => f.id));
    for (const id of profissionais) pacientes.delete(id);
    const usuarios = Array.from(pacientes, ([id, paciente]) => {
      const laudo = ultimos.get(id);
      const examStatus = STATUS_RELATORIO[laudo?.status] || null;
      const lote = laudo?.vinculo?.medicamentoId;
      const medicine = laudo?.vinculo?.nome || laudo?.medicamento || "";
      let medStatus = null;
      if (laudo?.status === STATUS.LIBERADO) {
        medStatus = "withdrawn";
      } else if (examStatus === "approved") {
        const emEstoque = lote ? disponivel(estoquePorId.get(lote)) : nomesDisponiveis.has(norm(medicine));
        medStatus = emEstoque ? "available" : "out";
        awaitingMedicine++;
      }
      if (medStatus) medicines[medStatus]++;
      return {
        id, name: paciente.nome || "Paciente", cpf: paciente.cpf || "",
        email: paciente.email || "", unitName: farmacia.unidade,
        examStatus, medStatus, medicine,
      };
    });

    return {
      usuarios,
      resumo: {
        patients: usuarios.length, reportsMonth, awaitingMedicine, weeks, exams, medicines,
        activePharmacists: farmaceuticos.filter(item => item.active).length,
      },
    };
  }

  function estoqueDemo(item, unitName) {
    return {
      id: item.id, medicine: item.nome, unitName,
      quantity: Number(item.quantidade) || 0,
      minimum: Number(item.minimum ?? 5) || 0,
    };
  }

  function httpDemonstracao(metodo, caminho, corpo) {
    const demo = contasDemo.carregarPainel();
    if (metodo === "GET" && (caminho === "/summary" || caminho === "/users")) {
      const relatorio = relatorioDemo(demoFarmacia.carregarEstado(), demo);
      return caminho === "/summary" ? relatorio.resumo : { users: relatorio.usuarios };
    }
    if (metodo === "GET" && caminho === "/pharmacists") {
      return { pharmacists: demo.farmaceuticos.filter(f => f.active === true).map(perfilFarmaceuticoDemo) };
    }
    if (metodo === "GET" && caminho === "/pharmacist-candidates") {
      return { users: demo.usuarios.map(({ id, name, email, cpf }) => ({ id, name, email, cpf })) };
    }
    if (metodo === "GET" && caminho === "/stock") {
      const farmacia = demoFarmacia.carregarEstado();
      return { stock: farmacia.medicamentos.map(item => estoqueDemo(item, farmacia.unidade)) };
    }
    if (metodo === "GET" && caminho === "/units") return { units: demo.unidades };

    const idFarmaceutico = caminho.match(/^\/pharmacists\/(.+)$/)?.[1];
    if (metodo === "POST" && caminho === "/pharmacists") {
      const indice = demo.usuarios.findIndex(item => item.id === corpo.userId);
      if (indice === -1) throw new Error("Esta conta não está disponível para promoção.");
      const [usuario] = demo.usuarios.splice(indice, 1);
      const farmacêutico = { ...usuario, active: true, crf: corpo.crf, ...unidadeDemo(demo, corpo) };
      demo.farmaceuticos.push(farmacêutico);
      contasDemo.salvarPainel(demo);
      return { pharmacist: perfilFarmaceuticoDemo(farmacêutico) };
    }

    if (metodo === "PATCH" && idFarmaceutico) {
      const indice = demo.farmaceuticos.findIndex(item => item.id === decodeURIComponent(idFarmaceutico) && item.active);
      if (indice === -1) throw new Error("Farmacêutico ativo não encontrado.");
      if (corpo.active === false) {
        const [{ active, crf, unitId, unitName, ...usuario }] = demo.farmaceuticos.splice(indice, 1);
        demo.usuarios.push(usuario);
        contasDemo.salvarPainel(demo);
        return {};
      }
      const profissional = demo.farmaceuticos[indice];
      Object.assign(profissional, { crf: corpo.crf, ...unidadeDemo(demo, corpo) });
      contasDemo.salvarPainel(demo);
      return { pharmacist: perfilFarmaceuticoDemo(profissional) };
    }

    const idEstoque = caminho.match(/^\/stock\/(.+)$/)?.[1];
    if (metodo === "PATCH" && idEstoque) {
      const farmacia = demoFarmacia.carregarEstado();
      const medicamento = farmacia.medicamentos.find((item) => item.id === decodeURIComponent(idEstoque));
      if (!medicamento) throw new Error("Medicamento não encontrado.");
      const estavaSemEstoque = Number(medicamento.quantidade) <= 0;
      medicamento.quantidade = corpo.quantity;
      medicamento.disponivel = corpo.quantity > 0 && (medicamento.disponivel !== false || estavaSemEstoque);
      medicamento.minimum = corpo.minimum;
      demoFarmacia.salvarEstado(farmacia);
      return { stock: estoqueDemo(medicamento, farmacia.unidade) };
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
    listarCandidatos: async () => (await http("GET", "/pharmacist-candidates")).users,
    salvarFarmaceutico: async (dados, id) => {
      return http(
        id ? "PATCH" : "POST",
        "/pharmacists" + (id ? "/" + encodeURIComponent(id) : ""),
        dados,
      );
    },
    desativarFarmaceutico: async (id) => http("PATCH", "/pharmacists/" + encodeURIComponent(id), { active: false }),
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
  const medicamentosRelatorio = () => estado.usuarios.filter(u => MED[u.medStatus]);

  function renderPainel() {
    const r = estado.resumo,
      semanas = r.weeks || [],
      max = Math.max(1, ...semanas);
    $("indicadores").innerHTML =
      indicador(r.patients, "Pacientes cadastrados") +
      indicador(r.reportsMonth, "Laudos este mês") +
      indicador((r.exams || {}).approved, "Laudos aprovados") +
      indicador(r.activePharmacists, "Farmacêuticos ativos");
    $("grafico").innerHTML = semanas
      .map(
        (v, i) =>
          `<div title="${v} laudos"><i style="height:${(v / max) * 130}px"></i>S${i + 1}</div>`,
      )
      .join("");
    $("indicadores-usuarios").innerHTML =
      indicador(r.patients, "Total de usuários") +
      indicador(estado.usuarios.filter(u => u.examStatus === "approved").length, "Com último laudo aprovado") +
      indicador(r.awaitingMedicine, "Aguardando medicamento");
  }
  function renderFarmaceuticos() {
    const q = norm($("busca-farmaceuticos").value);
    const itens = estado.farmaceuticos.filter((f) =>
      f.active === true && norm(f.name + f.cpf + f.email + f.unitName + f.crf).includes(q),
    );
    $("lista-farmaceuticos").innerHTML =
      itens
        .map(
          (f) =>
            `<tr class="linha-equipe" role="row">
              <td role="cell"><div class="celula-principal"><strong>${esc(f.name)}</strong><span>${esc(f.crf || "Sem CRF")}</span></div></td>
              <td role="cell"><span class="rotulo-celula-equipe" aria-hidden="true">CPF</span>${esc(f.cpf || "—")}</td>
              <td role="cell"><span class="rotulo-celula-equipe" aria-hidden="true">Unidade</span>${esc(f.unitName || "—")}</td>
              <td role="cell"><span class="status aprovado">Ativo</span></td>
              <td role="cell"><div class="acoes-linha">
                <button class="acao-tabela acao-secundaria" data-editar="${esc(f.id)}" type="button">Editar</button>
                <button class="acao-tabela acao-secundaria acao-desativar" data-desativar="${esc(f.id)}" type="button">Desativar</button>
              </div></td>
            </tr>`,
        )
        .join("") || `<tr role="row"><td role="cell" colspan="5"><div class="estado-vazio"><strong>${q ? "Nenhum farmacêutico encontrado" : "Nenhum farmacêutico ativo"}</strong></div></td></tr>`;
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
        ["Pendentes ou em análise", e.under_review, "alerta"],
        ["Reprovados", e.denied, "erro"],
      ]) +
      bloco("Medicamentos por status", [
        ["Retirados", m.withdrawn, "ok"],
        ["Disponíveis", m.available, "alerta"],
        ["Em falta", m.out, "erro"],
      ]);
    $("lista-relatorio").innerHTML =
      medicamentosRelatorio()
        .map(
          (u) =>
            `<tr><td><div class="celula-principal"><strong>${esc(u.medicine || "—")}</strong></div></td><td>${esc(u.name)}</td><td>${selo(MED[u.medStatus])}</td></tr>`,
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

  let carregamento = null;

  async function carregar(aposAlteracao = false) {
    if (carregamento) {
      if (!aposAlteracao) return carregamento;
      await carregamento;
    }

    const pedido = (async () => {
      try {
        const [resumo, farmaceuticos, usuarios, estoque, unidades] =
          await Promise.all([
            api.resumo(),
            api.listarFarmaceuticos(),
            api.listarUsuarios(),
            api.listarEstoque(),
            api.listarUnidades(),
          ]);
        Object.assign(estado, { resumo, farmaceuticos, usuarios, estoque, unidades });
        renderTudo();
      } catch (erro) {
        if (erro.status === 403) return location.replace(PAGINA_LOGIN);
        toast(erro.message, "erro");
      }
    })();
    carregamento = pedido;
    try {
      await pedido;
    } finally {
      if (carregamento === pedido) carregamento = null;
    }
  }

  /* ============ 5. FORMULÁRIOS ============ */
  let editandoId = null,
    estoqueId = null;

  let candidatos = [];
  let aberturaFormulario = 0;

  function renderCandidatos() {
    const busca = norm($("fm-busca-usuario").value.trim());
    const cpf = /^[\d.-]+$/.test(busca) ? busca.replace(/\D/g, "") : "";
    const lista = $("fm-usuario");
    const selecionado = lista.value;
    const resultados = candidatos.filter(u =>
      norm([u.name, u.email, u.cpf].join(" ")).includes(busca) ||
      (cpf && String(u.cpf || "").replace(/\D/g, "").includes(cpf)),
    );
    resultados.sort((a, b) => a.name.localeCompare(b.name, "pt-BR"));
    lista.replaceChildren(...resultados.map(u =>
      new Option([u.name, u.email, u.cpf].filter(Boolean).join(" · "), u.id),
    ));
    if (!resultados.length) {
      const opcao = new Option(busca ? "Nenhum usuário encontrado" : "Nenhum usuário disponível");
      opcao.disabled = true;
      lista.append(opcao);
    }
    lista.value = selecionado;
  }

  async function abrirFarmaceutico(f) {
    const abertura = ++aberturaFormulario;
    editandoId = f?.id || null;
    const form = $("form-farmaceutico");
    const modal = $("modal-farmaceutico");
    const salvar = $("salvar-farmaceutico");
    form.reset();
    $("erro-farmaceutico").textContent = "";
    $("bloco-usuario-farmaceutico").hidden = Boolean(f);
    $("titulo-farmaceutico").textContent = f ? "Editar farmacêutico" : "Promover usuário a farmacêutico";
    $("fm-nivel").textContent = f ? f.name : "O profissional usará o e-mail e a senha que já tem.";
    salvar.textContent = f ? "Salvar alterações" : "Promover usuário";
    salvar.disabled = !f;
    form.elements.crf.value = f?.crf || "";
    form.elements.unitName.value = f?.unitName || (estado.unidades.length === 1 ? estado.unidades[0].name : "");
    $("fm-unidades").replaceChildren(...estado.unidades.map(u => new Option(u.name)));
    candidatos = [];
    const carregando = new Option("Carregando usuários…");
    carregando.disabled = true;
    $("fm-usuario").replaceChildren(carregando);
    modal.showModal();
    (f ? form.elements.crf : $("fm-busca-usuario")).focus();
    if (f) return;

    try {
      const usuarios = await api.listarCandidatos();
      if (abertura !== aberturaFormulario || !modal.open) return;
      candidatos = usuarios;
      renderCandidatos();
      salvar.disabled = !candidatos.length;
    } catch (erro) {
      if (abertura !== aberturaFormulario || !modal.open) return;
      renderCandidatos();
      $("erro-farmaceutico").textContent = erro.message;
    }
  }
  async function enviarFarmaceutico(evento) {
    evento.preventDefault();
    const form = evento.target;
    const id = editandoId;
    const unidade = form.elements.unitName.value.trim();
    const unidadeExistente = estado.unidades.find(item => norm(item.name) === norm(unidade));
    const dados = { crf: form.elements.crf.value.trim() };
    if (unidadeExistente) dados.unitId = unidadeExistente.id;
    else dados.unitName = unidade;
    if (!id) dados.userId = form.elements.userId.value;
    const erro = !id && !dados.userId
      ? "Selecione um usuário cadastrado."
      : !CRF_VALIDO.test(dados.crf)
        ? 'Informe o CRF no formato "CRF-PA 0000".'
        : !unidade
          ? "Informe a unidade."
          : "";
    $("erro-farmaceutico").textContent = erro;
    if (erro) return;

    const botao = $("salvar-farmaceutico");
    if (botao.disabled) return;
    botao.disabled = true;
    try {
      const resultado = await api.salvarFarmaceutico(dados, id);
      $("modal-farmaceutico").close();
      await carregar(true);
      toast(id ? "Farmacêutico atualizado." : resultado.pharmacist.name + " recebeu acesso de farmacêutico.");
    } catch (e) {
      $("erro-farmaceutico").textContent = e.message;
    } finally {
      botao.disabled = false;
    }
  }
  let desativarId = null;
  function pedirConfirmacao(f) {
    desativarId = f.id;
    $("texto-confirmar").textContent =
      f.name + " sairá da equipe e voltará a ter acesso como usuário. Para retornar à equipe, será preciso promover a conta novamente.";
    $("modal-confirmar").showModal();
  }
  async function desativar(f) {
    const botao = $("confirmar-desativar");
    if (botao.disabled) return;
    botao.disabled = true;
    try {
      await api.desativarFarmaceutico(f.id);
      estado.farmaceuticos = estado.farmaceuticos.filter(item => item.id !== f.id);
      renderFarmaceuticos();
      $("modal-confirmar").close();
      toast(f.name + " saiu da equipe.");
      await carregar(true);
    } catch (erro) {
      $("modal-confirmar").close();
      toast(erro.message, "erro");
    } finally {
      botao.disabled = false;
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
        ...medicamentosRelatorio().map((u) => [
          u.medicine,
          u.name,
          MED[u.medStatus][0],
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
    if (alvo("data-desativar")) {
      const f = estado.farmaceuticos.find(x => x.id === alvo("data-desativar").dataset.desativar);
      if (f) pedirConfirmacao(f);
    }
  });
  $("confirmar-desativar").addEventListener("click", async () => {
    const f = estado.farmaceuticos.find((x) => x.id === desativarId);
    if (f) await desativar(f);
  });
  $("novo-farmaceutico").addEventListener("click", () =>
    abrirFarmaceutico(null),
  );
  $("form-farmaceutico").addEventListener("submit", enviarFarmaceutico);
  $("fm-busca-usuario").addEventListener("input", renderCandidatos);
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
    else if (e.persisted) carregar();
  });
  window.addEventListener("storage", (e) => {
    if (modoDemonstracao && [demoFarmacia.STORAGE_KEY, contasDemo.CHAVE_PAINEL].includes(e.key)) carregar(true);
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
