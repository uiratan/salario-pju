// Interface do simulador. Depende de regras.js, calc.js e simular.js.

var CHAVE_STORAGE = "simulador-pju-v1";
var CHAVE_LEMBRAR = "simulador-pju-lembrar";

function mesCorrente() {
  var agora = new Date();
  return indiceParaYm(agora.getFullYear() * 12 + agora.getMonth());
}

var ESTADO_PADRAO = {
  padraoTecnico: 13,
  proximaProgressaoTecnico: "",
  aqTitulo: "1",
  aqTreinamento: "0.6",
  limitarAoTeto: true,
  funpresp: 8.5,
  dependentes: 0,
  pensaoTipo: "nenhuma",
  pensaoQuantidade: 1,
  pensaoValor: 0,
  auxilioAlimentacao: REGRAS.auxilioAlimentacao,
  descontos: [],
  descontosMes: [],
  inicio: mesCorrente(),
  posseAnalista: "2027-07",
  horizonteAnos: 15,
  extrasAtivo: true,
  mesFerias: "1",
  adiantar13: true,
  adiantamentoInicial: "",
  preset: "lei15293",
  reajustes: REGRAS.cenarios.lei15293.reajustes.slice(),
  anualPercentual: 0,
  anualAPartirDe: "2029-07",
  correcaoPrevidencia: 0,
  correcaoIr: 0,
};

var CAMPOS_SECAO = {
  cargo: ["padraoTecnico", "proximaProgressaoTecnico", "aqTitulo", "aqTreinamento", "auxilioAlimentacao"],
  descontos: ["limitarAoTeto", "funpresp", "dependentes", "pensaoTipo", "pensaoQuantidade", "pensaoValor", "descontos", "descontosMes"],
  ferias: ["extrasAtivo", "mesFerias", "adiantar13", "adiantamentoInicial"],
  reajuste: ["preset", "reajustes", "anualPercentual", "anualAPartirDe", "correcaoPrevidencia", "correcaoIr"],
  periodo: ["inicio", "horizonteAnos", "posseAnalista"],
};

var MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
var formatoMoeda = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
var form = document.getElementById("form");
var graficos = {};
var estado;
var ultimoResultado;
var visaoAnual = "curta";
var tipoFolha = "mensal";
var mesFolha = null;
var cargoFoco = "tecnico";
var ROTULO_AQ = {
  "0": "sem título",
  "1": "especialização",
  "1.5": "especialização + certificação",
  "2": "2 especializações",
  "3.5": "mestrado",
  "5": "doutorado",
};
var ROTULO_TREINO = { "0": "", "0.2": "120 h", "0.4": "240 h", "0.6": "360 h" };
var NOMES_FOLHA_CURTOS = { mensal: "mensal", "13": "13º", ferias: "férias", todas: "todas" };
var NOMES_FOLHA_NOTA = { mensal: "a folha mensal", "13": "o 13º", ferias: "as férias" };
var ORDEM_FOLHA = { mensal: 0, "13": 1, ferias: 2 };

function copiar(obj) {
  return JSON.parse(JSON.stringify(obj));
}

var ENTIDADES_HTML = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escaparHtml(texto) {
  return String(texto).replace(/[&<>"']/g, function (c) {
    return ENTIDADES_HTML[c];
  });
}

function moeda(valor) {
  return formatoMoeda.format(valor);
}

function moedaComSinal(valor) {
  return (valor > 0 ? "+" : "") + moeda(valor);
}

function rotuloMes(ym) {
  return MESES[Number(ym.slice(5, 7)) - 1] + "/" + ym.slice(0, 4);
}

function sanearLista(nome, lista) {
  return lista
    .filter(function (item) {
      return item !== null && typeof item === "object" && !Array.isArray(item);
    })
    .map(function (item) {
      var limpo = {};
      COLUNAS_LISTA[nome].forEach(function (col) {
        var valor = Object.prototype.hasOwnProperty.call(item, col.campo) ? item[col.campo] : "";
        if (col.tipo === "number") limpo[col.campo] = Number(valor) || 0;
        else if (col.tipo === "month") limpo[col.campo] = mesValido(valor) ? valor : "";
        else limpo[col.campo] = typeof valor === "string" ? valor : "";
      });
      return limpo;
    });
}

function valorValido(padrao, valor) {
  if (Array.isArray(padrao)) return Array.isArray(valor);
  if (typeof padrao === "boolean") return typeof valor === "boolean";
  return typeof valor === "string" || (typeof valor === "number" && isFinite(valor));
}

function carregarEstado() {
  var carregado = copiar(ESTADO_PADRAO);
  try {
    var salvo = lembrarDados() ? JSON.parse(localStorage.getItem(CHAVE_STORAGE)) : null;
    if (salvo && typeof salvo === "object") {
      Object.keys(ESTADO_PADRAO).forEach(function (nome) {
        if (!Object.prototype.hasOwnProperty.call(salvo, nome)) return;
        var valor = salvo[nome];
        if (!valorValido(ESTADO_PADRAO[nome], valor)) return;
        carregado[nome] = COLUNAS_LISTA[nome] ? sanearLista(nome, valor) : valor;
      });
    }
  } catch (e) {}
  carregado.inicio = mesCorrente();
  return carregado;
}

function lembrarDados() {
  try {
    return localStorage.getItem(CHAVE_LEMBRAR) !== "0";
  } catch (e) {
    return false;
  }
}

function definirLembrarDados(lembrar) {
  try {
    if (lembrar) localStorage.removeItem(CHAVE_LEMBRAR);
    else localStorage.setItem(CHAVE_LEMBRAR, "0");
  } catch (e) {}
}

function apagarDadosSalvos() {
  try {
    localStorage.removeItem(CHAVE_STORAGE);
  } catch (e) {}
}

function salvarEstado() {
  if (!lembrarDados()) {
    apagarDadosSalvos();
    return;
  }
  try {
    localStorage.setItem(CHAVE_STORAGE, JSON.stringify(estado));
  } catch (e) {}
}

// ---------- Formulário ----------

function campo(nome) {
  return form.elements[nome];
}

function preencherFormulario() {
  Object.keys(estado).forEach(function (nome) {
    var el = campo(nome);
    if (!el || !el.tagName) return;
    if (el.type === "checkbox") el.checked = !!estado[nome];
    else el.value = estado[nome];
  });
  document.getElementById("preset").value = estado.preset;
  renderizarLista("descontos");
  renderizarLista("descontosMes");
  renderizarLista("reajustes");
  atualizarVisibilidade();
  sincronizarBotoesMes();
}

function lerLista(nome) {
  var linhas = document.querySelectorAll("#" + nome + " .linha");
  return Array.prototype.map.call(linhas, function (linha) {
    var item = {};
    linha.querySelectorAll("[data-campo]").forEach(function (input) {
      item[input.dataset.campo] = input.type === "number" ? Number(input.value) : input.value;
    });
    return item;
  });
}

function lerFormulario() {
  Object.keys(ESTADO_PADRAO).forEach(function (nome) {
    var el = campo(nome);
    if (!el || !el.tagName) return;
    if (el.type === "checkbox") estado[nome] = el.checked;
    else if (el.type === "number") estado[nome] = el.value === "" ? "" : Number(el.value);
    else estado[nome] = el.value;
  });
  estado.descontos = lerLista("descontos");
  estado.descontosMes = lerLista("descontosMes");
  estado.reajustes = lerLista("reajustes");
}

var COLUNAS_LISTA = {
  descontos: [
    { campo: "nome", tipo: "text", rotulo: "Descrição" },
    { campo: "valor", tipo: "number", rotulo: "Valor (R$)", step: "0.01" },
    { campo: "ate", tipo: "month", rotulo: "Até", opcional: true },
  ],
  descontosMes: [
    { campo: "nome", tipo: "text", rotulo: "Descrição" },
    { campo: "valor", tipo: "number", rotulo: "Valor (R$)", step: "0.01" },
    { campo: "mes", tipo: "month", rotulo: "Mês" },
  ],
  reajustes: [
    { campo: "data", tipo: "month", rotulo: "A partir de" },
    { campo: "percentual", tipo: "number", rotulo: "%", step: "0.1" },
  ],
};

function renderizarLista(nome) {
  var container = document.getElementById(nome);
  container.innerHTML = "";
  estado[nome].forEach(function (item, indice) {
    var linha = document.createElement("div");
    linha.className = "linha";
    COLUNAS_LISTA[nome].forEach(function (col) {
      var input = document.createElement("input");
      input.type = col.tipo === "month" ? "hidden" : col.tipo;
      input.dataset.campo = col.campo;
      input.value = item[col.campo] === undefined ? "" : item[col.campo];
      linha.appendChild(input);
      if (col.tipo === "month") {
        var botao = document.createElement("button");
        botao.type = "button";
        botao.className = "campo-mes";
        botao.title = col.rotulo;
        if (col.opcional) botao.dataset.opcional = "";
        linha.appendChild(botao);
        return;
      }
      input.title = col.rotulo;
      input.placeholder = col.rotulo;
      if (col.step) input.step = col.step;
    });
    var remover = document.createElement("button");
    remover.type = "button";
    remover.className = "remover";
    remover.textContent = "×";
    remover.title = "Remover";
    remover.addEventListener("click", function () {
      lerFormulario();
      estado[nome].splice(indice, 1);
      if (nome === "reajustes") marcarPersonalizado();
      renderizarLista(nome);
      atualizar();
    });
    linha.appendChild(remover);
    container.appendChild(linha);
  });
  sincronizarBotoesMes();
}

function valorPadrao(nome) {
  return nome === "inicio" ? mesCorrente() : copiar(ESTADO_PADRAO[nome]);
}

function secaoNoPadrao(secao) {
  return CAMPOS_SECAO[secao].every(function (nome) {
    var atual = estado[nome];
    var padrao = valorPadrao(nome);
    return Array.isArray(padrao) ? JSON.stringify(atual) === JSON.stringify(padrao) : String(atual) === String(padrao);
  });
}

function atualizarBotoesRestaurar() {
  document.querySelectorAll("[data-restaurar]").forEach(function (btn) {
    btn.disabled = secaoNoPadrao(btn.dataset.restaurar);
  });
}

function marcarPersonalizado() {
  estado.preset = "personalizado";
  document.getElementById("preset").value = "personalizado";
}

function atualizarVisibilidade() {
  document.getElementById("campoProximaProgressao").hidden = Number(estado.padraoTecnico) >= PADRAO_MAXIMO;
  document.getElementById("campoPensaoQuantidade").hidden = estado.pensaoTipo !== "sm";
  document.getElementById("campoPensaoValor").hidden = estado.pensaoTipo !== "fixo";
  campo("funpresp").disabled = !estado.limitarAoTeto;
}

function montarOpcoes() {
  var selectPadrao = document.getElementById("padraoTecnico");
  for (var p = 1; p <= PADRAO_MAXIMO; p++) {
    selectPadrao.add(new Option(nomePadrao(p), p));
  }
  var preset = document.getElementById("preset");
  Object.keys(REGRAS.cenarios).forEach(function (id) {
    preset.add(new Option(REGRAS.cenarios[id].nome, id));
  });
  preset.add(new Option("Personalizado", "personalizado"));
}

// ---------- Simulação ----------

function configuracao() {
  return {
    perfil: {
      aqTitulo: Number(estado.aqTitulo),
      aqTreinamento: Number(estado.aqTreinamento),
      funpresp: estado.funpresp,
      limitarAoTeto: estado.limitarAoTeto,
      dependentes: estado.dependentes,
      pensao: { tipo: estado.pensaoTipo, quantidade: estado.pensaoQuantidade, valor: estado.pensaoValor },
      auxilioAlimentacao: estado.auxilioAlimentacao,
      descontosFixos: estado.descontos,
      descontosMes: estado.descontosMes,
    },
    cenario: {
      reajustes: estado.reajustes,
      reajusteAnual: { percentual: estado.anualPercentual, aPartirDe: estado.anualAPartirDe },
    },
    inicio: estado.inicio,
    horizonteAnos: estado.horizonteAnos,
    padraoTecnico: Number(estado.padraoTecnico),
    proximaProgressaoTecnico: estado.proximaProgressaoTecnico,
    posseAnalista: estado.posseAnalista,
    correcoes: { previdencia: estado.correcaoPrevidencia, ir: estado.correcaoIr },
    extras: {
      ativo: estado.extrasAtivo,
      mesFerias: Number(estado.mesFerias),
      adiantar13: estado.adiantar13,
      adiantamentoInicial: estado.adiantamentoInicial,
      redutorFerias: false,
      pensaoExtras: false,
    },
  };
}

function mesValido(ym) {
  return /^\d{4}-\d{2}$/.test(ym || "");
}

var temporizador;
function atualizar() {
  clearTimeout(temporizador);
  temporizador = setTimeout(function () {
    lerFormulario();
    salvarEstado();
    atualizarVisibilidade();
    atualizarResumos();
    atualizarBotoesRestaurar();
    if (!mesValido(estado.inicio) || !(estado.horizonteAnos > 0)) return;
    if (estado.posseAnalista && !mesValido(estado.posseAnalista)) return;
    ultimoResultado = simular(configuracao());
    renderizarResultados(ultimoResultado);
  }, 150);
}

// ---------- Resultados ----------

function card(titulo, valor, detalhe, classe) {
  return (
    '<div class="card ' + (classe || "") + '"><span>' + titulo + "</span><strong>" + valor + "</strong>" +
    (detalhe ? "<small>" + detalhe + "</small>" : "") + "</div>"
  );
}

function renderizarCards(meses) {
  var primeiro = meses[0];
  var ultimo = meses[meses.length - 1];
  var posse = meses.filter(function (m) { return m.empossado; })[0];
  var topo = meses.filter(function (m) { return m.empossado && m.analista.padrao === PADRAO_MAXIMO; })[0];
  var html = card(
    "Líquido TJTI em " + rotuloMes(primeiro.ym),
    "R$ " + moeda(primeiro.tecnico.liquido),
    nomePadrao(primeiro.tecnico.padrao) + ", bruto R$ " + moeda(primeiro.tecnico.bruto)
  );
  if (posse) {
    html += card(
      "Líquido AJTI na posse (" + rotuloMes(posse.ym) + ")",
      "R$ " + moeda(posse.analista.liquido),
      moedaComSinal(posse.diferencaMensal) + " por mês em relação ao TJTI",
      posse.diferencaMensal >= 0 ? "positivo" : "negativo"
    );
  } else {
    html += card("Posse em AJTI", "fora do horizonte", "Ajuste a data de posse ou o horizonte");
  }
  html += card(
    "Diferença mensal em " + rotuloMes(ultimo.ym),
    moedaComSinal(ultimo.diferencaMensal),
    "TJTI " + nomePadrao(ultimo.tecnico.padrao) + " R$ " + moeda(ultimo.tecnico.liquido) +
      " x AJTI " + nomePadrao(ultimo.analista.padrao) + " R$ " + moeda(ultimo.analista.liquido),
    ultimo.diferencaMensal >= 0 ? "positivo" : "negativo"
  );
  html += card(
    "Ganho líquido acumulado",
    "R$ " + moeda(ultimo.acumulado),
    "da posse até " + rotuloMes(ultimo.ym) + (estado.extrasAtivo ? ", com 13º e férias" : "") + (topo ? "; AJTI chega ao C13 em " + rotuloMes(topo.ym) : ""),
    ultimo.acumulado >= 0 ? "positivo" : "negativo"
  );
  document.getElementById("cards").innerHTML = html;
}

function renderizarAnual(resumo) {
  var cargo = cargoFoco;
  var sufixo = cargo === "analista" ? "Analista" : "Tecnico";
  var cab =
    "<thead><tr><th rowspan='2'>Ano</th><th colspan='4'>Folha mensal (último mês)</th><th rowspan='2'>13º + férias</th><th rowspan='2'>Líquido no ano</th></tr>" +
    "<tr><th>Padrão</th><th>Bruto</th><th>Descontos</th><th>Líquido</th></tr></thead>";
  var corpo = resumo
    .map(function (l) {
      var f = l.ultimo[cargo];
      var padrao = nomePadrao(f.padrao);
      if (cargo === "analista" && !l.ultimo.empossado) padrao += " <small>(TJTI)</small>";
      return (
        "<tr data-ym='" + l.ultimo.ym + "' title='Abrir o contracheque de " + rotuloMes(l.ultimo.ym) + "'>" +
        "<td>" + l.ano + (l.meses < 12 ? " <small>(" + l.meses + " m)</small>" : "") + "</td>" +
        "<td>" + padrao + "</td><td>" + moeda(f.bruto) + "</td><td>" + moeda(f.descontos) + "</td><td>" + moeda(f.liquido) + "</td>" +
        "<td>" + moeda(l["extras" + sufixo]) + "</td><td>" + moeda(l["liquido" + sufixo]) + "</td></tr>"
      );
    })
    .join("");
  document.getElementById("tabelaAnual").innerHTML = cab + "<tbody>" + corpo + "</tbody>";
}

function renderizarComparacao(resumo) {
  var completa = visaoAnual === "completa";
  document.getElementById("dicaComparacao").textContent = completa
    ? "Bruto, descontos e líquido do salário do último mês de cada ano. 13º + férias e líquido no ano somam o ano inteiro."
    : "Líquido do salário no último mês de cada ano. O acumulado soma o ganho da posse até esse mês.";
  var cab = completa
    ? "<thead><tr><th rowspan='2'>Ano</th><th colspan='4'>TJTI (último mês)</th><th colspan='4'>AJTI (último mês)</th>" +
      "<th rowspan='2'>Dif. mensal</th><th colspan='2'>13º + férias</th><th colspan='2'>Líquido no ano</th><th rowspan='2'>Dif. no ano</th><th rowspan='2'>Acumulado</th></tr>" +
      "<tr><th>Padrão</th><th>Bruto</th><th>Descontos</th><th>Líquido</th><th>Padrão</th><th>Bruto</th><th>Descontos</th><th>Líquido</th>" +
      "<th>TJTI</th><th>AJTI</th><th>TJTI</th><th>AJTI</th></tr></thead>"
    : "<thead><tr><th>Ano</th><th>TJTI</th><th>Líquido TJTI</th><th>AJTI</th><th>Líquido AJTI</th><th>Dif. mensal</th><th>Acumulado</th></tr></thead>";
  var corpo = resumo
    .map(function (l) {
      var t = l.ultimo.tecnico;
      var a = l.ultimo.analista;
      var rotuloAnalista = l.ultimo.empossado ? nomePadrao(a.padrao) : "—";
      var ano = l.ano + (l.meses < 12 ? " <small>(" + l.meses + " m)</small>" : "");
      if (!completa) {
        return (
          "<tr><td>" + ano + "</td><td>" + nomePadrao(t.padrao) + "</td><td>" + moeda(t.liquido) + "</td>" +
          "<td>" + rotuloAnalista + "</td><td>" + moeda(a.liquido) + "</td>" +
          "<td class='" + classeSinal(l.ultimo.diferencaMensal) + "'>" + moedaComSinal(l.ultimo.diferencaMensal) + "</td>" +
          "<td class='" + classeSinal(l.acumulado) + "'>" + moedaComSinal(l.acumulado) + "</td></tr>"
        );
      }
      return (
        "<tr><td>" + ano + "</td>" +
        "<td>" + nomePadrao(t.padrao) + "</td><td>" + moeda(t.bruto) + "</td><td>" + moeda(t.descontos) + "</td><td>" + moeda(t.liquido) + "</td>" +
        "<td>" + rotuloAnalista + "</td><td>" + moeda(a.bruto) + "</td><td>" + moeda(a.descontos) + "</td><td>" + moeda(a.liquido) + "</td>" +
        "<td class='" + classeSinal(l.ultimo.diferencaMensal) + "'>" + moedaComSinal(l.ultimo.diferencaMensal) + "</td>" +
        "<td>" + moeda(l.extrasTecnico) + "</td><td>" + moeda(l.extrasAnalista) + "</td>" +
        "<td>" + moeda(l.liquidoTecnico) + "</td><td>" + moeda(l.liquidoAnalista) + "</td>" +
        "<td class='" + classeSinal(l.diferenca) + "'>" + moedaComSinal(l.diferenca) + "</td>" +
        "<td class='" + classeSinal(l.acumulado) + "'>" + moedaComSinal(l.acumulado) + "</td></tr>"
      );
    })
    .join("");
  document.getElementById("tabelaComparacao").innerHTML = cab + "<tbody>" + corpo + "</tbody>";
}

function classeSinal(valor) {
  return valor > 0 ? "positivo" : valor < 0 ? "negativo" : "";
}

function opcoesGrafico(titulo) {
  return {
    responsive: true,
    maintainAspectRatio: false,
    interaction: { mode: "index", intersect: false },
    elements: { point: { radius: 0 } },
    plugins: {
      title: { display: true, text: titulo },
      tooltip: {
        callbacks: {
          label: function (ctx) {
            return ctx.dataset.label + ": R$ " + moeda(ctx.parsed.y);
          },
        },
      },
    },
    scales: {
      x: { ticks: { maxTicksLimit: 16 } },
      y: {
        ticks: {
          callback: function (valor) {
            return "R$ " + formatoMoeda.format(valor).replace(/,00$/, "");
          },
        },
      },
    },
  };
}

function desenharGrafico(id, titulo, labels, datasets) {
  if (graficos[id]) {
    graficos[id].data.labels = labels;
    graficos[id].data.datasets = datasets;
    graficos[id].update("none");
    return;
  }
  graficos[id] = new Chart(document.getElementById(id), {
    type: "line",
    data: { labels: labels, datasets: datasets },
    options: opcoesGrafico(titulo),
  });
}

function renderizarGraficos(meses) {
  if (typeof Chart === "undefined") {
    document.getElementById("semGrafico").hidden = false;
    document.querySelector(".graficos").hidden = true;
    return;
  }
  var labels = meses.map(function (m) { return rotuloMes(m.ym); });
  desenharGrafico("graficoLiquido", "Líquido mensal", labels, [
    { label: "TJTI", data: meses.map(function (m) { return m.tecnico.liquido; }), borderColor: "#2f6fb0", backgroundColor: "#2f6fb0", stepped: true },
    { label: "AJTI", data: meses.map(function (m) { return m.analista.liquido; }), borderColor: "#d0782a", backgroundColor: "#d0782a", stepped: true },
  ]);
  desenharGrafico("graficoAcumulado", "Ganho líquido acumulado (AJTI − TJTI)", labels, [
    { label: "Acumulado", data: meses.map(function (m) { return m.acumulado; }), borderColor: "#2e8b57", backgroundColor: "rgba(46,139,87,0.15)", fill: true },
  ]);
}

function renderizarSeletorMes(meses) {
  var select = document.getElementById("mesDetalhe");
  var anterior = select.value;
  select.innerHTML = "";
  meses.forEach(function (m) {
    var extras = m.folhas.tecnico
      .filter(function (f) { return f.tipo !== "mensal"; })
      .map(function (f) { return f.tipo === "13" ? "13º" : "férias"; });
    select.add(new Option(rotuloMes(m.ym) + (extras.length ? " (+ " + extras.join(" e ") + ")" : ""), m.ym));
  });
  var existe = meses.some(function (m) { return m.ym === anterior; });
  select.value = existe ? anterior : meses[0].ym;
}

function mesSelecionado() {
  if (!ultimoResultado) return null;
  var ym = document.getElementById("mesDetalhe").value;
  return ultimoResultado.meses.filter(function (x) { return x.ym === ym; })[0] || null;
}

function cargoNoMes(m) {
  return cargoFoco === "analista" && m.empossado ? "analista" : "tecnico";
}

function temPosse() {
  return !!ultimoResultado && ultimoResultado.meses.some(function (m) { return m.empossado; });
}

function atualizarBotoesCargo() {
  var posse = temPosse();
  if (!posse) cargoFoco = "tecnico";
  document.querySelectorAll("[data-cargo]").forEach(function (btn) {
    var bloqueado = btn.dataset.cargo === "analista" && !posse;
    btn.disabled = bloqueado;
    btn.title = bloqueado ? "Informe a posse em AJTI em \"Período e posse em AJTI\"" : "";
    btn.setAttribute("aria-pressed", btn.dataset.cargo === cargoFoco ? "true" : "false");
  });
}

function irParaMes(passo) {
  var select = document.getElementById("mesDetalhe");
  var indice = select.selectedIndex + passo;
  if (indice < 0 || indice >= select.options.length) return;
  select.selectedIndex = indice;
  renderizarDetalhe();
}

var NOMES_FOLHA = { mensal: "Folha mensal", "13": "Folha do 13º", ferias: "Folha de férias" };

function contrachequeHtml(cargo, folha, ym) {
  var linhas = function (lista) {
    return lista
      .map(function (r) {
        return "<tr><td>" + escaparHtml(r.rubrica) + "</td><td>" + moeda(r.valor) + "</td></tr>";
      })
      .join("");
  };
  return (
    "<div class='contracheque'><h3>" + REGRAS.nomesCargo[cargo] + " " + nomePadrao(folha.padrao) +
    " <span>" + NOMES_FOLHA[folha.tipo] + " de " + rotuloMes(ym) + "</span></h3><table>" +
    "<tr class='grupo'><th colspan='2'>Créditos</th></tr>" + linhas(folha.creditos) +
    "<tr class='grupo'><th colspan='2'>Débitos</th></tr>" + linhas(folha.debitos) +
    "<tr class='total'><td>Bruto</td><td>" + moeda(folha.bruto) + "</td></tr>" +
    "<tr class='total'><td>Descontos</td><td>" + moeda(folha.descontos) + "</td></tr>" +
    "<tr class='total liquido'><td>Líquido</td><td>" + moeda(folha.liquido) + "</td></tr></table></div>"
  );
}

function numero(rotulo, valor, classe) {
  return "<div class='numero " + (classe || "") + "'><span>" + rotulo + "</span><strong>R$ " + moeda(valor) + "</strong></div>";
}

function composicaoHtml(folha) {
  if (!(folha.bruto > 0)) return "";
  var itens = folha.debitos
    .filter(function (r) { return r.valor > 0; })
    .map(function (r) { return { nome: r.rubrica, valor: r.valor, classe: "" }; });
  itens.push({ nome: "Líquido", valor: folha.liquido, classe: "liquido" });
  return (
    "<h4>Para onde vai o bruto</h4>" +
    itens
      .map(function (i) {
        var pct = Math.max(0, (i.valor / folha.bruto) * 100);
        return (
          "<div class='barra-item " + i.classe + "'><div class='barra-rotulo'><span>" + escaparHtml(i.nome) + "</span><span>" +
          pct.toFixed(1).replace(".", ",") + "%</span></div><div class='barra'><div data-largura='" + Math.min(100, pct) + "'></div></div></div>"
        );
      })
      .join("")
  );
}

function folhasOrdenadas(folhas) {
  return folhas.slice().sort(function (a, b) {
    return ORDEM_FOLHA[a.tipo] - ORDEM_FOLHA[b.tipo];
  });
}

function somarFolhas(folhas) {
  return folhas.reduce(
    function (soma, f) {
      return {
        bruto: arred(soma.bruto + f.bruto),
        descontos: arred(soma.descontos + f.descontos),
        liquido: arred(soma.liquido + f.liquido),
      };
    },
    { bruto: 0, descontos: 0, liquido: 0 }
  );
}

function atualizarAbasFolha(tipos) {
  document.querySelectorAll("[data-folha]").forEach(function (btn) {
    var existe = btn.dataset.folha === "todas" ? tipos.length > 1 : tipos.indexOf(btn.dataset.folha) !== -1;
    btn.disabled = !existe;
    btn.title = existe
      ? ""
      : btn.dataset.folha === "todas"
        ? "Este mês tem só uma folha"
        : "Não há folha de " + NOMES_FOLHA_CURTOS[btn.dataset.folha] + " neste mês";
    btn.setAttribute("aria-pressed", btn.dataset.folha === tipoFolha ? "true" : "false");
  });
}

function renderizarDetalhe() {
  var m = mesSelecionado();
  if (!m) return;
  atualizarBotoesCargo();
  var select = document.getElementById("mesDetalhe");
  document.getElementById("mesAnterior").disabled = select.selectedIndex <= 0;
  document.getElementById("mesSeguinte").disabled = select.selectedIndex >= select.options.length - 1;

  var cargo = cargoNoMes(m);
  var folhas = folhasOrdenadas(m.folhas[cargo]);
  var tipos = folhas.map(function (f) { return f.tipo; });
  if (m.ym !== mesFolha) {
    tipoFolha = folhas.length > 1 ? "todas" : "mensal";
    mesFolha = m.ym;
  } else if (tipoFolha === "todas") {
    if (folhas.length < 2) tipoFolha = "mensal";
  } else if (tipos.indexOf(tipoFolha) === -1) {
    tipoFolha = "mensal";
  }
  atualizarAbasFolha(tipos);

  var layout = document.querySelector(".folha-layout");
  var composicao = document.getElementById("composicao");
  var notas = [];
  if (cargoFoco === "analista" && cargo === "tecnico") {
    var posse = ultimoResultado.meses.filter(function (x) { return x.empossado; })[0];
    notas.push("Antes da posse em AJTI (" + rotuloMes(posse.ym) + "), o contracheque é o de TJTI.");
  }

  if (tipoFolha === "todas") {
    var totais = somarFolhas(folhas);
    document.getElementById("numeros").innerHTML =
      numero("Bruto do mês", totais.bruto) +
      numero("Descontos do mês", totais.descontos, "negativo") +
      numero("Líquido do mês", totais.liquido, "destaque");
    document.getElementById("detalhe").innerHTML =
      "<div class='folhas-juntas'>" +
      folhas
        .map(function (f) {
          return (
            "<div class='folha-bloco'>" +
            contrachequeHtml(cargo, f, m.ym) +
            "<aside class='composicao'>" +
            composicaoHtml(f) +
            "</aside></div>"
          );
        })
        .join("") +
      "</div>";
    composicao.hidden = true;
    composicao.innerHTML = "";
    layout.classList.add("varias");
  } else {
    var folha = folhas.filter(function (f) { return f.tipo === tipoFolha; })[0];
    var numeros = numero("Bruto", folha.bruto) + numero("Descontos", folha.descontos, "negativo") + numero("Líquido", folha.liquido, "destaque");
    if (folhas.length > 1) numeros += numero("Líquido do mês (todas as folhas)", m.liquidoTotal[cargo]);
    document.getElementById("numeros").innerHTML = numeros;
    document.getElementById("detalhe").innerHTML = contrachequeHtml(cargo, folha, m.ym);
    composicao.hidden = false;
    composicao.innerHTML = composicaoHtml(folha);
    layout.classList.remove("varias");
    var outras = tipos.filter(function (t) { return t !== tipoFolha; });
    if (outras.length) {
      notas.push(
        "Este mês também tem " +
          outras.map(function (t) { return NOMES_FOLHA_NOTA[t]; }).join(" e ") +
          ": use os botões acima para ver cada folha ou todas juntas."
      );
    }
  }

  layout.querySelectorAll("[data-largura]").forEach(function (barra) {
    barra.style.width = barra.dataset.largura + "%";
  });

  var nota = document.getElementById("notaFolha");
  nota.hidden = !notas.length;
  nota.textContent = notas.join(" ");
}

function renderizarResultados(resultado) {
  atualizarBotoesCargo();
  renderizarCards(resultado.meses);
  renderizarAnual(resultado.resumoAnual);
  renderizarComparacao(resultado.resumoAnual);
  renderizarGraficos(resultado.meses);
  renderizarSeletorMes(resultado.meses);
  renderizarDetalhe();
}

// ---------- Seletor de mês ----------

var seletorMes;
var seletorBotao = null;
var seletorAno;
var seletorPosicao;

function posicaoBotao(botao) {
  var r = botao.getBoundingClientRect();
  return r.top + "," + r.left;
}

function entradaDoBotao(botao) {
  return botao.previousElementSibling;
}

function ymSeletor(mes) {
  return seletorAno + "-" + ("0" + mes).slice(-2);
}

function sincronizarBotoesMes() {
  document.querySelectorAll(".campo-mes").forEach(function (botao) {
    var valor = entradaDoBotao(botao).value;
    botao.textContent = mesValido(valor) ? rotuloMes(valor) : "—";
    botao.setAttribute("aria-haspopup", "dialog");
  });
}

function criarSeletorMes() {
  seletorMes = document.createElement("div");
  seletorMes.id = "seletorMes";
  seletorMes.hidden = true;
  seletorMes.setAttribute("role", "dialog");
  seletorMes.setAttribute("aria-label", "Escolher mês");
  seletorMes.innerHTML =
    "<div class='seletor-cabecalho'>" +
    "<button type='button' data-ano='-1' aria-label='Ano anterior'>‹</button>" +
    "<strong></strong>" +
    "<button type='button' data-ano='1' aria-label='Ano seguinte'>›</button>" +
    "</div><div class='seletor-grade'>" +
    MESES.map(function (nome, i) {
      return "<button type='button' data-mes='" + (i + 1) + "'>" + nome + "</button>";
    }).join("") +
    "</div><button type='button' class='seletor-limpar'>Limpar</button>";
  document.body.appendChild(seletorMes);

  seletorMes.addEventListener("click", function (e) {
    var alvo = e.target.closest("button");
    if (!alvo) return;
    if (alvo.dataset.ano) mudarAnoSeletor(Number(alvo.dataset.ano));
    else if (alvo.dataset.mes) escolherMes(ymSeletor(alvo.dataset.mes));
    else escolherMes("");
  });
  seletorMes.addEventListener("keydown", teclaSeletor);
  seletorMes.addEventListener("focusout", function (e) {
    if (e.relatedTarget && !seletorMes.contains(e.relatedTarget)) fecharSeletorMes(false);
  });
}

function desenharSeletor() {
  var valor = entradaDoBotao(seletorBotao).value;
  var atual = mesCorrente();
  seletorMes.querySelector("strong").textContent = seletorAno;
  seletorMes.querySelectorAll("[data-mes]").forEach(function (b) {
    var ym = ymSeletor(b.dataset.mes);
    b.classList.toggle("selecionado", ym === valor);
    b.classList.toggle("corrente", ym === atual);
    b.setAttribute("aria-pressed", ym === valor ? "true" : "false");
  });
  seletorMes.querySelector(".seletor-limpar").hidden = !("opcional" in seletorBotao.dataset);
}

function posicionarSeletor() {
  var r = seletorBotao.getBoundingClientRect();
  var altura = seletorMes.offsetHeight;
  var largura = seletorMes.offsetWidth;
  var topo = r.bottom + 4;
  if (topo + altura > window.innerHeight && r.top - altura - 4 >= 0) topo = r.top - altura - 4;
  var esquerda = Math.max(4, Math.min(r.left, window.innerWidth - largura - 4));
  seletorMes.style.top = topo + "px";
  seletorMes.style.left = esquerda + "px";
  seletorPosicao = posicaoBotao(seletorBotao);
}

function abrirSeletorMes(botao) {
  if (!seletorMes) criarSeletorMes();
  if (seletorBotao) seletorBotao.setAttribute("aria-expanded", "false");
  seletorBotao = botao;
  var valor = entradaDoBotao(botao).value;
  seletorAno = Number((mesValido(valor) ? valor : mesCorrente()).slice(0, 4));
  desenharSeletor();
  seletorMes.hidden = false;
  posicionarSeletor();
  botao.setAttribute("aria-expanded", "true");
  (seletorMes.querySelector("[data-mes].selecionado") ||
    seletorMes.querySelector("[data-mes].corrente") ||
    seletorMes.querySelector("[data-mes]")).focus();
}

function fecharSeletorMes(devolverFoco) {
  if (!seletorBotao) return;
  var botao = seletorBotao;
  var focoDentro = seletorMes.contains(document.activeElement);
  seletorBotao = null;
  seletorMes.hidden = true;
  botao.setAttribute("aria-expanded", "false");
  if (devolverFoco || focoDentro) botao.focus({ preventScroll: true });
}

function mudarAnoSeletor(delta) {
  seletorAno += delta;
  desenharSeletor();
}

function escolherMes(valor) {
  var entrada = entradaDoBotao(seletorBotao);
  entrada.value = valor;
  fecharSeletorMes(true);
  sincronizarBotoesMes();
  entrada.dispatchEvent(new Event("change", { bubbles: true }));
}

function teclaSeletor(e) {
  e.stopPropagation();
  if (e.key === "Escape") {
    e.preventDefault();
    fecharSeletorMes(true);
    return;
  }
  if (e.key === "PageUp" || e.key === "PageDown") {
    e.preventDefault();
    mudarAnoSeletor(e.key === "PageUp" ? -1 : 1);
    return;
  }
  var passo = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -4, ArrowDown: 4 }[e.key];
  if (passo === undefined) return;
  e.preventDefault();
  var meses = seletorMes.querySelectorAll("[data-mes]");
  var i = Array.prototype.indexOf.call(meses, document.activeElement);
  if (i < 0) {
    meses[0].focus();
    return;
  }
  i += passo;
  if (i < 0 || i > 11) {
    mudarAnoSeletor(i < 0 ? -1 : 1);
    i = (i + 12) % 12;
  }
  meses[i].focus();
}

document.addEventListener("click", function (e) {
  var botao = e.target.closest(".campo-mes");
  if (botao) {
    if (botao === seletorBotao) fecharSeletorMes(true);
    else abrirSeletorMes(botao);
    return;
  }
  if (seletorBotao && !seletorMes.contains(e.target)) fecharSeletorMes(false);
});

document.addEventListener("keydown", function (e) {
  if (e.key === "Escape" && seletorBotao) fecharSeletorMes(true);
});

document.addEventListener("scroll", function () {
  if (seletorBotao && posicaoBotao(seletorBotao) !== seletorPosicao) fecharSeletorMes(false);
}, true);

window.addEventListener("resize", function () {
  fecharSeletorMes(false);
});

// ---------- Eventos ----------

form.addEventListener("input", function (e) {
  if (e.target.closest("#reajustes")) marcarPersonalizado();
  atualizar();
});
form.addEventListener("change", function (e) {
  if (e.target.closest("#reajustes")) marcarPersonalizado();
  atualizar();
});

document.getElementById("preset").addEventListener("change", function (e) {
  if (e.target.value === "personalizado") return;
  lerFormulario();
  estado.preset = e.target.value;
  estado.reajustes = copiar(REGRAS.cenarios[e.target.value].reajustes);
  renderizarLista("reajustes");
  atualizar();
});

document.getElementById("addDesconto").addEventListener("click", function () {
  lerFormulario();
  estado.descontos.push({ nome: "", valor: 0, ate: "" });
  renderizarLista("descontos");
  atualizar();
});

document.getElementById("addDescontoMes").addEventListener("click", function () {
  lerFormulario();
  var mesAtual = document.getElementById("mesDetalhe").value;
  estado.descontosMes.push({ nome: "", valor: 0, mes: mesValido(mesAtual) ? mesAtual : mesCorrente() });
  renderizarLista("descontosMes");
  atualizar();
});

document.getElementById("addReajuste").addEventListener("click", function () {
  lerFormulario();
  estado.reajustes.push({ data: "", percentual: 0 });
  marcarPersonalizado();
  renderizarLista("reajustes");
  atualizar();
});

document.getElementById("restaurar").addEventListener("click", function () {
  estado = copiar(ESTADO_PADRAO);
  estado.inicio = mesCorrente();
  preencherFormulario();
  atualizar();
});

document.getElementById("lembrarDados").addEventListener("change", function (e) {
  e.stopPropagation();
  definirLembrarDados(e.target.checked);
  salvarEstado();
});

document.getElementById("apagarDados").addEventListener("click", function () {
  apagarDadosSalvos();
  estado = copiar(ESTADO_PADRAO);
  estado.inicio = mesCorrente();
  preencherFormulario();
  atualizar();
});

document.querySelectorAll("[data-restaurar]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    lerFormulario();
    CAMPOS_SECAO[btn.dataset.restaurar].forEach(function (nome) {
      estado[nome] = valorPadrao(nome);
    });
    preencherFormulario();
    atualizar();
  });
});

var secoes = document.querySelectorAll("details.secao");

function atualizarBotaoSecoes() {
  var todasAbertas = Array.prototype.every.call(secoes, function (s) { return s.open; });
  document.getElementById("alternarSecoes").textContent = todasAbertas ? "Recolher tudo" : "Expandir tudo";
}

document.getElementById("alternarSecoes").addEventListener("click", function () {
  var abrir = Array.prototype.some.call(secoes, function (s) { return !s.open; });
  secoes.forEach(function (s) { s.open = abrir; });
  atualizarBotaoSecoes();
});

secoes.forEach(function (s) {
  s.addEventListener("toggle", atualizarBotaoSecoes);
});

document.getElementById("mesDetalhe").addEventListener("change", renderizarDetalhe);

document.querySelectorAll("[data-aba]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    mostrarAba(btn.dataset.aba);
  });
});

document.querySelectorAll("[data-visao]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    visaoAnual = btn.dataset.visao;
    document.querySelectorAll("[data-visao]").forEach(function (outro) {
      outro.setAttribute("aria-pressed", outro === btn ? "true" : "false");
    });
    if (ultimoResultado) renderizarComparacao(ultimoResultado.resumoAnual);
  });
});

document.querySelectorAll("[data-cargo]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    if (btn.disabled) return;
    cargoFoco = btn.dataset.cargo;
    if (!ultimoResultado) return;
    renderizarAnual(ultimoResultado.resumoAnual);
    renderizarDetalhe();
  });
});

document.getElementById("mesAnterior").addEventListener("click", function () { irParaMes(-1); });
document.getElementById("mesSeguinte").addEventListener("click", function () { irParaMes(1); });

document.addEventListener("keydown", function (e) {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
  if (document.getElementById("aba-contracheque").hidden) return;
  if (e.target.closest("input, select, textarea, [contenteditable]")) return;
  e.preventDefault();
  irParaMes(e.key === "ArrowLeft" ? -1 : 1);
});

document.getElementById("tabelaAnual").addEventListener("click", function (e) {
  var linha = e.target.closest("tr[data-ym]");
  if (!linha) return;
  document.getElementById("mesDetalhe").value = linha.dataset.ym;
  mesFolha = null;
  renderizarDetalhe();
  mostrarAba("contracheque");
});

document.querySelectorAll("[data-folha]").forEach(function (btn) {
  btn.addEventListener("click", function () {
    if (btn.disabled) return;
    tipoFolha = btn.dataset.folha;
    renderizarDetalhe();
  });
});

function mostrarAba(id) {
  document.querySelectorAll("[data-aba]").forEach(function (btn) {
    var ativa = btn.dataset.aba === id;
    btn.setAttribute("aria-selected", ativa ? "true" : "false");
    document.getElementById("aba-" + btn.dataset.aba).hidden = !ativa;
  });
  if (id === "comparacao") {
    requestAnimationFrame(function () {
      Object.keys(graficos).forEach(function (k) { graficos[k].resize(); });
    });
  }
}

function textoResumo(id, texto) {
  document.getElementById(id).textContent = texto;
}

function juntarResumo(partes) {
  return partes.filter(Boolean).join(" · ");
}

function resumoReajuste() {
  var lista = estado.reajustes.filter(function (r) {
    return mesValido(r.data) || Number(r.percentual) > 0;
  });
  var partes = [];
  if (!lista.length) partes.push("sem reajuste pontual");
  else {
    var datas = lista.map(function (r) { return mesValido(r.data) ? rotuloMes(r.data) : "…"; });
    var mesmoPercentual = lista.every(function (r) { return Number(r.percentual) === Number(lista[0].percentual); });
    partes.push(
      mesmoPercentual
        ? String(lista[0].percentual).replace(".", ",") + "% em " + datas.join(" e ")
        : lista.map(function (r, i) { return String(r.percentual).replace(".", ",") + "% em " + datas[i]; }).join(", ")
    );
  }
  if (Number(estado.anualPercentual) > 0) {
    partes.push("+" + String(estado.anualPercentual).replace(".", ",") + "% ao ano");
  }
  if (Number(estado.correcaoPrevidencia) > 0 || Number(estado.correcaoIr) > 0) partes.push("parâmetros corrigidos");
  return juntarResumo(partes);
}

function atualizarResumos() {
  var treino = ROTULO_TREINO[String(estado.aqTreinamento)] || "";
  textoResumo(
    "resumoCargo",
    juntarResumo([nomePadrao(Number(estado.padraoTecnico)), ROTULO_AQ[String(estado.aqTitulo)] || "", treino])
  );
  var posse = mesValido(estado.posseAnalista) ? "posse " + rotuloMes(estado.posseAnalista) : "sem posse";
  var inicio = mesValido(estado.inicio) ? rotuloMes(estado.inicio) : "—";
  textoResumo("resumoComparacao", juntarResumo([inicio, estado.horizonteAnos + " anos", posse]));
  var descontos = [
    estado.limitarAoTeto ? "RPPS no teto" : "RPPS integral",
    estado.limitarAoTeto && Number(estado.funpresp) > 0
      ? "Funpresp " + String(estado.funpresp).replace(".", ",") + "%"
      : "sem Funpresp",
  ];
  if (Number(estado.dependentes) > 0) {
    descontos.push(estado.dependentes + (Number(estado.dependentes) === 1 ? " dependente" : " dependentes"));
  }
  if (estado.pensaoTipo === "sm") descontos.push("pensão em SM");
  else if (estado.pensaoTipo === "fixo") descontos.push("pensão fixa");
  if (estado.descontos.length) {
    descontos.push(estado.descontos.length + (estado.descontos.length === 1 ? " desconto fixo" : " descontos fixos"));
  }
  if (estado.descontosMes.length) {
    descontos.push(estado.descontosMes.length + (estado.descontosMes.length === 1 ? " desconto do mês" : " descontos do mês"));
  }
  textoResumo("resumoDescontos", juntarResumo(descontos));
  if (!estado.extrasAtivo) textoResumo("resumoFerias", "fora da simulação");
  else {
    var nomeMes = campo("mesFerias").options[campo("mesFerias").selectedIndex].text;
    textoResumo("resumoFerias", nomeMes + (estado.adiantar13 ? " · 13º adiantado" : ""));
  }
  textoResumo("resumoReajuste", resumoReajuste());
}

montarOpcoes();
document.getElementById("lembrarDados").checked = lembrarDados();
estado = carregarEstado();
preencherFormulario();
atualizarBotaoSecoes();
atualizar();
