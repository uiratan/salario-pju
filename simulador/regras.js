// Dados legais usados pelo simulador. Valores em R$.
var REGRAS = {
  // Lei 15.293/2025, Anexo I: vencimento básico a partir de 07/2026, padrões 1 a 13
  vigenciaTabela: "2026-07",
  vb: {
    tecnico: [
      4073.63, 4195.86, 4321.73, 4568.07, 4705.12, 4846.27, 4991.65,
      5141.40, 5434.45, 5597.51, 5765.43, 5938.39, 6116.55,
    ],
    analista: [
      6683.70, 6884.20, 7090.74, 7494.93, 7719.75, 7951.36, 8189.89,
      8435.59, 8916.43, 9183.91, 9459.43, 9743.22, 10035.51,
    ],
  },
  nomesCargo: { tecnico: "TJTI", analista: "AJTI" },

  // Lei 11.416/2006, art. 13: GAJ = 140% do VB
  gaj: 1.4,

  // Lei 15.292/2025: VR = 6,5% da CJ-1 (Lei 15.293/2025, Anexo II)
  cj1: 11870.0,
  vrPercentualCj1: 0.065,

  auxilioAlimentacao: 1860.51,

  // Portaria Interministerial MPS/MF nº 13/2026
  previdencia: {
    ano: 2026,
    salarioMinimo: 1621.0,
    tetoRgps: 8475.55,
    faixasRpps: [
      [1621.0, 0.075],
      [2902.84, 0.09],
      [4354.27, 0.12],
      [8475.55, 0.14],
      [14514.3, 0.145],
      [29028.57, 0.165],
      [56605.73, 0.19],
      [Infinity, 0.22],
    ],
  },

  // Receita Federal, tributação de 2026 (Leis 15.191/2025 e 15.270/2025)
  ir: {
    ano: 2026,
    faixas: [
      [2428.8, 0.0, 0.0],
      [2826.65, 0.075, 182.16],
      [3751.05, 0.15, 394.16],
      [4664.68, 0.225, 675.49],
      [Infinity, 0.275, 908.73],
    ],
    deducaoDependente: 189.59,
    descontoSimplificado: 607.2,
    redutor: {
      limiteIsencao: 5000.0,
      limiteSuperior: 7350.0,
      constante: 978.62,
      coeficiente: 0.133145,
    },
  },

  cenarios: {
    lei15293: {
      nome: "Lei 15.293 com veto derrubado (8% em 07/2027 e 07/2028)",
      reajustes: [
        { data: "2027-07", percentual: 8 },
        { data: "2028-07", percentual: 8 },
      ],
    },
    so2026: {
      nome: "Só a parcela de 2026 (sem 2027/2028)",
      reajustes: [],
    },
  },
};
