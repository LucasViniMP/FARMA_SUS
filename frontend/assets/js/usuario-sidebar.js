(function () {
  "use strict";

  const menu = document.querySelector("[data-menu-cliente]");
  if (!menu) return;

  const CHAVE_SESSAO = "farmaSUSUsuario";
  const CHAVE_SAIDA = "farmaSUSClienteSaiu";
  const paginas = [
    ["inicio", "Início", '<path d="M3 11.5 12 4l9 7.5M5.5 10v10h13V10M10 20v-5h4v5"></path>'],
    ["exames", "Laudos e exames", '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8l-6-6ZM14 2v6h6M8 13h8M8 17h5"></path>'],
    ["medicamentos", "Medicamentos", '<path d="m10.5 20.5-7-7a4.95 4.95 0 0 1 7-7l7 7a4.95 4.95 0 0 1-7 7ZM7 10l7 7"></path>'],
    ["informacoes", "Informações", '<path d="M18 8a6 6 0 0 0-12 0c0 6-2.5 7-2.5 9h17c0-2-2.5-3-2.5-9M9.5 20h5"></path>'],
  ];

  function voltarAoLoginSeSaiu() {
    try {
      if (sessionStorage.getItem(CHAVE_SAIDA) && !sessionStorage.getItem(CHAVE_SESSAO)) {
        window.location.replace("index.html");
        return true;
      }
    } catch (_) {
      // A navegação segue disponível quando o navegador bloqueia o armazenamento.
    }
    return false;
  }

  if (voltarAoLoginSeSaiu()) return;
  window.addEventListener("pageshow", voltarAoLoginSeSaiu);

  const atual = menu.dataset.menuCliente;
  const links = paginas.map(([pagina, rotulo, icone]) => {
    const ativo = pagina === atual;
    return `<a class="item-menu-farmaceutico${ativo ? " ativo" : ""}" href="${pagina}.html"${ativo ? ' aria-current="page"' : ""}>
      <svg aria-hidden="true" viewBox="0 0 24 24">${icone}</svg>
      <span>${rotulo}</span>
    </a>`;
  });

  menu.innerHTML = `
    <div class="identidade-lateral">
      <a class="marca marca-lateral" href="inicio.html" aria-label="FarmaSUS - início">
        <span class="cruz-marca" aria-hidden="true"></span>
        <span>FarmaSUS</span>
      </a>
      <span class="area-lateral">Área do cliente</span>
    </div>
    <nav class="navegacao-farmaceutico" aria-label="Seções do painel">
      ${links.join("")}
    </nav>
    <div class="acoes-laterais">
      <a class="perfil-farmaceutico perfil-navegacao" href="perfil.html" aria-label="Meu perfil"${atual === "perfil" ? ' aria-current="page"' : ""}>
        <span class="avatar-farmaceutico avatar-perfil" aria-hidden="true">CL</span>
        <span class="dados-farmaceutico">
          <strong class="nome-perfil">Cliente</strong>
          <small>Meu perfil</small>
        </span>
        <svg class="icone-abrir-perfil" aria-hidden="true" viewBox="0 0 24 24">
          <path d="m9 6 6 6-6 6"></path>
        </svg>
      </a>
    </div>
  `;

  document.querySelector("[data-sair-perfil]")?.addEventListener("click", () => {
    sessionStorage.removeItem(CHAVE_SESSAO);
    sessionStorage.setItem(CHAVE_SAIDA, "true");
    localStorage.removeItem("firebase_token");
    localStorage.removeItem("firebase_refresh_token");
    window.location.replace("index.html");
  });

  try {
    const salvo = sessionStorage.getItem(CHAVE_SESSAO) || localStorage.getItem("farmasus_dados_perfil");
    const usuario = JSON.parse(salvo || "null");
    const nome = (usuario?.name || usuario?.nomeCompleto || usuario?.email?.split("@")[0] || "").trim();
    if (nome) {
      const partes = nome.split(/\s+/);
      const iniciais = partes.length > 1
        ? partes[0][0] + partes[partes.length - 1][0]
        : partes[0].slice(0, 2);
      menu.querySelector(".nome-perfil").textContent = nome;
      menu.querySelector(".avatar-perfil").textContent = iniciais.toUpperCase();
    }
  } catch (_) {
    // Mantém o perfil genérico se a sessão não puder ser lida.
  }
})();
