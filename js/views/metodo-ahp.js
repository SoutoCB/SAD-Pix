import { supabase } from "../supabase.js";
import { carregaPagamentos, carregaJulgamentos, ultimaData } from "../lib/dados.js";
import { perfilClientes, ehSumido, MULT_SUMIDO, PISO_DIAS, MIN_DIAS_PAGOS } from "../lib/clientes.js";
import { CRITERIOS, PARES, chavePar, rotuloEscala, montaMatriz, calculaPesos, pontua } from "../lib/ahp.js";
import { legenda, listaBarras } from "../lib/graficos.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";
const n3 = (x) => x.toFixed(3).replace(".", ",");
const n2 = (x) => x.toFixed(2).replace(".", ",");
const COR = ["s1", "s2", "s3", "s4"];  // uma cor por critério, na ordem de CRITERIOS

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}
const legCrit = () => legenda(CRITERIOS.map((c, i) => ({ nome: c.nome, classe: COR[i] })));
// barra empilhada: cada pedaço é a contribuição de um critério para a nota
function pilha(partes, maxNota) {
  return el("div", { class: "pilha" }, partes.map((v, i) =>
    el("i", { class: COR[i], style: `width:${((100 * v) / maxNota).toFixed(2)}%`, title: `${CRITERIOS[i].nome}: ${n3(v)}` })));
}

export async function render(raiz) {
  const voltar = el("a", { class: "voltar", href: "#sumidos" }, "← Voltar para clientes sumidos");
  const [pagamentos, julg] = await Promise.all([carregaPagamentos(), carregaJulgamentos()]);
  if (!pagamentos.length) { raiz.append(voltar, el("p", { class: "suave" }, "Ainda não há pagamentos.")); return; }

  const ref = ultimaData(pagamentos);
  const { pesos, lambda, ci, cr } = calculaPesos(montaMatriz(julg));
  const perfis = perfilClientes(pagamentos, ref);
  const sumidos = pontua(perfis.filter(ehSumido), pesos);
  const iguais = pontua(perfis.filter(ehSumido), CRITERIOS.map(() => 1 / CRITERIOS.length));
  const posIgual = new Map(iguais.map((c, i) => [c.cliente, i + 1]));
  const A = montaMatriz(julg);

  // ---- 1. a ideia ----
  const conceito = (t, txt) => el("div", { class: "conceito" }, el("h3", {}, t), el("p", {}, txt));
  const bIdeia = bloco("b-ideia", "A ideia em uma frase",
    "Quando vários clientes sumiram, quem procurar primeiro? Cada critério (valor, frequência, ticket, tempo sumido) aponta para uma ordem diferente. O AHP combina os quatro em uma nota única, dando a cada critério o peso que o dono considera justo.",
    el("div", { class: "conceitos" },
      conceito("1. Comparar critérios", "O dono compara os critérios dois a dois: “Valor total é quanto mais importante que Frequência?”. Usa a escala de Saaty, de 1/9 a 9."),
      conceito("2. Virar pesos", "Da tabela de comparações sai o peso de cada critério (a soma dá 100%). Também sai uma checagem: os julgamentos se contradizem?"),
      conceito("3. Nota de cada cliente", "A nota é a soma, critério a critério, de: peso × a participação do cliente naquele critério. O ranking é a ordem das notas.")),
    el("p", { class: "nota" }, "Só entram no ranking clientes “sumidos”: sem pagar há mais de " + MULT_SUMIDO + "x o intervalo médio entre pagamentos (mínimo de " + PISO_DIAS + " dias) e com pelo menos " + MIN_DIAS_PAGOS + " dias de pagamento."));

  // ---- 2. matriz de comparação ----
  const ids = CRITERIOS.map((c) => c.id);
  const bMatriz = bloco("b-matriz", "A tabela de comparações",
    "Lida de linha para coluna: o número diz quanto o critério da linha é mais importante que o da coluna. Abaixo de 1, é o contrário (1/3 = a coluna é 3x mais importante).",
    el("div", { class: "rolagem" }, tabela(
      [{ t: "" }, ...CRITERIOS.map((c) => ({ t: c.nome, num: true }))],
      CRITERIOS.map((c, i) => [c.nome, ...CRITERIOS.map((_, j) => i === j ? "1" : rotuloEscala(A[i][j]))]))),
    el("p", { class: "nota" }, "Só metade da tabela é julgada por você; a outra metade é o inverso (se A é 3x B, então B é 1/3 de A). Você muda esses valores na tela de clientes sumidos."));

  // ---- 3. pesos ----
  const ordemPeso = CRITERIOS.map((c, i) => ({ c, i })).sort((a, b) => pesos[b.i] - pesos[a.i]);
  const bPesos = bloco("b-pesos", "Pesos resultantes",
    "Cada peso é a fatia da nota decidida por aquele critério.",
    listaBarras(ordemPeso.map(({ c, i }) => ({ rotulo: c.nome, valor: pesos[i], texto: pct(pesos[i]), dica: c.nome }))),
    el("p", { class: "nota" }, `O critério mais pesado é ${ordemPeso[0].c.nome} (${pct(pesos[ordemPeso[0].i])}); o menos, ${ordemPeso[3].c.nome} (${pct(pesos[ordemPeso[3].i])}). “Dias sem pagar” conta ao contrário: quem sumiu há menos tempo ainda é mais fácil de recuperar, então ganha mais pontos.`));

  // ---- 4. consistência ----
  const ok = cr < 0.1;
  const bConsist = bloco("b-consist", "Os julgamentos são coerentes?",
    "Se você diz que A é mais importante que B, B mais que C, e C mais que A, há contradição. A razão de consistência (RC) mede isso.",
    el("div", { class: "metricas" },
      el("div", { class: "metrica" }, el("span", { class: "rot" }, "Razão de consistência"), el("strong", { class: ok ? "ok" : "erro" }, n3(cr)),
        el("span", { class: "nota" }, ok ? "abaixo de 0,10: aceitável" : "acima de 0,10: revise os julgamentos")),
      el("div", { class: "metrica" }, el("span", { class: "rot" }, "Autovalor máximo (λ)"), el("strong", {}, n3(lambda)), el("span", { class: "nota" }, "perfeito seria 4,000"))),
    el("p", { class: "nota" }, `RC = (λ − n) / (n − 1) / RI, com n = 4 critérios e RI = 0,90 (valor tabelado por Saaty). Aqui: (${n3(lambda)} − 4) / 3 = ${n3(ci)}, dividido por 0,90 = ${n3(cr)}.`));

  // ---- 5. exemplo de cálculo (1º do ranking) ----
  const topo = sumidos[0];
  const bExemplo = topo ? bloco("b-exemplo", `Exemplo: por que ${topo.cliente} está em 1º`,
    "Para cada critério, a participação é a fatia do cliente no total de todos os clientes sumidos. A contribuição é peso × participação.",
    el("div", { class: "rolagem" }, tabela(
      [{ t: "Critério" }, { t: "Dado do cliente", num: true }, { t: "Participação", num: true }, { t: "Peso", num: true }, { t: "Contribuição", num: true }],
      [
        ["Valor total", reais(topo.valorTotal)], ["Frequência", topo.diasPagos + " dias"],
        ["Ticket médio", reais(topo.ticketMedio)], ["Dias sem pagar", topo.diasSemPagar + " dias"],
      ].map(([nome, dado], i) => [nome, dado, pct(topo.participacao[i]), pct(pesos[i]), n3(topo.partes[i])])
        .concat([["Nota final", "", "", "100%", n3(topo.nota)]]))),
    el("p", { class: "nota" }, "Em “Dias sem pagar” a participação usa 1 ÷ dias: quanto menos dias, maior a fatia.")) : null;

  // ---- 6. ranking com composição ----
  const top = sumidos.slice(0, 10);
  const maxNota = Math.max(...top.map((c) => c.nota), 0.0001);
  const bRank = bloco("b-rank", "O que forma a nota de cada cliente",
    `Os ${top.length} primeiros do ranking em ${dataBR(ref)}. Cada cor mostra quanto um critério contribuiu.`,
    legCrit(),
    top.length ? el("div", { class: "rk" }, top.map((c, i) =>
      el("div", { class: "rk-linha" },
        el("span", { class: "rk-pos" }, i + 1), el("span", { class: "rk-nome" }, c.cliente),
        pilha(c.partes, maxNota), el("span", { class: "v" }, n3(c.nota))))) : el("p", { class: "suave" }, "Nenhum cliente sumido nesta data."));

  // ---- 7. e se os pesos fossem iguais? ----
  const bSens = bloco("b-sens", "E se todos os critérios pesassem igual?",
    "Comparação com pesos de 25% cada. Mostra o quanto o seu julgamento muda a ordem.",
    top.length ? el("div", { class: "rolagem" }, tabela(
      [{ t: "Cliente" }, { t: "Posição com seus pesos", num: true }, { t: "Posição com pesos iguais", num: true }, { t: "Diferença", num: true }],
      top.map((c, i) => { const d = posIgual.get(c.cliente) - (i + 1); return [c.cliente, i + 1, posIgual.get(c.cliente), d === 0 ? "igual" : (d > 0 ? "▼ " : "▲ ") + Math.abs(d)]; })))
      : el("p", { class: "suave" }, "Sem clientes sumidos."),
    el("p", { class: "nota" }, "▼ = o cliente cairia com pesos iguais; ▲ = subiria. Se a ordem muda pouco, o ranking é estável; se muda muito, vale refletir sobre os pesos."));

  // ---- 8. limites ----
  const bUso = bloco("b-uso", "Como usar e o que ter em mente", null,
    el("ul", { class: "regras largo" },
      el("li", {}, el("strong", {}, "O ranking é uma sugestão de ordem, não uma regra. "), "Quem você conhece pessoalmente pode merecer contato antes."),
      el("li", {}, el("strong", {}, "Os pesos são seus. "), "Outra pessoa, com outras prioridades, chegaria a outro ranking; por isso cada usuário guarda seus próprios julgamentos."),
      el("li", {}, el("strong", {}, "A nota é relativa. "), "Ela compara os sumidos entre si; 0,10 não significa nada sozinho."),
      el("li", {}, el("strong", {}, "Valores atípicos ficam de fora. "), "Pagamentos muito altos não inflam o valor total nem o ticket médio."),
      el("li", {}, el("strong", {}, "Só enxerga o que foi registrado. "), "Quem paga em dinheiro ou por outro meio pode parecer sumido sem ter sumido.")));

  raiz.append(voltar, el("div", { class: "painel-grade" }, bIdeia, bMatriz, bPesos, bConsist, bExemplo, bRank, bSens, bUso));
}
