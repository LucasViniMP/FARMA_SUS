(function () {
  "use strict";

  const { hostname, port, pathname } = window.location;
  const local = hostname === "localhost" || hostname === "127.0.0.1";
  if (!local || !/^55\d{2}$/.test(port)) return;

  const pagina = pathname.split("/").pop() || "index.html";
  const entradas = [
    "index.html", "cadastro.html", "login-admin.html", "login-farmaceutico.html",
    "admin.html", "farmaceutico.html",
  ];
  if (!entradas.includes(pagina)) return;

  window.location.replace(new URL(pagina, "http://localhost:5000").href);
})();
