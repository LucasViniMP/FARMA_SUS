(function () {
  "use strict";

  const TAMANHO_MINIMO_SENHA = 8;
  const ACESSOS_DEMONSTRACAO = Object.freeze({
    patient: {
      email: "usuario@farmasus.demo",
      senha: "FarmaSUS#2026",
      name: "Usuário Demonstração",
      role: "patient",
    },
    pharmacist: {
      email: "farmaceutico@farmasus.demo",
      senha: "FarmaSUS#2026",
      name: "Marina Costa",
      role: "pharmacist",
    },
    admin: {
      email: "admin@farmasus.demo",
      senha: "FarmaSUS#2026",
      name: "Administrador FarmaSUS",
      role: "admin",
    },
  });

  const mensagensObrigatorias = {
    nomeCompleto: "Informe seu nome completo.",
    cpf: "Informe seu CPF.",
    dataNascimento: "Informe sua data de nascimento.",
    email: "Informe seu e-mail.",
    senha: "Informe sua senha.",
    confirmarSenha: "Confirme sua senha.",
  };

  function obterElementoErro(field) {
    const describedBy = (field.getAttribute("aria-describedby") || "").split(
      " ",
    );
    const errorId = describedBy.find((id) => id.startsWith("erro-"));
    return errorId ? document.getElementById(errorId) : null;
  }

  function mostrarErroCampo(field, message) {
    const errorElement = obterElementoErro(field);
    field.setAttribute("aria-invalid", "true");
    if (errorElement) errorElement.textContent = message;
  }

  function limparErroCampo(field) {
    const errorElement = obterElementoErro(field);
    field.removeAttribute("aria-invalid");
    if (errorElement) errorElement.textContent = "";
  }

  function emailValido(value) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
  }

  function somenteNumeros(value) {
    return value.replace(/\D/g, "");
  }

  function formatarCpf(value) {
    return somenteNumeros(value)
      .slice(0, 11)
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d)/, "$1.$2")
      .replace(/(\d{3})(\d{1,2})$/, "$1-$2");
  }

  function cpfValido(value) {
    const cpf = somenteNumeros(value);
    if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

    const calculateDigit = (length) => {
      let sum = 0;
      for (let index = 0; index < length; index += 1) {
        sum += Number(cpf[index]) * (length + 1 - index);
      }
      const remainder = (sum * 10) % 11;
      return remainder === 10 ? 0 : remainder;
    };

    return (
      calculateDigit(9) === Number(cpf[9]) &&
      calculateDigit(10) === Number(cpf[10])
    );
  }

  function senhaForte(value) {
    return (
      value.length >= TAMANHO_MINIMO_SENHA &&
      /[a-z]/.test(value) &&
      /[A-Z]/.test(value) &&
      /\d/.test(value) &&
      /[^A-Za-z0-9]/.test(value)
    );
  }

  function obterDataAtual() {
    const today = new Date();
    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }

  function validarCampo(field, form) {
    const value = field.value.trim();
    let message = "";

    if (field.required && !value) {
      message = mensagensObrigatorias[field.name] || "Preencha este campo.";
    } else if (field.name === "email" && !emailValido(value)) {
      message = "Informe um e-mail válido.";
    } else if (field.name === "cpf" && !cpfValido(value)) {
      message = "Informe um CPF válido com 11 números.";
    } else if (field.name === "dataNascimento" && value > obterDataAtual()) {
      message = "A data de nascimento não pode estar no futuro.";
    } else if (
      field.name === "senha" &&
      form.dataset.tipoFormulario === "cadastro" &&
      !senhaForte(value)
    ) {
      message =
        "Use 8 ou mais caracteres, com maiúscula, minúscula, número e caractere especial.";
    } else if (field.name === "confirmarSenha") {
      const password = form.elements.senha.value;
      if (value !== password) message = "As senhas não coincidem.";
    }

    if (message) {
      mostrarErroCampo(field, message);
      return false;
    }

    limparErroCampo(field);
    return true;
  }

  function validarFormulario(form) {
    const fields = Array.from(form.querySelectorAll("input"));
    const invalidFields = fields.filter((field) => !validarCampo(field, form));

    return {
      valido: invalidFields.length === 0,
      camposInvalidos: invalidFields,
    };
  }

  function mostrarMensagem(form, type, message) {
    const messageArea = form.querySelector("[data-mensagem-formulario]");
    messageArea.className = `mensagem-formulario visivel ${type}`;
    messageArea.textContent = message;
  }

  function limparMensagem(form) {
    const messageArea = form.querySelector("[data-mensagem-formulario]");
    messageArea.className = "mensagem-formulario";
    messageArea.textContent = "";
  }

  function obterCredenciaisLogin(form) {
    return {
      email: form.elements.email.value.trim(),
      senha: form.elements.senha.value,
    };
  }

  function obterDadosCadastro(form) {
    return {
      credenciais: {
        email: form.elements.email.value.trim(),
        senha: form.elements.senha.value,
      },
      perfil: {
        nomeCompleto: form.elements.nomeCompleto.value.trim(),
        cpf: form.elements.cpf.value.trim(),
        dataNascimento: form.elements.dataNascimento.value,
        email: form.elements.email.value.trim(),
      },
    };
  }

  // Comunicação com o backend Firebase / Firestore
  function exigirServidorFarmaSUS() {
    if (window.location.protocol === "file:" || window.location.port === "5500") {
      const porta = window.location.port || "arquivo local";
      throw new Error(
        "Abra o FarmaSUS pelo Flask em http://localhost:5000. " +
        "Não use Live Server (porta " + porta + ") para login ou cadastro.",
      );
    }
  }

  async function entrarComFirebase(credenciais, perfil) {
    const acessoDemo = Object.values(ACESSOS_DEMONSTRACAO).find(
      (acesso) =>
        acesso.email === credenciais.email && acesso.senha === credenciais.senha,
    );
    if (acessoDemo) {
      return {
        modo: "demo",
        email: acessoDemo.email,
        name: acessoDemo.name,
        role: acessoDemo.role,
      };
    }

    if (perfil === "pharmacist" && window.FarmaSUSContasDemo) {
      const conta = await window.FarmaSUSContasDemo.autenticarFarmaceutico(
        credenciais.email, credenciais.senha,
      );
      if (conta) return conta;
    }

    exigirServidorFarmaSUS();

    let response;
    try {
      response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(credenciais),
      });
    } catch (_) {
      throw new Error("Não foi possível conectar ao servidor de login.");
    }

    const data = await response.json().catch(() => {
      throw new Error(`O servidor de login respondeu com HTTP ${response.status}. Abra o FarmaSUS pelo servidor Flask.`);
    });
    if (!response.ok) {
      throw new Error(data.error || "Falha na autenticação.");
    }
    return data;
  }

  // Cadastro de usuário conectando ao Firebase Authentication e Firestore
  async function cadastrarComFirebase(dadosCadastro) {
    const payload = {
      email: dadosCadastro.credenciais.email,
      senha: dadosCadastro.credenciais.senha,
      nomeCompleto: dadosCadastro.perfil.nomeCompleto,
      cpf: dadosCadastro.perfil.cpf,
      dataNascimento: dadosCadastro.perfil.dataNascimento,
    };

    exigirServidorFarmaSUS();

    try {
      const response = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      let data = {};
      try {
        data = await response.json();
      } catch (_) {
        throw new Error(
          "Erro de resposta do servidor (HTTP " +
            response.status +
            "). Certifique-se de acessar via http://localhost:5000.",
        );
      }

      if (!response.ok) {
        throw new Error(data.error || "Erro ao realizar cadastro.");
      }
      return data;
    } catch (err) {
      if (err.message && !err.message.includes("Failed to fetch")) {
        throw err;
      }
      return {
        modo: "local",
        email: payload.email,
        name: payload.nomeCompleto,
        cpf: payload.cpf,
        dataNascimento: payload.dataNascimento,
      };
    }
  }

  async function processarFormularioValido(form) {
    if (form.dataset.tipoFormulario === "cadastro") {
      try {
        const dadosCad = obterDadosCadastro(form);
        const resultado = await cadastrarComFirebase(dadosCad);

        const usuarioSessao = {
          email: dadosCad.perfil.email,
          name: dadosCad.perfil.nomeCompleto,
          cpf: dadosCad.perfil.cpf,
          dataNascimento: dadosCad.perfil.dataNascimento,
          token: resultado.token || "",
        };

        sessionStorage.setItem(
          "farmaSUSUsuario",
          JSON.stringify(usuarioSessao),
        );
        localStorage.setItem(
          "farmasus_dados_perfil",
          JSON.stringify({
            nomeCompleto: usuarioSessao.name,
            email: usuarioSessao.email,
            cpf: usuarioSessao.cpf,
            telefone: "",
          }),
        );

        mostrarMensagem(
          form,
          "sucesso",
          "Cadastro realizado com sucesso! Redirecionando para login...",
        );
        window.setTimeout(() => {
          window.location.href = "index.html";
        }, 1500);
      } catch (erro) {
        mostrarMensagem(form, "erro", erro.message || "Erro ao cadastrar.");
      }
      return;
    }

    if (form.dataset.autenticando) return;
    form.dataset.autenticando = "true";
    limparMensagem(form);
    try {
      const creds = obterCredenciaisLogin(form);
      const resultado = await entrarComFirebase(creds, form.dataset.perfilLogin);
      const role = resultado.role || "patient";
      if (role !== form.dataset.perfilLogin) {
        throw new Error("Esta conta pertence a outro perfil. Entre pela tela de login do seu perfil.");
      }

      const usuarioSessao = {
        email: resultado.email || creds.email,
        name: resultado.name || creds.email.split("@")[0],
        role,
        cpf: resultado.cpf || "",
        telefone: resultado.telefone || "",
        dataNascimento: resultado.dataNascimento || "",
        crf: resultado.crf || "",
        unitName: resultado.unitName || "",
        token: resultado.token || "",
        demo: resultado.modo === "demo",
      };

      if (resultado.token) {
        localStorage.setItem("firebase_token", resultado.token);
      } else {
        localStorage.removeItem("firebase_token");
      }
      if (resultado.refreshToken) {
        localStorage.setItem("firebase_refresh_token", resultado.refreshToken);
      } else {
        localStorage.removeItem("firebase_refresh_token");
      }

      sessionStorage.setItem("farmaSUSUsuario", JSON.stringify(usuarioSessao));

      if (role === "patient" && (resultado.name || resultado.cpf)) {
        localStorage.setItem(
          "farmasus_dados_perfil",
          JSON.stringify({
            nomeCompleto: usuarioSessao.name,
            email: usuarioSessao.email,
            cpf: usuarioSessao.cpf,
            telefone: usuarioSessao.telefone || "",
          }),
        );
      }

      mostrarMensagem(form, "sucesso", "Você entrou com sucesso.");
      window.setTimeout(() => {
        const destino =
          { admin: "admin.html", pharmacist: "farmaceutico.html" }[role] ||
          "inicio.html";
        delete form.dataset.autenticando;
        window.location.href = destino;
      }, 900);
    } catch (erro) {
      delete form.dataset.autenticando;
      mostrarMensagem(
        form,
        "erro",
        erro.message || "E-mail ou senha incorretos.",
      );
    }
  }

  function configurarFormulario(form) {
    const fields = Array.from(form.querySelectorAll("input"));

    fields.forEach((field) => {
      field.addEventListener("input", () => {
        if (field.getAttribute("aria-invalid") === "true")
          validarCampo(field, form);
        limparMensagem(form);

        if (field.name === "senha" && form.elements.confirmarSenha) {
          const confirmation = form.elements.confirmarSenha;
          if (
            confirmation.value &&
            confirmation.getAttribute("aria-invalid") === "true"
          ) {
            validarCampo(confirmation, form);
          }
        }
      });

      field.addEventListener("blur", () => {
        if (field.value || field.getAttribute("aria-invalid") === "true") {
          validarCampo(field, form);
        }
      });
    });

    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      if (form.dataset.autenticando) return;
      limparMensagem(form);

      const result = validarFormulario(form);
      if (!result.valido) {
        mostrarMensagem(
          form,
          "erro",
          "Revise os campos indicados antes de continuar.",
        );
        result.camposInvalidos[0].focus();
        return;
      }

      await processarFormularioValido(form);
    });
  }

  function configurarMascaraCpf() {
    const cpfField = document.getElementById("cpf");
    if (!cpfField) return;

    cpfField.addEventListener("input", () => {
      cpfField.value = formatarCpf(cpfField.value);
    });
  }

  function configurarLimiteNascimento() {
    const birthDateField = document.getElementById("data-nascimento");
    if (!birthDateField) return;
    birthDateField.max = obterDataAtual();
  }

  function configurarBotoesSenha() {
    document.querySelectorAll("[data-campo-senha]").forEach((button) => {
      button.addEventListener("click", () => {
        const input = document.getElementById(button.dataset.campoSenha);
        const willShow = input.type === "password";
        input.type = willShow ? "text" : "password";
        button.setAttribute("aria-pressed", String(willShow));
        button.setAttribute(
          "aria-label",
          willShow ? "Ocultar senha" : "Mostrar senha",
        );
        input.focus();
      });
    });
  }

  function configurarAcessoDemonstracao() {
    const form = document.getElementById("formulario-login");
    const button = form?.querySelector("[data-acesso-demo]");
    if (!button) return;

    button.addEventListener("click", async () => {
      if (form.dataset.autenticando) return;
      const acesso = ACESSOS_DEMONSTRACAO[form.dataset.perfilLogin];

      form.elements.email.value = acesso.email;
      form.elements.senha.value = acesso.senha;
      limparErroCampo(form.elements.email);
      limparErroCampo(form.elements.senha);
      await processarFormularioValido(form);
    });
  }

  configurarAcessoDemonstracao();
  configurarMascaraCpf();
  configurarLimiteNascimento();
  document
    .querySelectorAll("form[data-tipo-formulario]")
    .forEach(configurarFormulario);
  configurarBotoesSenha();

  // API interna separada para facilitar a substituição pelos SDKs do Firebase.
  window.FarmaSUSAutenticacao = {
    obterCredenciaisLogin,
    obterDadosCadastro,
    entrarComFirebase,
    cadastrarComFirebase,
  };
})();
