import { carregaPagamentos } from "../lib/dados.js";
import { serieDiaria, preve, backtest } from "../lib/holtwinters.js";
import { diaNum, isoDeDia, LIMITE_ATIPICO } from "../lib/clientes.js";
import { reais, dataBR } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";
import { linhas, legenda } from "../lib/graficos.js";

const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const diaSemana = (iso) => DIAS[new Date(diaNum(iso) * 86400000).getUTCDay()];
const soma = (v) => v.reduce((s, x) => s + x, 0);
const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";

export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  const { datas, valores, atipicos } = serieDiaria(pagamentos);
  if (valores.length < 28) {
    raiz.append(el("p", { class: "suave" }, "São necessárias pelo menos 4 semanas de dados para prever."));
    return;
  }
  const ultima = datas[datas.length - 1];
  const prev = preve(valores, 7);
  const dias = prev.map((v, k) => { const d = isoDeDia(diaNum(ultima) + 1 + k); return { d, v }; });

  // últimas semanas completas (blocos de 7 dias terminando na última data)
  const reais4 = [];
  for (let i = 0; i < 4; i++) {
    const fim = valores.length - 7 * i, ini = fim - 7;
    if (ini < 0) break;
    reais4.push([`${dataBR(datas[ini])} a ${dataBR(datas[fim - 1])}`, reais(soma(valores.slice(ini, fim)))]);
  }

  // gráfico: últimas 5 semanas e a previsão dos 7 dias seguintes
  const N = Math.min(35, valores.length), ini = valores.length - N, rec = valores.slice(ini);
  const dataDe = (i) => (i < N ? datas[ini + i] : dias[i - N].d);
  const grafico = el("div", { class: "grafico" });
  linhas(grafico, {
    n: N + 7, altura: 280, titulo: "Recebido por dia e previsão da próxima semana", rotuloX: (i) => dataDe(i).slice(8) + "/" + dataDe(i).slice(5, 7),
    series: [
      { nome: "Recebido", classe: "s1", area: true, valores: [...rec, ...Array(7).fill(null)] },
      { nome: "Previsão", classe: "s1", tracejado: true, valores: [...Array(N - 1).fill(null), rec[N - 1], ...prev] },
    ],
    dica: (i) => `${dataBR(dataDe(i))}\n${i < N ? "Recebido" : "Previsão"}: ${reais(i < N ? rec[i] : prev[i - N])}`,
  });

  const bt = backtest(datas, valores);
  raiz.append(
    el("section", { class: "cartao" },
      el("h2", {}, "Previsão para a próxima semana"),
      el("p", { class: "suave" }, `Os dados vão até ${dataBR(ultima)}; a previsão cobre os 7 dias seguintes. ` +
        `Modelo: Holt-Winters aditivo com sazonalidade semanal.`),
      el("p", {}, "Total previsto: ", el("strong", {}, reais(soma(prev)))),
      legenda([{ nome: "Recebido", classe: "s1" }, { nome: "Previsão", classe: "s1", tracejado: true }]), grafico,
      tabela([{ t: "Dia" }, { t: "Data" }, { t: "Previsto", num: true }],
        dias.map(({ d, v }) => [diaSemana(d), dataBR(d), reais(v)])),
      el("p", { class: "suave" }, "Previsão por dia é só uma indicação: o erro diário é grande. Use o total da semana.")),
    el("section", { class: "cartao" },
      el("h2", {}, "Total recebido nas últimas semanas"),
      tabela([{ t: "Período" }, { t: "Total", num: true }], reais4)),
    el("section", { class: "cartao" },
      el("h2", {}, "Quanto o modelo erra"),
      bt
        ? [el("p", {}, `Teste em ${bt.semanas} semanas (a cada segunda-feira, usando só o passado):`),
           tabela([{ t: "Método" }, { t: "Erro médio na semana", num: true }],
             [["Holt-Winters", pct(bt.erroHW)], ["Média simples (referência)", pct(bt.erroMedia)]]),
           el("p", { class: "suave" }, bt.erroHW < bt.erroMedia
             ? "O modelo erra menos que a média simples, com ganho modesto."
             : "Neste teste o modelo não superou a média simples.")]
        : el("p", { class: "suave" }, "Dados insuficientes para o teste (mínimo de 8 semanas)."),
      el("p", { class: "nota" }, el("a", { href: "#metodo" }, "Entenda como o modelo funciona e veja o teste semana a semana")),
      el("p", { class: "suave" }, `Pagamentos acima de ${reais(LIMITE_ATIPICO)} (${atipicos} na base) ficam fora da série, ` +
        `por serem atípicos.`)));
}
