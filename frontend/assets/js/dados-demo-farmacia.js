(function () {
  "use strict";

  const STORAGE_KEY = "farmasus_farmaceutico_mvp_v1";
  const STORAGE_VERSION = 3;
  const PROFISSIONAL_ATUAL = "Marina Costa · CRF-PA 7842";
  const UNIDADE_DEMO = "Farmácia Municipal Centro";
  const STATUS = Object.freeze({
    PENDENTE: "Pendente",
    ANALISE: "Em análise",
    APROVADO: "Aprovado",
    VINCULADO: "Vinculado",
    LIBERADO: "Liberado",
    REPROVADO: "Reprovado",
  });

  const DADOS_INICIAIS = {
    version: STORAGE_VERSION,
    profissional: PROFISSIONAL_ATUAL,
    unidade: UNIDADE_DEMO,
    clientes: [
      {
        id: "PAC-0184",
        nome: "Ana Paula Ribeiro",
        cpf: "482.731.690-17",
        cns: "702 3050 1842 5678",
        nascimento: "1982-04-16",
        telefone: "(91) 98812-3045",
        email: "ana.ribeiro@email.com",
        endereco: "Travessa do Sol, 184, Centro, Belém - PA",
      },
      {
        id: "PAC-0261",
        nome: "Carlos Eduardo Lima",
        cpf: "731.209.480-02",
        cns: "898 0012 3901 4431",
        nascimento: "1975-09-03",
        telefone: "(91) 98104-7721",
        email: "",
        endereco: "Rua das Mangueiras, 261, Marco, Belém - PA",
      },
      {
        id: "PAC-0107",
        nome: "Francisca Souza Costa",
        cpf: "059.842.310-61",
        cns: "174 2250 6104 9810",
        nascimento: "1959-01-22",
        telefone: "(91) 98433-1058",
        email: "",
        endereco: "Passagem São Jorge, 107, Guamá, Belém - PA",
      },
    ],
    laudos: [
      {
        id: "LAU-2048",
        paciente: {
          id: "PAC-0184",
          nome: "Ana Paula Ribeiro",
          cns: "702 3050 •••• 5678",
          cpf: "***.482.***-17",
        },
        medicamento: "Losartana potássica 50 mg",
        dose: "1 comprimido por via oral uma vez ao dia",
        prescritor: "Dr. Rafael Nogueira",
        crm: "CRM-PA 18452",
        envio: "2026-11-10T08:42:00-03:00",
        validade: "2027-05-10",
        prioridade: "Alta",
        status: STATUS.PENDENTE,
        arquivo: "prescricao_hipertensao_ana_ribeiro.pdf",
        historico: [
          {
            data: "2026-11-10T08:42:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
        ],
      },
      {
        id: "LAU-2047",
        paciente: {
          id: "PAC-0261",
          nome: "Carlos Eduardo Lima",
          cns: "898 0012 •••• 4431",
          cpf: "***.731.***-02",
        },
        medicamento: "Insulina Glargina 100 UI/mL",
        dose: "24 UI por via subcutânea, uma vez ao dia",
        prescritor: "Dra. Helena Martins",
        crm: "CRM-PA 22109",
        envio: "2026-11-09T15:18:00-03:00",
        validade: "2027-02-09",
        prioridade: "Normal",
        status: STATUS.PENDENTE,
        arquivo: "prescricao_endocrino_carlos_lima.pdf",
        historico: [
          {
            data: "2026-11-09T15:18:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
        ],
      },
      {
        id: "LAU-2046",
        paciente: {
          id: "PAC-0107",
          nome: "Francisca Souza Costa",
          cns: "174 2250 •••• 9810",
          cpf: "***.059.***-61",
        },
        medicamento: "Amoxicilina 500 mg",
        dose: "1 cápsula por via oral a cada 8 horas",
        prescritor: "Dr. André Viana",
        crm: "CRM-PA 17604",
        envio: "2026-11-09T10:05:00-03:00",
        validade: "2027-03-09",
        prioridade: "Alta",
        status: STATUS.ANALISE,
        arquivo: "prescricao_amoxicilina_francisca_costa.pdf",
        historico: [
          {
            data: "2026-11-09T10:05:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-10T08:10:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
        ],
      },
      {
        id: "LAU-2045",
        paciente: {
          id: "PAC-0328",
          nome: "João Victor Mendes",
          cns: "923 7108 •••• 2024",
          cpf: "***.214.***-90",
        },
        medicamento: "Budesonida 200 mcg",
        dose: "Duas inalações a cada 12 horas",
        prescritor: "Dra. Camila Freire",
        crm: "CRM-PA 20318",
        envio: "2026-11-08T16:32:00-03:00",
        validade: "2027-02-08",
        prioridade: "Normal",
        status: STATUS.ANALISE,
        arquivo: "relatorio_pneumologia_joao_mendes.pdf",
        historico: [
          {
            data: "2026-11-08T16:32:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-09T09:24:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
        ],
      },
      {
        id: "LAU-2044",
        paciente: {
          id: "PAC-0415",
          nome: "Marta de Nazaré Silva",
          cns: "265 4099 •••• 1157",
          cpf: "***.602.***-44",
        },
        medicamento: "Metformina 850 mg",
        dose: "1 comprimido por via oral após almoço e jantar",
        prescritor: "Dr. Paulo Gama",
        crm: "CRM-PA 14573",
        envio: "2026-11-07T11:46:00-03:00",
        validade: "2027-05-07",
        prioridade: "Alta",
        status: STATUS.APROVADO,
        arquivo: "prescricao_metformina_marta_silva.pdf",
        aprovadoEm: "2026-11-10T07:55:00-03:00",
        aprovadoPor: PROFISSIONAL_ATUAL,
        historico: [
          {
            data: "2026-11-07T11:46:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-09T14:20:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
          {
            data: "2026-11-10T07:55:00-03:00",
            acao: "Laudo aprovado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Documentação e prescrição validadas.",
          },
        ],
      },
      {
        id: "LAU-2043",
        paciente: {
          id: "PAC-0029",
          nome: "Raimundo Nonato Pereira",
          cns: "610 8874 •••• 3398",
          cpf: "***.980.***-15",
        },
        medicamento: "Salbutamol 100 mcg/dose",
        dose: "Duas inalações quando necessário",
        prescritor: "Dra. Camila Freire",
        crm: "CRM-PA 20318",
        envio: "2026-11-06T09:12:00-03:00",
        validade: "2027-02-06",
        prioridade: "Normal",
        status: STATUS.VINCULADO,
        arquivo: "relatorio_asma_raimundo_pereira.pdf",
        aprovadoEm: "2026-11-08T10:30:00-03:00",
        aprovadoPor: PROFISSIONAL_ATUAL,
        vinculo: {
          medicamentoId: "MED-006",
          nome: "Salbutamol 100 mcg/dose",
          lote: "SAL26H04",
          pacienteId: "PAC-0029",
          pacienteNome: "Raimundo Nonato Pereira",
          vinculadoEm: "2026-11-09T13:40:00-03:00",
          vinculadoPor: PROFISSIONAL_ATUAL,
        },
        historico: [
          {
            data: "2026-11-06T09:12:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-07T10:08:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
          {
            data: "2026-11-08T10:30:00-03:00",
            acao: "Laudo aprovado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Documentação e prescrição validadas.",
          },
          {
            data: "2026-11-09T13:40:00-03:00",
            acao: "Medicamento vinculado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Lote SAL26H04 reservado para Raimundo Nonato Pereira.",
          },
        ],
      },
      {
        id: "LAU-2042",
        paciente: {
          id: "PAC-0196",
          nome: "Beatriz Oliveira Santos",
          cns: "845 1732 •••• 6670",
          cpf: "***.347.***-28",
        },
        medicamento: "Insulina Glargina 100 UI/mL",
        dose: "18 UI por via subcutânea à noite",
        prescritor: "Dra. Helena Martins",
        crm: "CRM-PA 22109",
        envio: "2026-11-04T14:22:00-03:00",
        validade: "2027-02-04",
        prioridade: "Normal",
        status: STATUS.LIBERADO,
        arquivo: "laudo_diabetes_beatriz_santos.pdf",
        aprovadoEm: "2026-11-05T11:30:00-03:00",
        aprovadoPor: PROFISSIONAL_ATUAL,
        vinculo: {
          medicamentoId: "MED-002",
          nome: "Insulina Glargina 100 UI/mL",
          lote: "IGL26J11",
          pacienteId: "PAC-0196",
          pacienteNome: "Beatriz Oliveira Santos",
          vinculadoEm: "2026-11-05T15:12:00-03:00",
          vinculadoPor: PROFISSIONAL_ATUAL,
        },
        liberadoEm: "2026-11-06T09:05:00-03:00",
        liberadoPor: PROFISSIONAL_ATUAL,
        historico: [
          {
            data: "2026-11-04T14:22:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-05T09:15:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
          {
            data: "2026-11-05T11:30:00-03:00",
            acao: "Laudo aprovado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Documentação e prescrição validadas.",
          },
          {
            data: "2026-11-05T15:12:00-03:00",
            acao: "Medicamento vinculado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Lote IGL26J11 reservado para Beatriz Oliveira Santos.",
          },
          {
            data: "2026-11-06T09:05:00-03:00",
            acao: "Medicamento liberado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Dispensação registrada e estoque atualizado.",
          },
        ],
      },
      {
        id: "LAU-2041",
        paciente: {
          id: "PAC-0374",
          nome: "Lucas Henrique Rocha",
          cns: "436 9510 •••• 7842",
          cpf: "***.118.***-73",
        },
        medicamento: "Omeprazol 20 mg",
        dose: "1 cápsula por via oral antes do café da manhã",
        prescritor: "Dr. Marcelo Neves",
        crm: "CRM-PA 19877",
        envio: "2026-11-03T08:38:00-03:00",
        validade: "2027-05-03",
        prioridade: "Baixa",
        status: STATUS.REPROVADO,
        arquivo: "prescricao_omeprazol_lucas_rocha.pdf",
        reprovacaoMotivo: "Prescrição sem assinatura digital válida. Solicitar novo documento ao paciente.",
        reprovadoEm: "2026-11-04T10:18:00-03:00",
        reprovadoPor: PROFISSIONAL_ATUAL,
        historico: [
          {
            data: "2026-11-03T08:38:00-03:00",
            acao: "Laudo recebido",
            responsavel: "Portal do paciente",
            detalhe: "Documento enviado para análise da unidade.",
          },
          {
            data: "2026-11-03T13:20:00-03:00",
            acao: "Análise iniciada",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Conferência de prescrição e documentos iniciada.",
          },
          {
            data: "2026-11-04T10:18:00-03:00",
            acao: "Laudo reprovado",
            responsavel: PROFISSIONAL_ATUAL,
            detalhe: "Prescrição sem assinatura digital válida. Solicitar novo documento ao paciente.",
          },
        ],
      },
    ],
    medicamentos: [
      {
        id: "MED-001",
        nome: "Losartana potássica 50 mg",
        principioAtivo: "Losartana potássica",
        apresentacao: "Comprimido",
        lote: "LOS26F18",
        quantidade: 120,
        validade: "2027-04-30",
        localizacao: "Armário 01 · Prateleira 02",
        disponivel: true,
      },
      {
        id: "MED-002",
        nome: "Insulina Glargina 100 UI/mL",
        principioAtivo: "Insulina glargina",
        apresentacao: "Caneta preenchida 3 mL",
        lote: "IGL26J11",
        quantidade: 31,
        validade: "2027-02-28",
        localizacao: "Geladeira B · Gaveta 01",
        disponivel: true,
      },
      {
        id: "MED-003",
        nome: "Amoxicilina 500 mg",
        principioAtivo: "Amoxicilina",
        apresentacao: "Cápsula",
        lote: "AMX26E07",
        quantidade: 0,
        validade: "2027-06-30",
        localizacao: "Armário 03 · Prateleira B",
        disponivel: false,
      },
      {
        id: "MED-004",
        nome: "Budesonida 200 mcg",
        principioAtivo: "Budesonida",
        apresentacao: "Cápsula para inalação",
        lote: "BUD26G22",
        quantidade: 46,
        validade: "2027-08-31",
        localizacao: "Armário 05 · Prateleira A",
        disponivel: true,
      },
      {
        id: "MED-005",
        nome: "Metformina 850 mg",
        principioAtivo: "Metformina",
        apresentacao: "Comprimido",
        lote: "MET26L09",
        quantidade: 5,
        validade: "2027-09-30",
        localizacao: "Armário 02 · Gaveta 04",
        disponivel: true,
      },
      {
        id: "MED-006",
        nome: "Salbutamol 100 mcg/dose",
        principioAtivo: "Salbutamol",
        apresentacao: "Aerossol inalatório",
        lote: "SAL26H04",
        quantidade: 12,
        validade: "2027-05-31",
        localizacao: "Armário 05 · Prateleira C",
        disponivel: true,
      },
      {
        id: "MED-007",
        nome: "Omeprazol 20 mg",
        principioAtivo: "Omeprazol",
        apresentacao: "Cápsula",
        lote: "OME26C13",
        quantidade: 0,
        validade: "2027-01-31",
        localizacao: "Geladeira A · Prateleira 04",
        disponivel: false,
      },
    ],
  };

  function copiarDados(valor) {
    return JSON.parse(JSON.stringify(valor));
  }

  function clientesDosLaudos(laudos) {
    const unicos = new Map();
    (laudos || []).forEach((laudo) => {
      const paciente = laudo?.paciente;
      if (!paciente?.id || unicos.has(paciente.id)) return;
      unicos.set(paciente.id, {
        id: paciente.id,
        nome: paciente.nome || "Cliente",
        cpf: paciente.cpf || "—",
        cns: paciente.cns || "—",
        nascimento: "",
        telefone: "",
        email: "",
        endereco: "",
      });
    });
    return Array.from(unicos.values());
  }

  function criarEstadoInicial() {
    return copiarDados(DADOS_INICIAIS);
  }

  function carregarEstado() {
    try {
      const salvo = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (
        salvo &&
        Array.isArray(salvo.laudos) &&
        Array.isArray(salvo.medicamentos)
      ) {
        salvo.version = STORAGE_VERSION;
        salvo.unidade ||= UNIDADE_DEMO;
        if (!Array.isArray(salvo.clientes)) salvo.clientes = clientesDosLaudos(salvo.laudos);
        return salvo;
      }
    } catch (_) {
      // Um estado inválido não deve impedir a abertura do painel.
    }
    return criarEstadoInicial();
  }

  function salvarEstado(estado) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(estado));
  }

  window.FarmaSUSDemoFarmacia = {
    STORAGE_KEY,
    STORAGE_VERSION,
    PROFISSIONAL_ATUAL,
    UNIDADE_DEMO,
    STATUS,
    criarEstadoInicial,
    carregarEstado,
    salvarEstado,
  };
})();
