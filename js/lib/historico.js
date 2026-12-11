// Lista de pagamentos com filtros, edição e exclusão (usada em "Registrar pagamento" e na ficha do cliente).
import { supabase } from "../supabase.js";
import { reais, dataBR } from "./formato.js";
import { el } from "./dom.js";
import { baixaPlanilha, baixaCsv } from "./exporta.js";

const POR_PAGINA = 20;

// opcoes: { clientes: [{id, nome}], clienteId?: número (fixa o cliente), podeEditar, aoMudar?: () => void }
export function historico({ clientes, clienteId = null, podeEditar, aoMudar }) {
  const selCliente = el("select", {}, el("option", { value: "" }, "Todos os clientes"),
    clientes.map((c) => el("option", { value: String(c.id) }, c.nome)));
  const de = el("input", { type: "date" }), ate = el("input", { type: "date" });
  const lista = el("div", { class: "hist" });
  const aviso = el("p", { role: "status", class: "suave" });
  const mais = el("button", { type: "button", class: "secundario" }, "Mostrar mais");
  let carregados = 0;

  const filtros = el("div", { class: "hist-filtros" },
    clienteId ? null : el("label", {}, "Cliente", selCliente),
    el("label", {}, "De", de), el("label", {}, "Até", ate),
    el("button", { type: "button", class: "secundario", onclick: () => { selCliente.value = ""; de.value = ""; ate.value = ""; recarrega(); } }, "Limpar"));
  const exporta = el("div", { class: "hist-exporta" },
    el("span", { class: "suave" }, "Exportar o que está filtrado acima (sem datas, exporta tudo):"),
    el("button", { type: "button", class: "secundario peq", onclick: () => exportar(baixaPlanilha) }, "Planilha Excel (.xlsx)"),
    el("button", { type: "button", class: "secundario peq", onclick: () => exportar(baixaCsv) }, "CSV"));
  [selCliente, de, ate].forEach((c) => c.addEventListener("change", recarrega));

  function msg(texto, classe = "suave") { aviso.textContent = texto; aviso.className = classe; }

  async function busca(inicio) {
    let q = supabase.from("pagamento").select("id, cliente_id, data_pagamento, valor, cliente(nome)");
    const cid = clienteId ?? (selCliente.value ? Number(selCliente.value) : null);
    if (cid) q = q.eq("cliente_id", cid);
    if (de.value) q = q.gte("data_pagamento", de.value);
    if (ate.value) q = q.lte("data_pagamento", ate.value);
    const { data, error } = await q.order("data_pagamento", { ascending: false }).order("id", { ascending: false })
      .range(inicio, inicio + POR_PAGINA);  // uma linha a mais, só para saber se há mais páginas
    if (error) throw error;
    return data;
  }

  // Busca todos os pagamentos do filtro (1000 por vez, que é o limite do Supabase) e gera o arquivo.
  async function exportar(gera) {
    try {
      msg("Gerando arquivo…");
      const cid = clienteId ?? (selCliente.value ? Number(selCliente.value) : null);
      const linhas = [];
      for (let ini = 0; ; ini += 1000) {
        let q = supabase.from("pagamento").select("data_pagamento, valor, cliente(nome)");
        if (cid) q = q.eq("cliente_id", cid);
        if (de.value) q = q.gte("data_pagamento", de.value);
        if (ate.value) q = q.lte("data_pagamento", ate.value);
        const { data, error } = await q.order("data_pagamento", { ascending: true }).order("id", { ascending: true }).range(ini, ini + 999);
        if (error) throw error;
        linhas.push(...data.map((p) => ({ data: p.data_pagamento, cliente: p.cliente?.nome ?? "", valor: Number(p.valor) })));
        if (data.length < 1000) break;
      }
      if (!linhas.length) return msg("Nenhum pagamento nesse filtro para exportar.");
      const quem = cid ? "-" + (clientes.find((c) => c.id === cid)?.nome ?? "cliente").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-") : "";
      gera(linhas, `pagamentos${quem}-${de.value || linhas[0].data}-a-${ate.value || linhas[linhas.length - 1].data}`);
      msg(`Arquivo gerado com ${linhas.length} pagamentos.`, "ok");
    } catch (e) { msg("Erro ao exportar: " + e.message, "erro"); }
  }

  async function recarrega() {
    lista.replaceChildren(); carregados = 0; await carrega(0);
  }
  async function carrega(inicio) {
    try {
      const dados = await busca(inicio);
      const haMais = dados.length > POR_PAGINA;
      dados.slice(0, POR_PAGINA).forEach((p) => lista.append(linha(p)));
      carregados = inicio + Math.min(dados.length, POR_PAGINA);
      mais.hidden = !haMais;
      msg(carregados ? "" : "Nenhum pagamento encontrado.");
    } catch (e) { msg("Erro ao carregar: " + e.message, "erro"); }
  }
  mais.addEventListener("click", () => carrega(carregados));

  function linha(p) {
    const item = el("div", { class: "hist-item" });
    const mostra = () => {
      const acoes = podeEditar ? el("span", { class: "hist-acoes" },
        el("button", { type: "button", class: "secundario peq", onclick: edita }, "Editar"),
        el("button", { type: "button", class: "secundario peq perigo", onclick: pergunta }, "Excluir")) : null;
      item.replaceChildren(
        ...[el("span", { class: "hist-data" }, dataBR(p.data_pagamento)),
        el("span", { class: "hist-nome" }, p.cliente?.nome ?? ""),
        el("span", { class: "hist-valor" }, reais(p.valor)), acoes].filter(Boolean));
    };
    const pergunta = () => {
      item.replaceChildren(
        el("span", { class: "hist-confirma" }, `Excluir o pagamento de ${reais(p.valor)} em ${dataBR(p.data_pagamento)}?`),
        el("span", { class: "hist-acoes" },
          el("button", { type: "button", class: "peq perigo-cheio", onclick: exclui }, "Excluir"),
          el("button", { type: "button", class: "secundario peq", onclick: mostra }, "Cancelar")));
    };
    async function exclui() {
      const { error } = await supabase.from("pagamento").delete().eq("id", p.id);
      if (error) { msg("Erro ao excluir: " + error.message, "erro"); return mostra(); }
      item.remove(); msg("Pagamento excluído.", "ok"); aoMudar?.();
    }
    const edita = () => {
      const campoData = el("input", { type: "date", value: p.data_pagamento, required: "" });
      const campoValor = el("input", { type: "number", min: "0.01", step: "0.01", inputmode: "decimal", value: String(Number(p.valor)), required: "" });
      const campoCli = el("select", {}, clientes.map((c) => el("option", { value: String(c.id) }, c.nome)));
      campoCli.value = String(p.cliente_id);
      const form = el("form", { class: "hist-edita" },
        el("label", {}, "Data", campoData), el("label", {}, "Cliente", campoCli), el("label", {}, "Valor (R$)", campoValor),
        el("span", { class: "hist-acoes" }, el("button", { type: "submit", class: "peq" }, "Salvar"),
          el("button", { type: "button", class: "secundario peq", onclick: mostra }, "Cancelar")));
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const novo = { cliente_id: Number(campoCli.value), data_pagamento: campoData.value, valor: Number(campoValor.value) };
        const { error } = await supabase.from("pagamento").update(novo).eq("id", p.id);
        if (error) return msg("Erro ao salvar: " + error.message, "erro");
        Object.assign(p, novo, { cliente: { nome: clientes.find((c) => c.id === novo.cliente_id)?.nome ?? "" } });
        if (clienteId && novo.cliente_id !== clienteId) item.remove(); else mostra();
        msg("Pagamento atualizado.", "ok"); aoMudar?.();
      });
      item.replaceChildren(form); campoValor.focus();
    };
    mostra();
    return item;
  }

  const elemento = el("div", {}, filtros, exporta, lista, aviso, mais);
  recarrega();
  return { elemento, recarrega };
}
