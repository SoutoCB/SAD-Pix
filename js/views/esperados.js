import { carregaPagamentos, ultimaData } from "../lib/dados.js";
import { perfilClientes, esperadosNaSemana, isoDeDia, diaNum } from "../lib/clientes.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

// Regra proposta (simples): cliente com histórico que não está sumido e cujo próximo pagamento
// esperado (último pagamento + intervalo médio) cai até 6 dias depois da data de referência.
export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  if (!pagamentos.length) { raiz.append(el("p", { class: "suave" }, "Ainda não há pagamentos.")); return; }

  const campoData = el("input", { type: "date", value: ultimaData(pagamentos) });
  const resumo = el("p", { class: "suave" });
  const saida = el("div");

  function calcula() {
    const ref = campoData.value, refDia = diaNum(ref);
    const lista = esperadosNaSemana(perfilClientes(pagamentos, ref), ref);
    const total = lista.reduce((s, p) => s + p.ticketMedio, 0);
    resumo.textContent = `${lista.length} clientes devem pagar entre agora e ${dataBR(isoDeDia(refDia + 6))}, ` +
      `somando cerca de ${reais(total)} (valor típico de cada um).`;
    saida.replaceChildren(lista.length
      ? tabela([{ t: "Cliente" }, { t: "Último pagamento" }, { t: "Intervalo médio (dias)", num: true },
                { t: "Esperado para" }, { t: "Valor típico", num: true }],
        lista.map((p) => [p.cliente, dataBR(isoDeDia(p.ultimoDia)), p.intervaloMedio.toFixed(1).replace(".", ","),
          p.esperado <= refDia ? "já era esperado" : dataBR(isoDeDia(p.esperado)), reais(p.ticketMedio)]))
      : el("p", { class: "suave" }, "Nenhum pagamento esperado nesta janela."));
  }

  campoData.addEventListener("change", calcula);
  raiz.append(el("section", { class: "cartao" },
    el("h2", {}, "Pagamentos esperados na semana"),
    el("label", {}, "Data de referência (padrão: último pagamento registrado)", campoData),
    resumo, saida,
    el("p", { class: "suave" }, "Regra: próximo pagamento esperado = último pagamento + intervalo médio do cliente. " +
      "Clientes sumidos ficam de fora (estão na tela de clientes sumidos).")));
  calcula();
}
