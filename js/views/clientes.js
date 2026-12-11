import { carregaPagamentos, ultimaData } from "../lib/dados.js";
import { curvaABC, desde, LIMITES } from "../lib/abc.js";
import { pareto, legenda } from "../lib/graficos.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

const pct = (x, d = 1) => (x * 100).toFixed(d).replace(".", ",") + "%";
export const selo = (classe) => el("span", { class: "cls cls-" + classe, title: `Classe ${classe}` }, classe);
export const hrefCliente = (nome) => "#cliente/" + encodeURIComponent(nome);
const PERIODOS = [["Todo o período", 0], ["Últimos 180 dias", 180], ["Últimos 90 dias", 90], ["Últimos 30 dias", 30]];
const LINHAS = 25;

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}

export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  if (!pagamentos.length) { raiz.append(el("p", { class: "suave" }, "Ainda não há pagamentos.")); return; }
  const ultima = ultimaData(pagamentos);
  const periodo = el("select", {}, PERIODOS.map(([t, d]) => el("option", { value: String(d) }, t)));
  const busca = el("input", { type: "search", placeholder: "Buscar cliente…", "aria-label": "Buscar cliente" });
  const corpo = el("div");
  let mostraTodos = false;

  const desenha = () => {
    const dias = +periodo.value;
    const { lista, resumo } = curvaABC(pagamentos, dias ? desde(ultima, dias) : "");
    if (!lista.length) { corpo.replaceChildren(el("p", { class: "suave" }, "Nenhum cliente identificado neste período.")); return; }

    const tile = (k, titulo, nota) => el("div", { class: `kpi abc abc-${k}` },
      el("div", { class: "topo" }, selo(k), el("span", { class: "rot" }, titulo)),
      el("span", { class: "val" }, `${resumo[k].n} ${resumo[k].n === 1 ? "cliente" : "clientes"}`),
      el("span", { class: "nota" }, `${pct(resumo[k].pct, 0)} do valor · ${reais(resumo[k].total)}`),
      el("span", { class: "nota" }, nota));
    const tiles = el("div", { class: "kpis tres" },
      tile("A", "Os que sustentam a casa", "Juntos, até 80% do valor"),
      tile("B", "Importantes", "Do 80% ao 95%"),
      tile("C", "Ocasionais", "Os últimos 5% do valor"));

    const nA = resumo.A.n, fracA = nA / resumo.clientes;
    const g = el("div", { class: "grafico" });
    pareto(g, {
      dados: lista.map((c, i) => ({ rotulo: c.cliente, valor: c.total, acum: c.acum, classe: c.classe,
        dica: `${i + 1}º · ${c.cliente}\nClasse ${c.classe}: ${reais(c.total)} (${pct(c.pct)})\nAcumulado: ${pct(c.acum)}` })),
      titulo: "Curva ABC: valor pago por cliente e percentual acumulado",
    });
    const bGrafico = bloco("b-pareto", "Poucos clientes, grande parte do valor",
      `${nA} ${nA === 1 ? "cliente responde" : "clientes respondem"} por 80% do valor, ${pct(fracA, 0)} dos ${resumo.clientes} que pagaram${dias ? " no período" : ""}. Cada barra é um cliente, do maior para o menor; a linha é o percentual acumulado.`,
      legenda([{ nome: "Classe A", classe: "cls-A" }, { nome: "Classe B", classe: "cls-B" }, { nome: "Classe C", classe: "cls-C" }, { nome: "% acumulado do valor", classe: "s2", tracejado: false }]),
      g, el("p", { class: "nota" }, "Não inclui pagamentos sem identificação. As linhas pontilhadas marcam 80% e 95%."));

    const termo = busca.value.trim().toLowerCase();
    const visiveis = lista.map((c, i) => ({ ...c, pos: i + 1 })).filter((c) => !termo || c.cliente.toLowerCase().includes(termo));
    const recorte = mostraTodos || termo ? visiveis : visiveis.slice(0, LINHAS);
    const link = (c) => el("a", { href: hrefCliente(c.cliente) }, c.cliente);
    const bTabela = bloco("b-lista", "Todos os clientes",
      "Toque em um nome para abrir a ficha com o histórico completo.",
      el("div", { class: "filtro" }, el("label", {}, "Buscar", busca)),
      recorte.length ? tabela(
        [{ t: "#" }, { t: "Cliente" }, { t: "Classe" }, { t: "Total pago", num: true }, { t: "% do valor", num: true }, { t: "% acumulado", num: true }, { t: "Pagamentos", num: true }, { t: "Último", num: true }],
        recorte.map((c) => [c.pos, link(c), selo(c.classe), reais(c.total), pct(c.pct), pct(c.acum, 0), c.pagamentos, dataBR(c.ultimo)]))
        : el("p", { class: "suave" }, "Nenhum cliente com esse nome."),
      !termo && !mostraTodos && visiveis.length > LINHAS
        ? el("button", { type: "button", class: "secundario", onclick: () => { mostraTodos = true; desenha(); } }, `Mostrar todos (${visiveis.length})`) : null);

    corpo.replaceChildren(tiles, el("div", { class: "painel-grade" }, bGrafico, bTabela));
    // a busca perde o foco ao redesenhar; devolve
    if (termo) { const b = corpo.querySelector('input[type="search"]'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }
  };

  periodo.addEventListener("change", () => { mostraTodos = false; desenha(); });
  busca.addEventListener("input", desenha);
  raiz.append(
    el("div", { class: "filtro" }, el("label", {}, "Período", periodo), el("span", { class: "suave" }, `Dados até ${dataBR(ultima)} · classes: A até ${LIMITES.A * 100}%, B até ${LIMITES.B * 100}%, C o restante · `), el("a", { href: "#dados" }, "Revisar nomes duplicados")),
    corpo);
  desenha();
}
