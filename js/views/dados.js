import { supabase, buscaTudo, podeEditar } from "../supabase.js";
import { carregaClientes } from "../lib/dados.js";
import { acharDuplicados } from "../lib/duplicados.js";
import { baixaPlanilha } from "../lib/exporta.js";
import { reais, dataBR, hojeISO } from "../lib/formato.js";
import { el } from "../lib/dom.js";

const CHAVE_IGNORADOS = "sad.duplicados.ignorados";
const CHAVE_BACKUP = "sad.backup.ultimo";
const guarda = {
  le(k, padrao) { try { return JSON.parse(localStorage.getItem(k)) ?? padrao; } catch { return padrao; } },
  grava(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sem armazenamento: segue sem lembrar */ } },
};
const chavePar = (p) => [p.a.id, p.b.id].sort((x, y) => x - y).join("-");
const bloco = (titulo, sub, ...filhos) => el("section", { class: "bloco b-l12" }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);

function baixaTexto(texto, nome, tipo) {
  const url = URL.createObjectURL(new Blob([texto], { type: tipo }));
  const a = el("a", { href: url, download: nome }); document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function render(raiz) {
  const editar = await podeEditar();
  const aviso = el("p", { role: "status", class: "suave" });
  const msg = (t, c = "suave") => { aviso.textContent = t; aviso.className = c; };

  // ---------- duplicados ----------
  const areaDup = el("div");
  let clientes = [], pagamentos = [];
  async function carregaBase() {
    clientes = await carregaClientes();
    pagamentos = await buscaTudo(() => supabase.from("pagamento").select("id, cliente_id, data_pagamento, valor").order("id"));
  }
  const estat = (c) => {
    const ps = pagamentos.filter((p) => p.cliente_id === c.id);
    return { n: ps.length, total: ps.reduce((s, p) => s + Number(p.valor), 0), ultimo: ps.reduce((m, p) => (p.data_pagamento > m ? p.data_pagamento : m), "") };
  };

  function cartaoPar(par) {
    const ea = estat(par.a), eb = estat(par.b);
    let manter = ea.n >= eb.n ? par.a : par.b;
    const corpo = el("div", { class: "dup-corpo" });
    const lado = (c, e) => {
      const r = el("input", { type: "radio", name: "manter-" + chavePar(par), value: String(c.id), checked: manter.id === c.id ? "" : null });
      r.addEventListener("change", () => { manter = c; });
      return el("label", { class: "dup-lado" }, r, el("span", {}, el("strong", {}, c.nome),
        el("small", {}, `${e.n} ${e.n === 1 ? "pagamento" : "pagamentos"} · ${reais(e.total)}` + (e.ultimo ? ` · último em ${dataBR(e.ultimo)}` : ""))));
    };
    const cartao = el("article", { class: "dup" + (par.forca === 1 ? " forte" : "") });
    const inicio = () => {
      corpo.replaceChildren(
        el("p", { class: "suave" }, par.motivo + ". Marque o nome que deve ficar."),
        el("div", { class: "dup-lados" }, lado(par.a, ea), lado(par.b, eb)),
        ...[editar ? el("div", { class: "hist-acoes" },
          el("button", { type: "button", class: "peq", onclick: confirma }, "Juntar os dois"),
          el("button", { type: "button", class: "secundario peq", onclick: () => { const i = guarda.le(CHAVE_IGNORADOS, []); guarda.grava(CHAVE_IGNORADOS, [...i, chavePar(par)]); cartao.remove(); semItens(); } }, "São pessoas diferentes")) : null].filter(Boolean));
    };
    const confirma = () => {
      const sai = manter.id === par.a.id ? par.b : par.a, es = estat(sai);
      corpo.replaceChildren(
        el("p", { class: "hist-confirma" }, `Os ${es.n} pagamentos de “${sai.nome}” passam para “${manter.nome}”, e o cadastro “${sai.nome}” será removido. Isso não pode ser desfeito.`),
        el("div", { class: "hist-acoes" },
          el("button", { type: "button", class: "peq perigo-cheio", onclick: () => junta(manter, sai) }, "Confirmar e juntar"),
          el("button", { type: "button", class: "secundario peq", onclick: inicio }, "Cancelar")));
    };
    async function junta(fica, sai) {
      const mover = await supabase.from("pagamento").update({ cliente_id: fica.id }).eq("cliente_id", sai.id);
      if (mover.error) { msg("Erro ao mover os pagamentos: " + mover.error.message, "erro"); return inicio(); }
      const apaga = await supabase.from("cliente").delete().eq("id", sai.id);
      if (apaga.error) { msg("Pagamentos movidos, mas não foi possível remover o cadastro: " + apaga.error.message, "erro"); return; }
      if (sai.telefone && !fica.telefone) await supabase.from("cliente").update({ telefone: sai.telefone }).eq("id", fica.id);
      await carregaBase(); desenhaDup(); msg(`“${sai.nome}” foi juntado a “${fica.nome}”.`, "ok");
    }
    cartao.append(corpo); inicio();
    return cartao;
  }
  function semItens() { if (!areaDup.querySelector(".dup")) areaDup.replaceChildren(el("p", { class: "ok" }, "Nenhum nome parecido para revisar.")); }
  function desenhaDup() {
    const ignorados = new Set(guarda.le(CHAVE_IGNORADOS, []));
    const pares = acharDuplicados(clientes).filter((p) => !ignorados.has(chavePar(p)));
    areaDup.replaceChildren(...pares.map(cartaoPar));
    semItens();
  }

  // ---------- backup ----------
  const textoBackup = el("p", { class: "suave" });
  const atualizaBackup = () => {
    const u = guarda.le(CHAVE_BACKUP, null);
    if (!u) { textoBackup.textContent = "Neste navegador ainda não foi feito nenhum backup."; return; }
    const dias = Math.round((Date.parse(hojeISO()) - Date.parse(u)) / 86400000);
    textoBackup.textContent = `Último backup feito neste navegador: ${dataBR(u)} (${dias === 0 ? "hoje" : `há ${dias} ${dias === 1 ? "dia" : "dias"}`}).`;
  };
  async function backupCompleto() {
    try {
      msg("Reunindo os dados…");
      const [cli, pag, lan] = await Promise.all([
        carregaClientes(),
        buscaTudo(() => supabase.from("pagamento").select("id, cliente_id, data_pagamento, valor").order("id")),
        buscaTudo(() => supabase.from("lancamento").select("id, mes, tipo, descricao, valor").order("id")).catch(() => []),
      ]);
      const conteudo = { gerado_em: new Date().toISOString(), clientes: cli, pagamentos: pag, lancamentos: lan };
      baixaTexto(JSON.stringify(conteudo, null, 2), `backup-restaurante-do-leao-${hojeISO()}.json`, "application/json");
      guarda.grava(CHAVE_BACKUP, hojeISO()); atualizaBackup();
      msg(`Backup gerado: ${cli.length} clientes, ${pag.length} pagamentos e ${lan.length} lançamentos.`, "ok");
    } catch (e) { msg("Erro ao gerar o backup: " + e.message, "erro"); }
  }
  async function planilhaTudo() {
    try {
      msg("Gerando planilha…");
      const linhas = (await buscaTudo(() => supabase.from("pagamento").select("data_pagamento, valor, cliente(nome)").order("data_pagamento").order("id")))
        .map((p) => ({ data: p.data_pagamento, cliente: p.cliente?.nome ?? "", valor: Number(p.valor) }));
      if (!linhas.length) return msg("Não há pagamentos para exportar.");
      baixaPlanilha(linhas, `pagamentos-todos-${hojeISO()}`);
      msg(`Planilha gerada com ${linhas.length} pagamentos.`, "ok");
    } catch (e) { msg("Erro ao gerar a planilha: " + e.message, "erro"); }
  }

  try { await carregaBase(); desenhaDup(); }
  catch (e) { areaDup.replaceChildren(el("p", { class: "erro" }, "Erro ao carregar: " + e.message)); }
  atualizaBackup();

  raiz.append(aviso, el("div", { class: "painel-grade" },
    bloco("Nomes duplicados", "Pagamentos do mesmo cliente com nomes diferentes atrapalham o ranking, a curva ABC e os sumidos. Revise os pares abaixo; juntar leva o histórico para o nome escolhido.", areaDup),
    ...(!editar ? [] : [bloco("Backup", "Uma cópia dos dados para guardar fora do sistema (Drive, e-mail ou pen drive). Vale fazer ao fim de cada mês.", textoBackup,
      el("div", { class: "hist-acoes largo" },
        el("button", { type: "button", onclick: backupCompleto }, "Baixar backup completo (.json)"),
        el("button", { type: "button", class: "secundario", onclick: planilhaTudo }, "Planilha com todos os pagamentos (.xlsx)")),
      el("p", { class: "nota" }, "O arquivo .json guarda clientes, pagamentos e lançamentos de lucro. Para voltar a usá-lo, é preciso importar pelo Supabase; a planilha serve para abrir no Excel."))])));
}
