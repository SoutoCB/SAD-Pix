import { carregaPagamentos } from "../lib/dados.js";
import { serieDiaria, modelo, detalheBacktest, resumoBacktest } from "../lib/holtwinters.js";
import { LIMITE_ATIPICO } from "../lib/clientes.js";
import { linhas, legenda, barrasDivergentes } from "../lib/graficos.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";
const num2 = (x) => x.toFixed(2).replace(".", ",");
const comSinal = (v) => (v >= 0 ? "+ " : "− ") + reais(Math.abs(v));
const curto = (iso) => iso.slice(8) + "/" + iso.slice(5, 7);

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}
function metrica(rotulo, valor, nota) {
  return el("div", { class: "metrica" }, el("span", { class: "rot" }, rotulo), el("strong", {}, valor), el("span", { class: "nota" }, nota));
}

export async function render(raiz) {
  const voltar = el("a", { class: "voltar", href: "#previsao" }, "← Voltar para a previsão semanal");
  const pagamentos = await carregaPagamentos();
  const { datas, valores } = serieDiaria(pagamentos);
  const semanas = valores.length >= 63 ? detalheBacktest(datas, valores) : [];
  if (!semanas.length) {
    raiz.append(voltar, el("p", { class: "suave" }, "São necessárias pelo menos 9 semanas de dados para mostrar o teste do modelo."));
    return;
  }
  const m = modelo(datas, valores);
  const r = resumoBacktest(semanas);
  const melhor = m.efeito.indexOf(Math.max(...m.efeito));
  const pior = m.efeito.indexOf(Math.min(...m.efeito));

  // ---- 1. a ideia ----
  const conceito = (titulo, texto, extra) => el("div", { class: "conceito" }, el("h3", {}, titulo), el("p", {}, texto), extra);
  const bIdeia = bloco("b-ideia", "A ideia em uma frase",
    "O recebimento do restaurante tem um ritmo semanal: certos dias rendem mais que outros. O Holt-Winters aprende esse ritmo e o nível recente de recebimentos, e projeta os dois para a frente.",
    el("div", { class: "conceitos" },
      conceito("Nível", `Quanto entra por dia, em média, nos dias mais recentes. Hoje o modelo estima ${reais(m.nivel)} por dia. Se as vendas sobem ou caem, o nível acompanha aos poucos.`),
      conceito("Efeito do dia da semana", `Quanto cada dia costuma ficar acima ou abaixo do nível. ${maiuscula(DIAS[melhor])}, por exemplo, fica ${reais(m.efeito[melhor])} acima; ${DIAS[pior]} fica ${reais(Math.abs(m.efeito[pior]))} abaixo.`),
      conceito("Suavização", "O modelo dá mais peso aos dias recentes e menos aos antigos. Dois números controlam o quão rápido ele esquece o passado.",
        el("p", { class: "suave" }, `Nível (α): ${num2(m.alfa)} · Dia da semana (γ): ${num2(m.gama)}`))),
    el("p", { class: "nota" }, "É a versão aditiva do Holt-Winters, sem componente de tendência: a previsão é sempre nível + efeito do dia. Os dois números acima são escolhidos pelo próprio modelo, o que melhor reproduz o histórico."));

  // ---- 2. como a previsão é montada ----
  const p = m.proximo;
  const bConta = bloco("b-conta", `Como a previsão de ${DIAS[p.dia]} (${dataBR(p.data)}) é montada`,
    "Toda previsão é uma soma de duas partes.",
    el("div", { class: "conta" },
      el("div", {}, el("span", { class: "rot" }, "Nível atual"), el("strong", {}, reais(p.nivel))),
      el("span", { class: "op" }, p.efeito >= 0 ? "+" : "−"),
      el("div", {}, el("span", { class: "rot" }, `Efeito de ${DIAS[p.dia]}`), el("strong", {}, reais(Math.abs(p.efeito)))),
      el("span", { class: "op" }, "="),
      el("div", { class: "total" }, el("span", { class: "rot" }, "Previsão"), el("strong", {}, reais(p.previsto)))),
    el("p", { class: "nota" }, "A cada dia novo, o modelo compara o que previu com o que entrou de verdade e corrige as duas partes:"),
    el("ul", { class: "regras" },
      el("li", {}, el("strong", {}, "Nível novo"), " = α × (valor do dia − efeito do dia) + (1 − α) × nível anterior"),
      el("li", {}, el("strong", {}, "Efeito novo"), " = γ × (valor do dia − nível novo) + (1 − γ) × efeito anterior")),
    el("p", { class: "nota" }, "Para prever a semana, ele repete a soma para cada um dos 7 dias seguintes."));

  // ---- 3. efeito de cada dia ----
  const bEfeito = bloco("b-efeito", "O ritmo da semana que o modelo aprendeu",
    "Quanto cada dia costuma ficar em relação ao nível. Para a direita, rende mais; para a esquerda, rende menos.",
    barrasDivergentes(m.efeito.map((v, k) => ({ rotulo: maiuscula(DIAS[k]), valor: v, texto: comSinal(v), dica: `${maiuscula(DIAS[k])}: ${comSinal(v)} em relação ao nível` }))));

  // ---- 4. real x previsto, dia a dia ----
  const diasTeste = semanas.flatMap((w) => w.datas.map((d, k) => ({ d, real: w.real[k], prev: w.prev[k] })));
  const gDia = el("div", { class: "grafico" });
  linhas(gDia, {
    n: diasTeste.length, altura: 300, titulo: "Valor real e previsto, dia a dia",
    rotuloX: (i) => curto(diasTeste[i].d),
    series: [
      { nome: "Real", classe: "s1", area: true, valores: diasTeste.map((x) => x.real) },
      { nome: "Previsto", classe: "s2", valores: diasTeste.map((x) => x.prev) },
    ],
    dica: (i) => { const x = diasTeste[i]; return `${maiuscula(DIAS[(new Date(x.d + "T00:00:00Z").getUTCDay() + 6) % 7])}, ${dataBR(x.d)}\nReal: ${reais(x.real)}\nPrevisto: ${reais(x.prev)}`; },
  });
  const bDia = bloco("b-dia", "Real × previsto, dia a dia",
    `Todo segunda-feira o modelo vê só o passado e prevê os 7 dias seguintes. Depois comparamos com o que realmente entrou, em ${r.semanas} semanas de teste.`,
    legenda([{ nome: "Real", classe: "s1" }, { nome: "Previsto", classe: "s2" }]), gDia,
    el("p", { class: "nota" }, `Dia a dia o modelo erra bastante (erro de ${pct(r.wapeDiario)} sobre o total): o valor de um único dia depende de poucos pedidos. Por isso o painel destaca o total da semana.`));

  // ---- 5. semana: real x previsto x média ----
  const gSem = el("div", { class: "grafico" });
  linhas(gSem, {
    n: semanas.length, altura: 260, titulo: "Total semanal: real, Holt-Winters e média simples",
    rotuloX: (i) => curto(semanas[i].ini),
    series: [
      { nome: "Real", classe: "s1", valores: semanas.map((w) => w.totalReal) },
      { nome: "Holt-Winters", classe: "s2", valores: semanas.map((w) => w.totalPrev) },
      { nome: "Média simples", classe: "s3", tracejado: true, valores: semanas.map((w) => w.totalMedia) },
    ],
    dica: (i) => { const w = semanas[i]; return `${dataBR(w.ini)} a ${dataBR(w.fim)}\nReal: ${reais(w.totalReal)}\nHolt-Winters: ${reais(w.totalPrev)}\nMédia simples: ${reais(w.totalMedia)}`; },
  });
  const bSem = bloco("b-sem", "Total da semana: real × previsto",
    "A média simples (prever sempre a média de todos os dias anteriores) é a referência: o modelo só vale a pena se errar menos que ela.",
    legenda([{ nome: "Real", classe: "s1" }, { nome: "Holt-Winters", classe: "s2" }, { nome: "Média simples", classe: "s3", tracejado: true }]), gSem);

  const ganho = (r.erroMedia - r.erroHW) * 100;
  const bMetricas = bloco("b-metricas", "Quanto o modelo erra",
    `Erro = diferença entre previsto e real, dividida pelo real, média de ${r.semanas} semanas.`,
    el("div", { class: "metricas" },
      metrica("Holt-Winters", pct(r.erroHW), "erro médio por semana"),
      metrica("Média simples", pct(r.erroMedia), "erro médio por semana"),
      metrica("Ganho do modelo", (ganho >= 0 ? "+" : "−") + Math.abs(ganho).toFixed(1).replace(".", ",") + " pontos", ganho >= 0 ? "menos erro que a média simples" : "mais erro que a média simples"),
      metrica("Tendência de viés", comSinal(r.viesSemanal), r.viesSemanal < 0 ? "por semana, o modelo tende a prever abaixo do real" : "por semana, o modelo tende a prever acima do real")));

  // ---- 6. tabela das semanas ----
  const erroDe = (prev, real) => (real > 0 ? pct(Math.abs(prev - real) / real) : "—");
  const bTabela = bloco("b-tabela", "Semana por semana",
    "Os números por trás dos gráficos.",
    el("div", { class: "rolagem" }, tabela([{ t: "Semana" }, { t: "Real", num: true }, { t: "Holt-Winters", num: true }, { t: "Erro", num: true }, { t: "Média simples", num: true }, { t: "Erro", num: true }],
      semanas.map((w) => [`${curto(w.ini)} a ${curto(w.fim)}`, reais(w.totalReal), reais(w.totalPrev), erroDe(w.totalPrev, w.totalReal), reais(w.totalMedia), erroDe(w.totalMedia, w.totalReal)]))));

  // ---- 7. como usar ----
  const bUso = bloco("b-uso", "Como usar a previsão no dia a dia", null,
    el("ul", { class: "regras largo" },
      el("li", {}, el("strong", {}, "Olhe o total da semana, não cada dia. "), `O erro diário é alto; o semanal é de cerca de ${pct(r.erroHW)}.`),
      el("li", {}, el("strong", {}, "Leia como uma faixa. "), `Com esse erro, uma previsão de R$ 1.000 significa algo entre ${reais(1000 * (1 - r.erroHW))} e ${reais(1000 * (1 + r.erroHW))}.`),
      el("li", {}, el("strong", {}, "O ganho é modesto. "), `Hoje o modelo acerta ${Math.abs(ganho).toFixed(1).replace(".", ",")} ponto${Math.abs(ganho) >= 1.5 ? "s" : ""} percentual${Math.abs(ganho) >= 1.5 ? "is" : ""} a ${ganho >= 0 ? "mais" : "menos"} que a média simples. Com mais meses de dados o ritmo semanal fica mais bem definido e a previsão pode melhorar.`),
      el("li", {}, el("strong", {}, "Pagamentos acima de R$ " + LIMITE_ATIPICO + " ficam de fora. "), "Eles são raros e distorceriam o nível."),
      el("li", {}, el("strong", {}, "O aviso no painel usa este mesmo erro. "), `Quando a semana entra mais de ${pct(r.erroHW)} acima ou abaixo do previsto para ela, o painel avisa; dentro dessa faixa, é variação normal.`),
      el("li", {}, el("strong", {}, "O modelo não conhece o calendário. "), "Feriados, eventos e promoções não entram na conta; some a sua experiência à previsão.")));

  raiz.append(voltar, el("div", { class: "painel-grade" }, bIdeia, bConta, bEfeito, bDia, bSem, bMetricas, bTabela, bUso));
}
