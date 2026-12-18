// Linha do tempo mensal TJTI x AJTI. Depende de calc.js.

var PADRAO_MAXIMO = 13;

// Padrão no mês, subindo um a cada 12 meses a partir da primeira progressão.
function padraoNoMes(padraoInicial, indicePrimeiraProgressao, indiceMes) {
  if (padraoInicial >= PADRAO_MAXIMO || indicePrimeiraProgressao === null || indiceMes < indicePrimeiraProgressao)
    return Math.min(padraoInicial, PADRAO_MAXIMO);
  var progressoes = 1 + Math.floor((indiceMes - indicePrimeiraProgressao) / 12);
  return Math.min(PADRAO_MAXIMO, padraoInicial + progressoes);
}

function somaLiquido(folhas) {
  return arred(
    folhas.reduce(function (soma, f) {
      return soma + f.liquido;
    }, 0)
  );
}

// Folhas de uma carreira mês a mês. estadoNoMes(indice) devolve { cargo, padrao }.
// Em dezembro sai a folha do 13º; no mês anterior às férias, a folha de férias com o adiantamento do 13º do ano das férias.
function simularCarreira(config, reajustes, estadoNoMes, inicio, total) {
  var extras = config.extras || {};
  var mesFerias = Number(extras.mesFerias) || 1;
  var anoInicio = anoDe(indiceParaYm(inicio));
  var adiantamentos = {};
  var meses = [];

  for (var i = inicio; i < inicio + total; i++) {
    var ym = indiceParaYm(i);
    var opcoes = Object.assign({ ym: ym, reajustes: reajustes, perfil: config.perfil, correcoes: config.correcoes }, estadoNoMes(i));
    var mensal = contracheque(opcoes);
    var folhas = [mensal];

    if (extras.ativo) {
      if (i % 12 === 11) {
        var ano = anoDe(ym);
        var rem = remuneracao(opcoes);
        var adiantamento = 0;
        if (ano in adiantamentos) adiantamento = adiantamentos[ano];
        else if (ano === anoInicio && extras.adiantar13)
          adiantamento = extras.adiantamentoInicial === "" || extras.adiantamentoInicial == null
            ? arred(rem.total / 2)
            : Number(extras.adiantamentoInicial) || 0;
        folhas.unshift(
          folhaDecimoTerceiro(
            Object.assign({}, opcoes, {
              rem: rem,
              adiantamentoRecebido: adiantamento,
              pensao: extras.pensaoExtras ? valorPensao(config.perfil.pensao, rem.previdencia) : 0,
            })
          )
        );
      }

      if (((i + 1) % 12) + 1 === mesFerias) {
        var opcoesFerias = Object.assign({}, opcoes, estadoNoMes(i + 1), { ym: indiceParaYm(i + 1) });
        var remFerias = remuneracao(opcoesFerias);
        var ferias = folhaFerias({
          ym: ym,
          cargo: opcoesFerias.cargo,
          padrao: opcoesFerias.padrao,
          remuneracaoFerias: remFerias.total,
          ir: irNoAno(anoDe(ym), (config.correcoes || {}).ir),
          perfil: config.perfil,
          adiantar13: extras.adiantar13,
          aplicarRedutor: extras.redutorFerias,
          pensao: extras.pensaoExtras ? valorPensao(config.perfil.pensao, remFerias.previdencia) : 0,
        });
        adiantamentos[anoDe(opcoesFerias.ym)] = ferias.adiantamento13;
        folhas.push(ferias);
      }
    }

    meses.push({ mensal: mensal, folhas: folhas, liquidoTotal: somaLiquido(folhas) });
  }
  return meses;
}

// config: perfil, cenario, inicio, horizonteAnos, padraoTecnico, proximaProgressaoTecnico, posseAnalista, correcoes,
// extras { ativo, mesFerias, adiantar13, adiantamentoInicial, redutorFerias, pensaoExtras }
function simular(config) {
  var inicio = ymParaIndice(config.inicio);
  var total = Math.max(1, Math.round(Number(config.horizonteAnos) * 12));
  var reajustes = expandirReajustes(config.cenario, indiceParaYm(inicio + total));
  var proximaTecnico = config.proximaProgressaoTecnico ? ymParaIndice(config.proximaProgressaoTecnico) : null;
  var posse = config.posseAnalista ? ymParaIndice(config.posseAnalista) : null;

  var estadoTecnico = function (i) {
    return { cargo: "tecnico", padrao: padraoNoMes(Number(config.padraoTecnico), proximaTecnico, i) };
  };
  var estadoAnalista = function (i) {
    if (posse === null || i < posse) return estadoTecnico(i);
    return { cargo: "analista", padrao: padraoNoMes(1, posse + 12, i) };
  };

  var tecnico = simularCarreira(config, reajustes, estadoTecnico, inicio, total);
  var analista = simularCarreira(config, reajustes, estadoAnalista, inicio, total);

  var meses = [];
  var acumulado = 0;
  for (var k = 0; k < total; k++) {
    var t = tecnico[k];
    var a = analista[k];
    var diferenca = arred(a.liquidoTotal - t.liquidoTotal);
    acumulado = arred(acumulado + diferenca);
    meses.push({
      ym: indiceParaYm(inicio + k),
      tecnico: t.mensal,
      analista: a.mensal,
      folhas: { tecnico: t.folhas, analista: a.folhas },
      liquidoTotal: { tecnico: t.liquidoTotal, analista: a.liquidoTotal },
      empossado: posse !== null && inicio + k >= posse,
      diferencaMensal: arred(a.mensal.liquido - t.mensal.liquido),
      diferenca: diferenca,
      acumulado: acumulado,
    });
  }
  return { meses: meses, reajustes: reajustes, resumoAnual: resumoAnual(meses) };
}

// Uma linha por ano, com o contracheque mensal do último mês simulado e as somas do ano (incluindo 13º e férias).
function resumoAnual(meses) {
  var anos = [];
  var porAno = {};
  meses.forEach(function (m) {
    var ano = anoDe(m.ym);
    if (!porAno[ano]) {
      porAno[ano] = {
        ano: ano,
        meses: 0,
        liquidoTecnico: 0,
        liquidoAnalista: 0,
        extrasTecnico: 0,
        extrasAnalista: 0,
        diferenca: 0,
      };
      anos.push(porAno[ano]);
    }
    var linha = porAno[ano];
    linha.meses++;
    linha.liquidoTecnico = arred(linha.liquidoTecnico + m.liquidoTotal.tecnico);
    linha.liquidoAnalista = arred(linha.liquidoAnalista + m.liquidoTotal.analista);
    linha.extrasTecnico = arred(linha.extrasTecnico + m.liquidoTotal.tecnico - m.tecnico.liquido);
    linha.extrasAnalista = arred(linha.extrasAnalista + m.liquidoTotal.analista - m.analista.liquido);
    linha.diferenca = arred(linha.diferenca + m.diferenca);
    linha.ultimo = m;
    linha.acumulado = m.acumulado;
  });
  return anos;
}
