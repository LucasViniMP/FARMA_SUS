(function () {
  "use strict";

  const CHAVE_PAINEL = "farmasus_admin_demo_v1";
  const SENHA_DEMO = "FarmaSUS#2026";
  const ACESSOS = {
    patient: { id: "demo-patient", email: "usuario@farmasus.demo", name: "Usuário Demonstração" },
    pharmacist: { id: "demo-ph-1", email: "farmaceutico@farmasus.demo", name: "Marina Costa" },
    admin: { id: "demo-admin", email: "admin@farmasus.demo", name: "Administrador FarmaSUS" },
  };
  const PADRAO = {
    usuarios: [ACESSOS.patient],
    farmaceuticos: [
      { ...ACESSOS.pharmacist, cpf: "318.542.760-09", crf: "CRF-PA 7842", unitId: "centro", unitName: "Farmácia Municipal Centro", active: true },
      { id: "demo-ph-2", name: "Carlos Almeida", cpf: "706.193.240-60", email: "carlos.almeida@farmasus.demo", crf: "CRF-PA 6159", unitId: "sul", unitName: "Unidade de Saúde Sul", active: true },
    ],
    unidades: [
      { id: "centro", name: "Farmácia Municipal Centro" },
      { id: "sul", name: "Unidade de Saúde Sul" },
    ],
  };

  function carregarPainel() {
    let salvo;
    try {
      salvo = JSON.parse(localStorage.getItem(CHAVE_PAINEL) || "null");
    } catch (_) {
      salvo = null;
    }
    const painel = JSON.parse(JSON.stringify(PADRAO));
    if (!Array.isArray(salvo?.farmaceuticos) || !Array.isArray(salvo?.unidades)) return painel;
    if (Array.isArray(salvo.usuarios)) return salvo;

    // Formato anterior: inativos ficavam na equipe e ainda tinham sua credencial.
    painel.unidades = salvo.unidades;
    painel.farmaceuticos = [];
    for (const registro of salvo.farmaceuticos) {
      const { active, crf, unitId, unitName, ...usuario } = registro;
      if (usuario.id === ACESSOS.pharmacist.id && !usuario.credencial) {
        usuario.email = ACESSOS.pharmacist.email;
      }
      if (active === true) painel.farmaceuticos.push({ ...usuario, active, crf, unitId, unitName });
      else painel.usuarios.push(usuario);
    }
    return painel;
  }

  function salvarPainel(painel) {
    localStorage.setItem(CHAVE_PAINEL, JSON.stringify(painel));
  }

  function obterConta(email) {
    const painel = carregarPainel();
    const chave = email.toLowerCase();
    const corresponde = conta =>
      conta.email?.toLowerCase() === chave ||
      (chave === ACESSOS.pharmacist.email && conta.id === ACESSOS.pharmacist.id);
    const profissional = painel.farmaceuticos.find(corresponde);
    if (profissional?.active === true) return { ...profissional, role: "pharmacist" };
    const usuario = painel.usuarios.find(corresponde);
    if (usuario) return { ...usuario, role: "patient" };
    if (corresponde(ACESSOS.admin)) return { ...ACESSOS.admin, role: "admin" };
    return null;
  }

  async function gerarCredencial(senha, salSalvo) {
    const crypto = window.crypto;
    if (!crypto?.subtle) {
      throw new Error("Abra o FarmaSUS pelo localhost para usar senhas de teste.");
    }
    const sal = salSalvo
      ? Uint8Array.from(salSalvo)
      : crypto.getRandomValues(new Uint8Array(16));
    const chave = await crypto.subtle.importKey(
      "raw", new TextEncoder().encode(senha), "PBKDF2", false, ["deriveBits"],
    );
    const bits = await crypto.subtle.deriveBits(
      { name: "PBKDF2", salt: sal, iterations: 600000, hash: "SHA-256" },
      chave,
      256,
    );
    const hash = Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, "0")).join("");
    return { sal: Array.from(sal), hash };
  }

  async function autenticar(email, senha) {
    const conta = obterConta(email);
    if (!conta) return null;
    const atalhoLegado = email.toLowerCase() === ACESSOS.pharmacist.email &&
      conta.email.toLowerCase() !== ACESSOS.pharmacist.email;
    const senhaValida = conta.credencial && !atalhoLegado
      ? (await gerarCredencial(senha, conta.credencial.sal)).hash === conta.credencial.hash
      : senha === SENHA_DEMO;
    if (!senhaValida) throw new Error("E-mail ou senha incorretos.");

    return {
      modo: "demo",
      role: conta.role,
      email: conta.email,
      name: conta.name,
      cpf: conta.cpf,
      dataNascimento: conta.dataNascimento,
      crf: conta.crf,
      unitName: conta.unitName,
    };
  }

  async function cadastrar({ email, senha, nomeCompleto, cpf, dataNascimento }) {
    const credencial = await gerarCredencial(senha);
    const painel = carregarPainel();
    if (obterConta(email)) throw new Error("Este e-mail já está cadastrado.");
    painel.usuarios.push({ id: crypto.randomUUID(), email, name: nomeCompleto, cpf, dataNascimento, credencial });
    salvarPainel(painel);
  }

  window.FarmaSUSContasDemo = {
    CHAVE_PAINEL, SENHA_DEMO, ACESSOS, carregarPainel, salvarPainel, obterConta, cadastrar, autenticar,
  };
})();
