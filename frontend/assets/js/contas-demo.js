(function () {
  "use strict";

  const CHAVE_PAINEL = "farmasus_admin_demo_v1";

  function carregarPainel() {
    try {
      return JSON.parse(localStorage.getItem(CHAVE_PAINEL) || "null");
    } catch (_) {
      return null;
    }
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

  async function autenticarFarmaceutico(email, senha) {
    const farmaceuticos = carregarPainel()?.farmaceuticos;
    if (!Array.isArray(farmaceuticos)) return null;
    const conta = farmaceuticos.find(f => f.email?.toLowerCase() === email.toLowerCase());
    if (!conta) return null;
    if (!conta.credencial) {
      throw new Error("Defina uma senha de teste para este farmacêutico na tela do ADM.");
    }
    const { hash } = await gerarCredencial(senha, conta.credencial.sal);
    if (hash !== conta.credencial.hash) throw new Error("E-mail ou senha incorretos.");
    if (conta.active !== true) throw new Error("Esta conta de teste está desativada.");

    return {
      modo: "demo",
      role: "pharmacist",
      email: conta.email,
      name: conta.name,
      crf: conta.crf,
      unitName: conta.unitName,
    };
  }

  window.FarmaSUSContasDemo = { CHAVE_PAINEL, carregarPainel, gerarCredencial, autenticarFarmaceutico };
})();
