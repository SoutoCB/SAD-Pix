import { supabase, buscaTudo, podeEditar } from "../supabase.js";
import { carregaPagamentos } from "../lib/dados.js";
import { reais, hojeISO } from "../lib/formato.js";
import { el, tabela } from "../lib/dom.js";

const NOMES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (m) => `${NOMES[+m.slice(5, 7) - 1]} de ${m.slice(0, 4)}`;
const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";
const soma = (l) => l.reduce((s, x) => s + x.valor, 0);
const SUG_RECEITA = ["Dinheiro", "Cartão de débito", "Cartão de crédito", "Pix fora do sistema", "Aplicativo de entrega"];
const SUG_CUSTO = ["Ingredientes", "Funcionários", "Aluguel", "Gás", "Energia e água", "Embalagens", "Manutenção", "Outros"];

function proximo(m, d) {
  const n = +m.slice(0, 4) * 12 + (+m.slice(5, 7) - 1) + d;
  return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, "0")}`;
}
function meses(de, ate) { const l = []; for (let m = de; m <= ate; m = proximo(m, 1)) l.push(m); return l; }

export async function render(raiz) {
  const editar = await podeEditar();
  let lancs;
  const carregaLancs = async () =>
    (await buscaTudo(() => supabase.from("lancamento").select("id, mes, tipo, descricao, valor").order("id")))
      .map((l) => ({ id: l.id, mes: String(l.mes).slice(0, 7), tipo: l.tipo, descricao: l.descricao, valor: Number(l.valor) }));
  const pagamentos = await carregaPagamentos();
  try { lancs = await carregaLancs(); }
  catch (e) {
    raiz.append(el("section", { class: "bloco" }, el("h2", {}, "Falta criar a tabela de lançamentos"),
      el("p", {}, "Para guardar custos e outras receitas, rode uma vez o arquivo supabase_financeiro.sql no SQL Editor do Supabase e recarregue esta página."),
      el("p", { class: "suave" }, "Detalhe técnico: " + e.message)));
    return;
  }

  const pix = new Map();
  pagamentos.forEach((p) => pix.set(p.data.slice(0, 7), (pix.get(p.data.slice(0, 7)) || 0) + p.valor));
  const hoje = hojeISO().slice(0, 7);
  const todos = [...pix.keys(), ...lancs.map((l) => l.mes), hoje].sort();
  const lista = meses(todos[0], todos[todos.length - 1]);
  const ultimoComDados = [...pix.keys(), ...lancs.map((l) => l.mes)].sort().pop() || hoje;
  let mes = pix.has(hoje) || lancs.some((l) => l.mes === hoje) ? hoje : ultimoComDados;

  const seletor = el("select", { "aria-label": "Mês" }, [...lista].reverse().map((m) => el("option", { value: m }, nomeMes(m))));
  const volta = el("button", { type: "button", class: "secundario peq", "aria-label": "Mês anterior" }, "‹");
  const avanca = el("button", { type: "button", class: "secundario peq", "aria-label": "Próximo mês" }, "›");
  const corpo = el("div");
  const aviso = el("p", { role: "status", class: "suave" });
  const msg = (t, c = "suave") => { aviso.textContent = t; aviso.className = c; };
  const vai = (m) => { if (m < lista[0] || m > lista[lista.length - 1]) return; mes = m; desenha(); };
  seletor.addEventListener("change", () => vai(seletor.value));
  volta.addEventListener("click", () => vai(proximo(mes, -1)));
  avanca.addEventListener("click", () => vai(proximo(mes, 1)));

  async function recarrega(texto) { try { lancs = await carregaLancs(); desenha(); if (texto) msg(texto, "ok"); } catch (e) { msg("Erro: " + e.message, "erro"); } }

  function formAdd(tipo, sugestoes) {
    const lid = "sug-" + tipo;
    const desc = el("input", { type: "text", maxlength: "80", required: "", list: lid, placeholder: tipo === "custo" ? "Ex.: Ingredientes" : "Ex.: Dinheiro" });
    const valor = el("input", { type: "number", min: "0.01", step: "0.01", inputmode: "decimal", required: "", placeholder: "0,00" });
    const f = el("form", { class: "lanc-form" },
      el("label", {}, "Descrição", desc), el("datalist", { id: lid }, sugestoes.map((s) => el("option", { value: s }))),
      el("label", {}, "Valor (R$)", valor), el("button", { type: "submit" }, "Adicionar"));
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const { error } = await supabase.from("lancamento").insert({ mes: mes + "-01", tipo, descricao: desc.value.trim(), valor: Number(valor.value) });
      if (error) return msg("Erro ao salvar: " + error.message, "erro");
      await recarrega("Lançamento adicionado.");
    });
    return f;
  }

  function linha(l) {
    const item = el("div", { class: "lanc-item" });
    const mostra = () => item.replaceChildren(...[
      el("span", { class: "lanc-desc" }, l.descricao), el("span", { class: "lanc-valor" }, reais(l.valor)),
      editar ? el("span", { class: "hist-acoes" },
        el("button", { type: "button", class: "secundario peq", onclick: edita }, "Editar"),
        el("button", { type: "button", class: "secundario peq perigo", onclick: pergunta }, "Excluir")) : null].filter(Boolean));
    const pergunta = () => item.replaceChildren(
      el("span", { class: "hist-confirma" }, `Excluir “${l.descricao}” (${reais(l.valor)})?`),
      el("span", { class: "hist-acoes" },
        el("button", { type: "button", class: "peq perigo-cheio", onclick: async () => {
          const { error } = await supabase.from("lancamento").delete().eq("id", l.id);
          if (error) { msg("Erro ao excluir: " + error.message, "erro"); return mostra(); }
          await recarrega("Lançamento excluído."); } }, "Excluir"),
        el("button", { type: "button", class: "secundario peq", onclick: mostra }, "Cancelar")));
    const edita = () => {
      const d = el("input", { type: "text", maxlength: "80", required: "", value: l.descricao });
      const v = el("input", { type: "number", min: "0.01", step: "0.01", inputmode: "decimal", required: "", value: String(l.valor) });
      const f = el("form", { class: "lanc-edita" }, el("label", {}, "Descrição", d), el("label", {}, "Valor (R$)", v),
        el("span", { class: "hist-acoes" }, el("button", { type: "submit", class: "peq" }, "Salvar"),
          el("button", { type: "button", class: "secundario peq", onclick: mostra }, "Cancelar")));
      f.addEventListener("submit", async (e) => {
        e.preventDefault();
        const { error } = await supabase.from("lancamento").update({ descricao: d.value.trim(), valor: Number(v.value) }).eq("id", l.id);
        if (error) return msg("Erro ao salvar: " + error.message, "erro");
        await recarrega("Lançamento atualizado.");
      });
      item.replaceChildren(f); v.focus();
    };
    mostra();
    return item;
  }

  function desenha() {
    seletor.value = mes; volta.disabled = mes <= lista[0]; avanca.disabled = mes >= lista[lista.length - 1];
    msg("");
    const doMes = lancs.filter((l) => l.mes === mes);
    const rec = doMes.filter((l) => l.tipo === "receita"), cus = doMes.filter((l) => l.tipo === "custo");
    const pixMes = pix.get(mes) || 0, outras = soma(rec), custos = soma(cus), receita = pixMes + outras;
    const lucro = receita - custos, temCustos = custos > 0;

    const kpi = (rot, val, nota, cls = "") => el("div", { class: "kpi " + cls }, el("span", { class: "rot" }, rot), el("span", { class: "val" }, val), nota ? el("span", { class: "nota" }, nota) : null);
    const resumo = el("div", { class: "kpis lucro-kpis" },
      kpi("Receita total", reais(receita), outras ? `Pix ${reais(pixMes)} + outras fontes ${reais(outras)}` : `Só Pix, ${reais(pixMes)}`),
      kpi("Custos", reais(custos), temCustos ? `${cus.length} ${cus.length === 1 ? "item" : "itens"}` : "Nenhum custo informado"),
      kpi("Lucro estimado", temCustos ? reais(lucro) : "—", temCustos ? (lucro >= 0 ? `Sobra depois de pagar os custos` : `Faltam ${reais(-lucro)} para cobrir os custos`) : "Informe os custos para calcular", temCustos ? (lucro >= 0 ? "lucro-pos" : "lucro-neg") : ""),
      kpi("Margem", temCustos && receita > 0 ? pct(lucro / receita) : "—", "Lucro dividido pela receita"));

    const alertas = [];
    if (!outras && pixMes) alertas.push("Só o Pix foi considerado. Se o restaurante também recebe em dinheiro, cartão ou aplicativo, adicione em “Receitas de outras fontes”; sem isso o lucro aparece menor do que é.");
    if (!pixMes && !outras) alertas.push("Não há receita registrada neste mês.");
    const faixa = alertas.length ? el("p", { class: "nota" }, alertas.join(" ")) : null;

    const lista1 = el("div", { class: "lanc-lista" },
      el("div", { class: "lanc-item fixo" }, el("span", { class: "lanc-desc" }, "Pix registrado no sistema ", el("em", { class: "suave" }, "(automático)")), el("span", { class: "lanc-valor" }, reais(pixMes))),
      rec.map(linha));
    const bRec = el("section", { class: "bloco b-l6" }, el("h2", {}, "Receitas"),
      el("p", { class: "sub" }, "O Pix vem sozinho dos pagamentos registrados. Informe o total mensal de cada outra forma de recebimento."),
      lista1, editar ? formAdd("receita", SUG_RECEITA) : null);

    const copiar = editar && !cus.length && lancs.some((l) => l.mes === proximo(mes, -1) && l.tipo === "custo");
    const bCus = el("section", { class: "bloco b-l6" }, el("h2", {}, "Custos"),
      el("p", { class: "sub" }, "Tudo o que saiu para produzir e manter o restaurante neste mês."),
      el("div", { class: "lanc-lista" }, cus.length ? cus.map(linha) : el("p", { class: "suave" }, "Nenhum custo informado neste mês.")),
      copiar ? el("button", { type: "button", class: "secundario peq", onclick: async () => {
        const base = lancs.filter((l) => l.mes === proximo(mes, -1) && l.tipo === "custo").map((l) => ({ mes: mes + "-01", tipo: "custo", descricao: l.descricao, valor: l.valor }));
        const { error } = await supabase.from("lancamento").insert(base);
        if (error) return msg("Erro ao copiar: " + error.message, "erro");
        await recarrega(`${base.length} custos copiados de ${nomeMes(proximo(mes, -1))}. Ajuste os valores que mudaram.`);
      } }, "Copiar custos do mês anterior") : null,
      editar ? formAdd("custo", SUG_CUSTO) : null);

    const peso = [...cus].sort((a, b) => b.valor - a.valor);
    const bPeso = el("section", { class: "bloco b-l12" }, el("h2", {}, "Para onde vai a receita"),
      el("p", { class: "sub" }, "Cada custo como parte da receita do mês."),
      peso.length && receita > 0 ? el("div", { class: "lb-lista" }, peso.map((c, i) => {
        const p = c.valor / receita;
        return el("div", { class: "lb", style: `--k:${i}` }, el("span", { class: "nome", title: c.descricao }, c.descricao),
          el("span", { class: "trilho" }, el("div", { style: `width:${Math.min(100, p * 100).toFixed(1)}%` })), el("span", {}, `${reais(c.valor)} · ${pct(p)}`));
      })) : el("p", { class: "suave" }, "Informe custos e receita para ver a divisão."));

    const resumoMeses = [...new Set(lancs.filter((l) => l.tipo === "custo").map((l) => l.mes))].sort().reverse().map((m) => {
      const r = (pix.get(m) || 0) + soma(lancs.filter((l) => l.mes === m && l.tipo === "receita")), c = soma(lancs.filter((l) => l.mes === m && l.tipo === "custo"));
      return { m, r, c, l: r - c };
    });
    const bHist = el("section", { class: "bloco b-l12" }, el("h2", {}, "Mês a mês"),
      el("p", { class: "sub" }, "Meses em que você informou custos."),
      resumoMeses.length ? tabela([{ t: "Mês" }, { t: "Receita", num: true }, { t: "Custos", num: true }, { t: "Lucro", num: true }, { t: "Margem", num: true }],
        resumoMeses.map((x) => [el("a", { href: "#lucro", onclick: (e) => { e.preventDefault(); vai(x.m); scrollTo({ top: 0, behavior: "smooth" }); } }, nomeMes(x.m)),
          reais(x.r), reais(x.c), el("span", { class: x.l >= 0 ? "ok" : "erro" }, reais(x.l)), x.r > 0 ? pct(x.l / x.r) : "—"])) : el("p", { class: "suave" }, "Ainda não há meses com custos informados."));

    corpo.replaceChildren(...[resumo, faixa, el("div", { class: "painel-grade" }, bRec, bCus, bPeso, bHist),
      el("p", { class: "nota" }, "É uma estimativa: usa os pagamentos registrados e os valores que o dono informa. Não substitui a contabilidade.")].filter(Boolean));
  }

  raiz.append(el("div", { class: "lucro-topo" }, volta, el("label", { class: "so-seletor" }, seletor), avanca), aviso, corpo);
  desenha();
}
