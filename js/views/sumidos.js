import { carregaPagamentos, ultimaData } from "../lib/dados.js";
import { perfilClientes, ehSumido, isoDeDia } from "../lib/clientes.js";
import { hrefCliente } from "./clientes.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

const virgula = (n) => n.toFixed(1).replace(".", ",");
const ORDENS = {
  valor: ["Maior valor total", (a, b) => b.valorTotal - a.valorTotal],
  dias: ["Mais tempo sem pagar", (a, b) => b.diasSemPagar - a.diasSemPagar],
  vezes: ["Pagou mais vezes", (a, b) => b.diasPagos - a.diasPagos],
  ultimo: ["Último pagamento mais antigo", (a, b) => a.ultimoDia - b.ultimoDia],
};

export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  if (!pagamentos.length) { raiz.append(el("p", { class: "suave" }, "Ainda não há pagamentos.")); return; }

  const campoData = el("input", { type: "date", value: ultimaData(pagamentos) });
  const criterio = el("select", {}, el("option", { value: "normal" }, "Passou do tempo normal"), el("option", { value: "dias" }, "Sem pagar há N dias ou mais"));
  const campoDias = el("input", { type: "number", min: "1", step: "1", value: "30", inputmode: "numeric" });
  const rotDias = el("label", { hidden: "" }, "Dias sem pagar", campoDias);
  const valorMin = el("input", { type: "number", min: "0", step: "1", value: "0", inputmode: "decimal" });
  const ordem = el("select", {}, Object.entries(ORDENS).map(([k, [t]]) => el("option", { value: k }, t)));
  const busca = el("input", { type: "search", placeholder: "Nome do cliente", "aria-label": "Buscar cliente" });
  const resumo = el("p", { class: "suave", role: "status" });
  const resultado = el("div");

  function calcula() {
    rotDias.hidden = criterio.value !== "dias";
    const ref = campoData.value;
    if (!ref) return;
    const termo = busca.value.trim().toLowerCase(), minimo = Number(valorMin.value) || 0, dias = Number(campoDias.value) || 1;
    const lista = perfilClientes(pagamentos, ref)
      .filter((c) => (criterio.value === "normal" ? ehSumido(c) : c.diasSemPagar >= dias))
      .filter((c) => c.valorTotal >= minimo && (!termo || c.cliente.toLowerCase().includes(termo)))
      .sort(ORDENS[ordem.value][1]);
    resumo.textContent = `${lista.length} ${lista.length === 1 ? "cliente" : "clientes"} em ${dataBR(ref)}.`;
    resultado.replaceChildren(lista.length
      ? tabela(
        [{ t: "Cliente" }, { t: "Último pagamento" }, { t: "Dias sem pagar", num: true }, { t: "Costumava pagar a cada (dias)", num: true },
         { t: "Dias pagos", num: true }, { t: "Valor total", num: true }, { t: "Ticket médio", num: true }],
        lista.map((c) => [el("a", { href: hrefCliente(c.cliente) }, c.cliente), dataBR(isoDeDia(c.ultimoDia)), c.diasSemPagar,
          virgula(c.intervaloMedio), c.diasPagos, reais(c.valorTotal), reais(c.ticketMedio)]))
      : el("p", { class: "suave" }, "Nenhum cliente com esses filtros."));
  }

  [campoData, criterio, campoDias, valorMin, ordem, busca].forEach((c) => c.addEventListener(c === busca || c === campoDias || c === valorMin ? "input" : "change", calcula));
  raiz.append(
    el("section", { class: "cartao" },
      el("div", { class: "hist-filtros" },
        el("label", {}, "Data de referência", campoData),
        el("label", {}, "Sumido quando", criterio), rotDias,
        el("label", {}, "Valor total mínimo (R$)", valorMin),
        el("label", {}, "Ordenar por", ordem),
        el("label", {}, "Buscar", busca)),
      resumo, resultado));
  calcula();
}
