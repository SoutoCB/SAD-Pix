import { supabase } from "../supabase.js";
import { carregaPagamentos, carregaJulgamentos, ultimaData } from "../lib/dados.js";
import { perfilClientes, ehSumido, isoDeDia, MULT_SUMIDO, PISO_DIAS, MIN_DIAS_PAGOS } from "../lib/clientes.js";
import { PARES, ESCALA, nomePar, chavePar, rotuloEscala,
         montaMatriz, calculaPesos, pontua, CRITERIOS } from "../lib/ahp.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  if (!pagamentos.length) { raiz.append(el("p", { class: "suave" }, "Ainda não há pagamentos.")); return; }

  const julg = await carregaJulgamentos();
  const campoData = el("input", { type: "date", value: ultimaData(pagamentos) });
  const resumo = el("p", { class: "suave" });
  const aviso = el("p", { role: "status" });
  const pesosBox = el("div");
  const resultado = el("div");

  const selects = PARES.map((par) => {
    const s = el("select", {}, ESCALA.map((e) => el("option", { value: String(e) }, rotuloEscala(e))));
    s.value = String(julg[chavePar(par)]);
    s.addEventListener("change", () => { julg[chavePar(par)] = Number(s.value); calcula(); });
    return el("label", {}, nomePar(par), s);
  });

  function calcula() {
    const { pesos, cr } = calculaPesos(montaMatriz(julg));
    pesosBox.replaceChildren(
      tabela([{ t: "Critério" }, { t: "Peso", num: true }],
        CRITERIOS.map((c, i) => [c.nome, (pesos[i] * 100).toFixed(1) + "%"])),
      el("p", { class: cr < 0.1 ? "ok" : "erro" },
        `Razão de consistência: ${cr.toFixed(3).replace(".", ",")} ` +
        (cr < 0.1 ? "(julgamentos consistentes)" : "(acima de 0,10: revise os julgamentos)")));

    const ref = campoData.value;
    const perfis = perfilClientes(pagamentos, ref);
    const sumidos = pontua(perfis.filter(ehSumido), pesos);
    resumo.textContent = `${sumidos.length} clientes sumidos em ${dataBR(ref)}, entre ${perfis.length} com pelo menos ` +
      `${MIN_DIAS_PAGOS} dias de pagamento. Sumido = sem pagar há mais de ${MULT_SUMIDO}x o intervalo médio entre ` +
      `pagamentos (mínimo de ${PISO_DIAS} dias).`;
    resultado.replaceChildren(sumidos.length
      ? tabela(
        [{ t: "#" }, { t: "Cliente" }, { t: "Último pagamento" }, { t: "Dias sem pagar", num: true },
         { t: "Intervalo médio (dias)", num: true }, { t: "Dias pagos", num: true },
         { t: "Valor total", num: true }, { t: "Ticket médio", num: true }, { t: "Nota", num: true }],
        sumidos.map((c, i) => [i + 1, c.cliente, dataBR(isoDeDia(c.ultimoDia)), c.diasSemPagar,
          c.intervaloMedio.toFixed(1).replace(".", ","), c.diasPagos, reais(c.valorTotal), reais(c.ticketMedio), c.nota.toFixed(3).replace(".", ",")]))
      : el("p", { class: "suave" }, "Nenhum cliente sumido nesta data."));
  }

  async function salva() {
    const { data: u } = await supabase.auth.getUser();
    const linhas = PARES.map(([a, b]) => ({
      usuario_id: u.user.id, criterio_a: a, criterio_b: b, valor: Number(julg[`${a}|${b}`].toFixed(4)),
    }));
    const { error } = await supabase.from("ahp_julgamento")
      .upsert(linhas, { onConflict: "usuario_id,criterio_a,criterio_b" });
    aviso.className = error ? "erro" : "ok";
    aviso.textContent = error ? "Erro ao salvar: " + error.message : "Julgamentos salvos.";
  }

  campoData.addEventListener("change", calcula);
  raiz.append(
    el("section", { class: "cartao" },
      el("h2", {}, "Clientes sumidos (ranking AHP)"),
      el("label", {}, "Data de referência (padrão: último pagamento registrado)", campoData),
      resumo),
    el("section", { class: "cartao" },
      el("h2", {}, "Importância dos critérios"),
      el("p", { class: "suave" }, "Compare os critérios dois a dois (escala de Saaty, de 1/9 a 9). Acima de 1: o critério da esquerda importa mais; abaixo de 1: o da direita. Pesos e ranking se atualizam na hora."),
      el("div", { class: "grade" }, selects),
      pesosBox,
      el("p", {}, el("a", { href: "#metodo-ahp" }, "Entenda como os pesos e a nota são calculados")),
      el("button", { type: "button", onclick: salva }, "Salvar julgamentos"), " ", aviso),
    el("section", { class: "cartao" }, el("h2", {}, "Quem contatar primeiro"), resultado));
  calcula();
}
