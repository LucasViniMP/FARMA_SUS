(function () {
  "use strict";

  // Os formulários antigos da área do paciente geravam estes IDs com Date.now().
  // Os registros continuam no armazenamento local, fora das listas do portal.
  const avisoCriadoPeloPaciente = /^notice-\d+$/;
  const medicamentoCriadoPeloPaciente = /^medicamento-\d+$/;

  window.FarmaSUSDadosPaciente = {
    CHAVE_AVISOS: "farmaSUSDemoNotificationsV2",
    avisosVisiveis: (avisos) => avisos.filter(
      (aviso) => aviso && !avisoCriadoPeloPaciente.test(aviso.id),
    ),
    medicamentosVisiveis: (medicamentos) => medicamentos.filter(
      (medicamento) => medicamento && !medicamentoCriadoPeloPaciente.test(medicamento.id),
    ),
  };
})();
