(function () {
  "use strict";

  const CHAVE_TEMA = "farmaSUS_tema";
  const raiz = document.documentElement;

  function obterTemaSalvo() {
    try {
      const salvo = localStorage.getItem(CHAVE_TEMA);
      return salvo === "dark" ? "dark" : "light";
    } catch (_) {
      return "light";
    }
  }

  function aplicarTema(tema) {
    const proximo = tema === "dark" ? "dark" : "light";
    if (proximo === "dark") {
      raiz.setAttribute("data-tema", "dark");
    } else {
      raiz.removeAttribute("data-tema");
    }
    try {
      localStorage.setItem(CHAVE_TEMA, proximo);
    } catch (_) {}
    atualizarBotoes(proximo);
  }

  const ICONE_LUA =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"/></svg>';
  const ICONE_SOL =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>';

  function atualizarBotoes(tema) {
    const escuro = tema === "dark";
    document.querySelectorAll("[data-alternar-tema]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(escuro));
      btn.setAttribute(
        "aria-label",
        escuro ? "Ativar modo claro" : "Ativar modo escuro",
      );
      btn.title = escuro ? "Mudar para modo claro" : "Mudar para modo escuro";
      const texto = escuro ? "Modo claro" : "Modo escuro";
      const icone = escuro ? ICONE_SOL : ICONE_LUA;
      btn.innerHTML = icone + "<span>" + texto + "</span>";
    });
  }

  function criarBotao(classe) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = classe;
    btn.setAttribute("data-alternar-tema", "");
    btn.addEventListener("click", () => {
      const atual =
        raiz.getAttribute("data-tema") === "dark" ? "dark" : "light";
      aplicarTema(atual === "dark" ? "light" : "dark");
    });
    return btn;
  }

  function montarBotaoTema() {
    if (document.querySelector("[data-alternar-tema]")) return;

    const acoesLaterais = document.querySelector(".acoes-laterais");
    if (acoesLaterais) {
      const btn = criarBotao("botao-tema-lateral");
      const botaoSair = acoesLaterais.querySelector(".botao-sair-lateral");
      if (botaoSair) {
        acoesLaterais.insertBefore(btn, botaoSair);
      } else {
        acoesLaterais.appendChild(btn);
      }
      atualizarBotoes(obterTemaSalvo());
      return;
    }

    const cabecalho = document.querySelector(".cabecalho");
    if (cabecalho) {
      const btn = criarBotao("botao-tema-cabecalho");
      const usuarioCabecalho = cabecalho.querySelector(".usuario-cabecalho");
      if (usuarioCabecalho) {
        cabecalho.insertBefore(btn, usuarioCabecalho);
      } else {
        cabecalho.appendChild(btn);
      }
      atualizarBotoes(obterTemaSalvo());
    }
  }

  // Aplica imediatamente antes da primeira renderização para evitar flash claro.
  aplicarTema(obterTemaSalvo());

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", montarBotaoTema);
  } else {
    montarBotaoTema();
  }
})();
