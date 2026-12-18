// Cálculo do contracheque do PJU. Depende de REGRAS (regras.js).

function arred(valor) {
  var centavos = Number((Math.abs(valor) * 100).toFixed(6));
  return (Math.sign(valor) * Math.round(centavos)) / 100;
}

function truncar(valor) {
  return Math.floor(Number((valor * 100).toFixed(6))) / 100;
}

// Meses são representados como "AAAA-MM" ou como índice inteiro (ano * 12 + mês - 1).
function ymParaIndice(ym) {
  var partes = ym.split("-");
  return Number(partes[0]) * 12 + Number(partes[1]) - 1;
}

function indiceParaYm(indice) {
  var ano = Math.floor(indice / 12);
  var mes = (indice % 12) + 1;
  return ano + "-" + (mes < 10 ? "0" + mes : mes);
}

function anoDe(ym) {
  return Number(ym.slice(0, 4));
}

// Lista de reajustes do cenário, incluindo o reajuste anual hipotético, ordenada por data.
function expandirReajustes(cenario, ymFim) {
  var lista = (cenario.reajustes || []).filter(function (r) {
    return r.data && Number(r.percentual);
  });
  var anual = cenario.reajusteAnual;
  if (anual && Number(anual.percentual) && anual.aPartirDe) {
    var mes = anual.aPartirDe.slice(5, 7);
    for (var ano = anoDe(anual.aPartirDe); ano <= anoDe(ymFim); ano++) {
      lista.push({ data: ano + "-" + mes, percentual: Number(anual.percentual) });
    }
  }
  return lista
    .map(function (r) {
      return { data: r.data, percentual: Number(r.percentual) };
    })
    .sort(function (a, b) {
      return ymParaIndice(a.data) - ymParaIndice(b.data);
    });
}

// Aplica em cascata os reajustes vigentes até o mês, arredondando cada parcela como nos anexos da lei.
function valorReajustado(valorBase, reajustes, ym) {
  var alvo = ymParaIndice(ym);
  var valor = valorBase;
  for (var i = 0; i < reajustes.length; i++) {
    if (ymParaIndice(reajustes[i].data) > alvo) break;
    valor = arred(valor * (1 + reajustes[i].percentual / 100));
  }
  return valor;
}

function vbNaData(cargo, padrao, ym, reajustes) {
  return valorReajustado(REGRAS.vb[cargo][padrao - 1], reajustes, ym);
}

function vrNaData(ym, reajustes) {
  return REGRAS.vrPercentualCj1 * valorReajustado(REGRAS.cj1, reajustes, ym);
}

function fatorCorrecao(percentualAnual, ano, anoBase) {
  return Math.pow(1 + (Number(percentualAnual) || 0) / 100, Math.max(0, ano - anoBase));
}

function previdenciaNoAno(ano, correcaoAnual) {
  var p = REGRAS.previdencia;
  var f = fatorCorrecao(correcaoAnual, ano, p.ano);
  return {
    salarioMinimo: arred(p.salarioMinimo * f),
    tetoRgps: arred(p.tetoRgps * f),
    faixasRpps: p.faixasRpps.map(function (faixa) {
      return [faixa[0] === Infinity ? Infinity : arred(faixa[0] * f), faixa[1]];
    }),
  };
}

function irNoAno(ano, correcaoAnual) {
  var t = REGRAS.ir;
  var f = fatorCorrecao(correcaoAnual, ano, t.ano);
  return {
    faixas: t.faixas.map(function (faixa) {
      return [faixa[0] === Infinity ? Infinity : arred(faixa[0] * f), faixa[1], arred(faixa[2] * f)];
    }),
    deducaoDependente: arred(t.deducaoDependente * f),
    descontoSimplificado: arred(t.descontoSimplificado * f),
    redutor: {
      limiteIsencao: arred(t.redutor.limiteIsencao * f),
      limiteSuperior: arred(t.redutor.limiteSuperior * f),
      constante: arred(t.redutor.constante * f),
      coeficiente: t.redutor.coeficiente,
    },
  };
}

// Contribuição progressiva por faixa. A folha do PJU trunca o valor de cada faixa.
function rpps(base, previdencia, limitarAoTeto) {
  if (limitarAoTeto) base = Math.min(base, previdencia.tetoRgps);
  var total = 0;
  var piso = 0;
  for (var i = 0; i < previdencia.faixasRpps.length; i++) {
    var limite = previdencia.faixasRpps[i][0];
    if (base <= piso) break;
    total += truncar((Math.min(base, limite) - piso) * previdencia.faixasRpps[i][1]);
    piso = limite;
  }
  return arred(total);
}

// semRedutor: não aplica a redução da Lei 15.270/2025.
// semSimplificado: tributação exclusiva do 13º, que só admite deduções legais.
function impostoRenda(rendimentoTributavel, deducoesLegais, ir, opcoes) {
  opcoes = opcoes || {};
  var deducao = opcoes.semSimplificado ? deducoesLegais : Math.max(deducoesLegais, ir.descontoSimplificado);
  var base = rendimentoTributavel - deducao;
  var imposto = 0;
  for (var i = 0; i < ir.faixas.length; i++) {
    if (base <= ir.faixas[i][0]) {
      imposto = Math.max(0, base * ir.faixas[i][1] - ir.faixas[i][2]);
      break;
    }
  }
  var r = ir.redutor;
  var reducao = 0;
  if (opcoes.semRedutor) reducao = 0;
  else if (rendimentoTributavel <= r.limiteIsencao) reducao = imposto;
  else if (rendimentoTributavel <= r.limiteSuperior)
    reducao = Math.max(0, r.constante - r.coeficiente * rendimentoTributavel);
  return arred(Math.max(0, imposto - reducao));
}

function valorPensao(pensao, previdencia) {
  if (!pensao || pensao.tipo === "nenhuma") return 0;
  if (pensao.tipo === "sm") return arred(previdencia.salarioMinimo * (Number(pensao.quantidade) || 0));
  return Number(pensao.valor) || 0;
}

function somar(lista) {
  return arred(
    lista.reduce(function (soma, item) {
      return soma + item.valor;
    }, 0)
  );
}

function montarFolha(tipo, opcoes, creditos, debitos) {
  var bruto = somar(creditos);
  var descontos = somar(debitos);
  var naoZero = function (r) {
    return r.valor;
  };
  return {
    tipo: tipo,
    ym: opcoes.ym,
    cargo: opcoes.cargo,
    padrao: opcoes.padrao,
    creditos: creditos.filter(naoZero),
    debitos: debitos.filter(naoZero),
    bruto: bruto,
    descontos: descontos,
    liquido: arred(bruto - descontos),
  };
}

// Composição da remuneração do mês e parâmetros legais do ano.
// opcoes: cargo, padrao, ym, reajustes, perfil, correcoes
function remuneracao(opcoes) {
  var perfil = opcoes.perfil;
  var ano = anoDe(opcoes.ym);
  var correcoes = opcoes.correcoes || {};
  var vb = vbNaData(opcoes.cargo, opcoes.padrao, opcoes.ym, opcoes.reajustes);
  var gaj = arred(vb * REGRAS.gaj);
  var vr = vrNaData(opcoes.ym, opcoes.reajustes);
  var aqTitulo = arred(vr * (Number(perfil.aqTitulo) || 0));
  var aqTreinamento = arred(vr * (Number(perfil.aqTreinamento) || 0));
  var baseContribuicao = arred(vb + gaj + aqTitulo);
  return {
    vb: vb,
    gaj: gaj,
    aqTitulo: aqTitulo,
    aqTreinamento: aqTreinamento,
    // AQ de treinamento não integra a base de contribuição (não leva para aposentadoria)
    baseContribuicao: baseContribuicao,
    total: arred(baseContribuicao + aqTreinamento),
    previdencia: previdenciaNoAno(ano, correcoes.previdencia),
    ir: irNoAno(ano, correcoes.ir),
  };
}

function contribuicoes(baseContribuicao, perfil, previdencia) {
  return {
    rpps: rpps(baseContribuicao, previdencia, perfil.limitarAoTeto),
    funpresp: perfil.limitarAoTeto
      ? arred(Math.max(0, baseContribuicao - previdencia.tetoRgps) * (Number(perfil.funpresp) || 0) / 100)
      : 0,
  };
}

function deducaoDependentes(perfil, ir) {
  return (Number(perfil.dependentes) || 0) * ir.deducaoDependente;
}

// perfil: aqTitulo, aqTreinamento (múltiplos do VR), funpresp (%), limitarAoTeto, dependentes,
// pensao { tipo: "nenhuma" | "sm" | "fixo", quantidade, valor }, auxilioAlimentacao,
// descontosFixos [{ nome, valor, ate: "AAAA-MM" opcional }], descontosMes [{ nome, valor, mes: "AAAA-MM" }]
// correcoes: { previdencia, ir } em % ao ano sobre os parâmetros de 2026
function contracheque(opcoes) {
  var perfil = opcoes.perfil;
  var r = remuneracao(opcoes);
  var auxilio = Number(perfil.auxilioAlimentacao) || 0;
  var c = contribuicoes(r.baseContribuicao, perfil, r.previdencia);
  var pensao = valorPensao(perfil.pensao, r.previdencia);
  var deducoes = c.rpps + c.funpresp + pensao + deducaoDependentes(perfil, r.ir);
  var cIr = impostoRenda(r.total, deducoes, r.ir);

  var creditos = [
    { rubrica: "Vencimento", valor: r.vb },
    { rubrica: "GAJ", valor: r.gaj },
    { rubrica: "AQ título", valor: r.aqTitulo },
    { rubrica: "AQ treinamento", valor: r.aqTreinamento },
    { rubrica: "Auxílio-alimentação", valor: auxilio },
  ];
  var debitos = [];
  (perfil.descontosFixos || []).forEach(function (d) {
    if (d.ate && ymParaIndice(opcoes.ym) > ymParaIndice(d.ate)) return;
    debitos.push({ rubrica: d.nome || "Desconto", valor: Number(d.valor) || 0 });
  });
  (perfil.descontosMes || []).forEach(function (d) {
    if (d.mes !== opcoes.ym) return;
    debitos.push({ rubrica: d.nome || "Desconto", valor: Number(d.valor) || 0 });
  });
  debitos.push(
    { rubrica: "Contribuição RPPS", valor: c.rpps },
    { rubrica: "Funpresp-Jud", valor: c.funpresp },
    { rubrica: "Pensão alimentícia", valor: pensao },
    { rubrica: "Imposto de renda", valor: cIr }
  );
  return montarFolha("mensal", opcoes, creditos, debitos);
}

// Folha de férias, paga antes do mês de férias: 1/3 constitucional e, opcionalmente, o adiantamento do 13º.
// O 1/3 não tem RPPS nem Funpresp, e o IR é calculado em separado do salário.
// opcoes: remuneracaoFerias (total do mês das férias), ir, perfil, adiantar13, aplicarRedutor, pensao
function folhaFerias(opcoes) {
  var total = opcoes.remuneracaoFerias;
  var adiantamento = opcoes.adiantar13 ? arred(total / 2) : 0;
  var terco = arred(total / 3);
  var pensao = opcoes.pensao || 0;
  var deducoes = pensao + deducaoDependentes(opcoes.perfil, opcoes.ir);
  var cIr = impostoRenda(terco, deducoes, opcoes.ir, { semRedutor: !opcoes.aplicarRedutor });
  var folha = montarFolha(
    "ferias",
    opcoes,
    [
      { rubrica: "Adiantamento do 13º", valor: adiantamento },
      { rubrica: "Adicional 1/3 de férias", valor: terco },
    ],
    [
      { rubrica: "Pensão alimentícia", valor: pensao },
      { rubrica: "Imposto de renda - férias", valor: cIr },
    ]
  );
  folha.adiantamento13 = adiantamento;
  return folha;
}

// Folha do 13º (gratificação natalina) de dezembro, com tributação exclusiva na fonte.
// opcoes: rem (resultado de remuneracao()), perfil, adiantamentoRecebido, pensao
function folhaDecimoTerceiro(opcoes) {
  var r = opcoes.rem;
  var c = contribuicoes(r.baseContribuicao, opcoes.perfil, r.previdencia);
  var pensao = opcoes.pensao || 0;
  var deducoes = c.rpps + c.funpresp + pensao + deducaoDependentes(opcoes.perfil, r.ir);
  var cIr = impostoRenda(r.total, deducoes, r.ir, { semSimplificado: true });
  return montarFolha(
    "13",
    opcoes,
    [
      { rubrica: "Gratificação natalina", valor: r.baseContribuicao },
      { rubrica: "Gratificação natalina - AQ treinamento", valor: r.aqTreinamento },
    ],
    [
      { rubrica: "Devolução do adiantamento", valor: Number(opcoes.adiantamentoRecebido) || 0 },
      { rubrica: "Contribuição RPPS - 13º", valor: c.rpps },
      { rubrica: "Funpresp-Jud - 13º", valor: c.funpresp },
      { rubrica: "Pensão alimentícia", valor: pensao },
      { rubrica: "Imposto de renda - 13º", valor: cIr },
    ]
  );
}

function nomePadrao(padrao) {
  var classe = padrao <= 5 ? "A" : padrao <= 10 ? "B" : "C";
  return classe + padrao;
}
