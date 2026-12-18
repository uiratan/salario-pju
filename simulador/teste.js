// Uso: node simulador/teste.js
var fs = require("fs");
var path = require("path");
var vm = require("vm");

["regras.js", "calc.js", "simular.js"].forEach(function (arquivo) {
  var caminho = path.join(__dirname, arquivo);
  if (fs.existsSync(caminho)) vm.runInThisContext(fs.readFileSync(caminho, "utf8"), { filename: caminho });
});

var falhas = 0;
function confere(descricao, obtido, esperado) {
  var ok = Math.abs(obtido - esperado) < 0.005;
  if (!ok) falhas++;
  console.log((ok ? "ok    " : "FALHA ") + descricao + ": " + obtido.toFixed(2) + (ok ? "" : " (esperado " + esperado.toFixed(2) + ")"));
}

// TJTI C13 com mestrado e 360 h de capacitação, sem pensão, dependentes ou consignações
var perfilReferencia = {
  aqTitulo: 3.5,
  aqTreinamento: 0.6,
  funpresp: 8.5,
  limitarAoTeto: true,
  dependentes: 0,
  pensao: { tipo: "nenhuma" },
  auxilioAlimentacao: 1860.51,
  descontosFixos: [],
};

var cc = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: perfilReferencia });
function rubrica(lista, nome) {
  return lista.filter(function (r) { return r.rubrica === nome; })[0].valor;
}

console.log("Folha mensal de 12/2026 (TJTI C13)");
confere("Vencimento", rubrica(cc.creditos, "Vencimento"), 6116.55);
confere("GAJ", rubrica(cc.creditos, "GAJ"), 8563.17);
confere("AQ título", rubrica(cc.creditos, "AQ título"), 2700.43);
confere("AQ treinamento", rubrica(cc.creditos, "AQ treinamento"), 462.93);
confere("RPPS", rubrica(cc.debitos, "Contribuição RPPS"), 988.07);
confere("Funpresp-Jud", rubrica(cc.debitos, "Funpresp-Jud"), 756.89);
confere("IR", rubrica(cc.debitos, "Imposto de renda"), 3518.25);
confere("Bruto", cc.bruto, 19703.59);
confere("Descontos", cc.descontos, 5263.21);
confere("Líquido", cc.liquido, 14440.38);

var comDeducoes = Object.assign({}, perfilReferencia, { dependentes: 2, pensao: { tipo: "fixo", valor: 1000 } });
var ccDeducoes = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: comDeducoes });
confere("IR com pensão de 1.000 e 2 dependentes", rubrica(ccDeducoes.debitos, "Imposto de renda"), 3138.98);

function valorOuZero(lista, nome) {
  var item = lista.filter(function (r) { return r.rubrica === nome; })[0];
  return item ? item.valor : 0;
}

var integral = Object.assign({}, perfilReferencia, { limitarAoTeto: false });
var ccIntegral = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: integral });
confere("RPPS integral (sem teto)", rubrica(ccIntegral.debitos, "Contribuição RPPS"), 2336.54);
confere("Funpresp sem teto", valorOuZero(ccIntegral.debitos, "Funpresp-Jud"), 0);
confere("IR com RPPS integral", rubrica(ccIntegral.debitos, "Imposto de renda"), 3355.57);

var semFunpresp = Object.assign({}, perfilReferencia, { funpresp: 0 });
var ccSemFunpresp = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: semFunpresp });
confere("RPPS no teto sem Funpresp", rubrica(ccSemFunpresp.debitos, "Contribuição RPPS"), 988.07);
confere("Funpresp com alíquota 0", valorOuZero(ccSemFunpresp.debitos, "Funpresp-Jud"), 0);
confere("IR no teto sem Funpresp", rubrica(ccSemFunpresp.debitos, "Imposto de renda"), 3726.4);

var comDescontoMes = Object.assign({}, perfilReferencia, { descontosMes: [{ nome: "Coparticipação", valor: 150, mes: "2026-12" }] });
var ccMes = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: comDescontoMes });
var ccMesAnterior = contracheque({ cargo: "tecnico", padrao: 13, ym: "2026-11", reajustes: [], perfil: comDescontoMes });
confere("Desconto do mês em 12/2026", valorOuZero(ccMes.debitos, "Coparticipação"), 150);
confere("Desconto do mês ausente em 11/2026", valorOuZero(ccMesAnterior.debitos, "Coparticipação"), 0);
confere("IR não muda com desconto do mês", rubrica(ccMes.debitos, "Imposto de renda"), 3518.25);
confere("Líquido com desconto do mês", ccMes.liquido, 14290.38);

console.log("\nFolha do 13º de 12/2026");
var opcoes13 = { cargo: "tecnico", padrao: 13, ym: "2026-12", reajustes: [], perfil: perfilReferencia };
var gn = folhaDecimoTerceiro(Object.assign({ rem: remuneracao(opcoes13), adiantamentoRecebido: 7164.29 }, opcoes13));
confere("Gratificação natalina", rubrica(gn.creditos, "Gratificação natalina"), 17380.15);
confere("GN - AQ treinamento", rubrica(gn.creditos, "Gratificação natalina - AQ treinamento"), 462.93);
confere("Devolução do adiantamento", rubrica(gn.debitos, "Devolução do adiantamento"), 7164.29);
confere("RPPS - 13º", rubrica(gn.debitos, "Contribuição RPPS - 13º"), 988.07);
confere("Funpresp - 13º", rubrica(gn.debitos, "Funpresp-Jud - 13º"), 756.89);
confere("IR - 13º", rubrica(gn.debitos, "Imposto de renda - 13º"), 3518.25);
confere("Bruto", gn.bruto, 17843.08);
confere("Descontos", gn.descontos, 12427.5);
confere("Líquido", gn.liquido, 5415.58);

console.log("\nFolha de férias de 12/2025 (férias de 01/2026, tabela antiga, sem redutor)");
var ferias = folhaFerias({
  ym: "2025-12",
  cargo: "tecnico",
  padrao: 13,
  remuneracaoFerias: 14328.58,
  ir: irNoAno(2026),
  perfil: perfilReferencia,
  adiantar13: true,
  aplicarRedutor: false,
});
confere("Adiantamento do 13º", rubrica(ferias.creditos, "Adiantamento do 13º"), 7164.29);
confere("1/3 de férias", rubrica(ferias.creditos, "Adicional 1/3 de férias"), 4776.19);
confere("IR - férias", rubrica(ferias.debitos, "Imposto de renda - férias"), 262.53);
confere("Bruto", ferias.bruto, 11940.48);
confere("Líquido", ferias.liquido, 11677.95);

console.log("\nTabela de VB (Lei 15.293/2025, 07/2026)");
confere("Técnico A1", vbNaData("tecnico", 1, "2026-07", []), 4073.63);
confere("Técnico C13", vbNaData("tecnico", 13, "2026-07", []), 6116.55);
confere("Analista A1", vbNaData("analista", 1, "2026-07", []), 6683.7);
confere("Analista C13", vbNaData("analista", 13, "2026-07", []), 10035.51);

console.log("\nReajustes em cascata (cenário Lei 15.293)");
var reajustes = expandirReajustes(REGRAS.cenarios.lei15293, "2030-12");
confere("Técnico C13 em 06/2027 (sem reajuste ainda)", vbNaData("tecnico", 13, "2027-06", reajustes), 6116.55);
confere("Técnico C13 em 07/2027", vbNaData("tecnico", 13, "2027-07", reajustes), 6605.87);
confere("Técnico C13 em 07/2028", vbNaData("tecnico", 13, "2028-07", reajustes), 7134.34);
confere("VR em 07/2028", vrNaData("2028-07", reajustes), 0.065 * 13845.17);

if (typeof simular === "function") {
  console.log("\nSimulação");
  var res = simular({
    perfil: perfilReferencia,
    cenario: REGRAS.cenarios.lei15293,
    inicio: "2026-12",
    horizonteAnos: 15,
    padraoTecnico: 13,
    posseAnalista: "2027-07",
    correcoes: {},
    extras: {
      ativo: true,
      mesFerias: 1,
      adiantar13: true,
      adiantamentoInicial: 7164.29,
      redutorFerias: true,
      pensaoExtras: false,
    },
  });
  var dez = res.meses[0];
  var tiposDez = dez.folhas.tecnico.map(function (f) { return f.tipo; }).join(",");
  console.log((tiposDez === "13,mensal,ferias" ? "ok    " : "FALHA ") + "Folhas de 12/2026: " + tiposDez);
  if (tiposDez !== "13,mensal,ferias") falhas++;
  confere("Líquido do 13º em 12/2026", dez.folhas.tecnico[0].liquido, 5415.58);
  var feriasDez = dez.folhas.tecnico[2];
  confere("Férias 01/2027: adiantamento do 13º", rubrica(feriasDez.creditos, "Adiantamento do 13º"), 8921.54);
  confere("Férias 01/2027: 1/3 de férias", rubrica(feriasDez.creditos, "Adicional 1/3 de férias"), 5947.69);
  confere("Férias 01/2027: IR com redutor", rubrica(feriasDez.debitos, "Imposto de renda - férias"), 373.19);
  var dez2027 = res.meses.filter(function (m) { return m.ym === "2027-12"; })[0];
  confere("13º de 2027 devolve o adiantamento de 12/2026", rubrica(dez2027.folhas.tecnico[0].debitos, "Devolução do adiantamento"), 8921.54);
  var estimado = simular({
    perfil: perfilReferencia,
    cenario: REGRAS.cenarios.lei15293,
    inicio: "2026-12",
    horizonteAnos: 1,
    padraoTecnico: 13,
    correcoes: {},
    extras: { ativo: true, mesFerias: 1, adiantar13: true, adiantamentoInicial: "" },
  });
  confere("Adiantamento inicial vazio: estima metade do 13º", rubrica(estimado.meses[0].folhas.tecnico[0].debitos, "Devolução do adiantamento"), 8921.54);

  var posse = res.meses.filter(function (m) { return m.ym === "2027-07"; })[0];
  confere("Padrão AJTI na posse", posse.analista.padrao, 1);
  var umAno = res.meses.filter(function (m) { return m.ym === "2028-07"; })[0];
  confere("Padrão AJTI 12 meses após a posse", umAno.analista.padrao, 2);
  var antes = res.meses[0];
  confere("Antes da posse, AJTI = TJTI", antes.analista.liquido, antes.tecnico.liquido);
  var ultimo = res.meses[res.meses.length - 1];
  confere("Padrão AJTI no fim (teto C13)", ultimo.analista.padrao, 13);
}

console.log(falhas ? "\n" + falhas + " falha(s)" : "\nTudo certo");
process.exit(falhas ? 1 : 0);
