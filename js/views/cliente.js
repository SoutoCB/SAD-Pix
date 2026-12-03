import { supabase, podeEditar } from "../supabase.js";
import { carregaPagamentos, carregaClientes, ultimaData } from "../lib/dados.js";
import { perfilClientes, ehSumido, diaNum, isoDeDia } from "../lib/clientes.js";
import { curvaABC } from "../lib/abc.js";
import { historico } from "../lib/historico.js";
import { barras, listaBarras } from "../lib/graficos.js";
import { reais, dataBR } from "../lib/formato.js";
import { el } from "../lib/dom.js";
import { selo } from "./clientes.js";

const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const virgula = (n, d = 1) => n.toFixed(d).replace(".", ",");
const pct = (x) => (x * 100).toFixed(1).replace(".", ",") + "%";
const dow = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}
const tile = (rotulo, valor, nota) => el("div", { class: "kpi" }, el("span", { class: "rot" }, rotulo), el("span", { class: "val" }, valor), nota ? el("span", { class: "nota" }, nota) : null);

export async function render(raiz, nome, ctx) {
  const voltar = el("a", { class: "voltar", href: "#clientes" }, "← Voltar para clientes");
  const [pagamentos, clientes, edita] = await Promise.all([carregaPagamentos(), carregaClientes(), podeEditar()]);
  const cli = clientes.find((c) => c.nome.toLowerCase() === nome.toLowerCase());
  if (!cli) { raiz.append(voltar, el("p", { class: "suave" }, "Cliente não encontrado. Ele pode ter sido renomeado.")); return; }
  const nomeOriginal = cli.nome;
  ctx.titulo(cli.nome, "Ficha do cliente: resumo, ritmo de pagamento e histórico.");

  const topo = el("div");
  const linkZap = (t) => { const d = (t || "").replace(/\D/g, ""); return d ? "https://wa.me/" + (d.length <= 11 ? "55" + d : d) : "#"; };
  const zap = el("a", { class: "zap", href: linkZap(cli.telefone), target: "_blank", rel: "noopener" }, "Chamar no WhatsApp");
  zap.hidden = !cli.telefone;
  function calculaTopo() {
    const ref = ultimaData(pagamentos);
    const meus = pagamentos.filter((p) => p.cliente === cli.nome).sort((a, b) => (a.data < b.data ? -1 : 1));
    if (!meus.length) {
      topo.replaceChildren(el("p", { class: "suave" }, "Este cliente ainda não tem pagamentos registrados."));
      return;
    }
    const total = meus.reduce((s, p) => s + p.valor, 0);
    const maior = meus.reduce((m, p) => (p.valor > m.valor ? p : m));
    const ultimo = meus[meus.length - 1].data;
    const dias = new Set(meus.map((p) => p.data)).size;
    const semPagar = diaNum(ref) - diaNum(ultimo);
    const abc = curvaABC(pagamentos);
    const posicao = abc.lista.findIndex((c) => c.cliente === cli.nome);
    const classe = posicao >= 0 ? abc.lista[posicao].classe : null;
    const perfil = perfilClientes(pagamentos, ref).find((p) => p.cliente === cli.nome);

    let status, tom;
    if (!perfil) { status = `Só ${plural(dias, "dia de pagamento", "dias de pagamento")}: ainda pouco para estimar o ritmo.`; tom = "neutro"; }
    else if (ehSumido(perfil)) { status = `Sumido: está há ${semPagar} dias sem pagar e costuma pagar a cada ${virgula(perfil.intervaloMedio)} dias.`; tom = "alerta"; }
    else {
      const esperado = isoDeDia(perfil.ultimoDia + Math.round(perfil.intervaloMedio));
      status = esperado <= ref ? `Em dia com o ritmo, já na hora de pagar (esperado por volta de ${dataBR(esperado)}).` : `Em dia: próximo pagamento esperado por volta de ${dataBR(esperado)}.`;
      tom = "ok";
    }

    // pagamentos por mês, do primeiro ao último mês da base
    const primeiroMes = pagamentos.reduce((m, p) => (p.data < m ? p.data : m), "9999").slice(0, 7);
    const meses = [];
    for (let m = primeiroMes; m <= ref.slice(0, 7); m = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7)) meses.push(m);
    const porMes = new Map(meses.map((m) => [m, 0]));
    meus.forEach((p) => porMes.set(p.data.slice(0, 7), porMes.get(p.data.slice(0, 7)) + p.valor));
    const gMes = el("div", { class: "grafico" });
    barras(gMes, { altura: 240, titulo: "Total pago por mês", dados: meses.map((m) => ({
      rotulo: MESES[+m.slice(5, 7) - 1], valor: porMes.get(m), dica: `${MESES[+m.slice(5, 7) - 1]}/${m.slice(0, 4)}\n${reais(porMes.get(m))}` })) });

    const porDia = Array(7).fill(0), nDia = Array(7).fill(0);
    meus.forEach((p) => { porDia[dow(p.data)] += p.valor; nDia[dow(p.data)]++; });
    const dMax = porDia.indexOf(Math.max(...porDia));

    const tz = el("div", { class: "ficha-status " + tom }, status);
    const kpis = el("div", { class: "kpis seis" },
      tile("Total pago", reais(total), classe ? `${posicao + 1}º entre ${abc.resumo.clientes} clientes` : null),
      tile("Pagamentos", String(meus.length), plural(dias, "dia com pagamento", "dias com pagamento")),
      tile("Valor médio", reais(total / meus.length), `maior: ${reais(maior.valor)}`),
      tile("Último pagamento", dataBR(ultimo), semPagar === 0 ? "no último dia da base" : `há ${plural(semPagar, "dia", "dias")}`),
      tile("Ritmo", perfil ? `${virgula(perfil.intervaloMedio)} dias` : "—", perfil ? "entre um pagamento e outro" : "precisa de 3 dias de pagamento"),
      tile("Classe na curva ABC", classe ?? "—", classe ? `${pct(abc.lista[posicao].pct)} do valor da casa` : "sem pagamentos identificados"));
    const cab = el("div", { class: "ficha-topo" }, classe ? selo(classe) : null, tz, zap);

    topo.replaceChildren(cab, kpis, el("div", { class: "painel-grade" },
      bloco("b-fmes", "Quanto pagou por mês", "Total dos pagamentos do cliente em cada mês da base.", gMes),
      bloco("b-fdia", "Em que dia costuma pagar", `${DIAS[dMax][0].toUpperCase() + DIAS[dMax].slice(1)} é o dia em que mais pagou.`,
        listaBarras(porDia.map((v, k) => ({ rotulo: DIAS[k][0].toUpperCase() + DIAS[k].slice(1), valor: v, texto: reais(v), dica: `${nDia[k]} pagamentos` }))))));
  }
  calculaTopo();

  // ---- dados cadastrais ----
  const campoNome = el("input", { name: "nome", value: cli.nome, maxlength: "120", required: "" });
  const campoTel = el("input", { name: "telefone", value: cli.telefone ?? "", inputmode: "tel", maxlength: "20", placeholder: "Com DDD, só números" });
  const campoAtivo = el("input", { type: "checkbox", name: "ativo" }); campoAtivo.checked = cli.ativo;
  const aviso = el("span", { role: "status" });
  const form = el("form", { class: "ficha-form" },
    el("label", {}, "Nome", campoNome), el("label", {}, "WhatsApp", campoTel),
    el("label", { class: "check" }, campoAtivo, "Cliente ativo (aparece na lista de registro de pagamento)"),
    el("div", { class: "ficha-acoes" }, el("button", { type: "submit" }, "Salvar dados"), aviso));
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const novo = { nome: campoNome.value.trim(), telefone: campoTel.value.replace(/\D/g, "") || null, ativo: campoAtivo.checked };
    const { error } = await supabase.from("cliente").update(novo).eq("id", cli.id);
    if (error) { aviso.className = "erro"; aviso.textContent = error.code === "23505" ? "Já existe um cliente com esse nome ou telefone." : "Erro ao salvar: " + error.message; return; }
    aviso.className = "ok"; aviso.textContent = "Dados salvos.";
    if (novo.nome !== nomeOriginal) location.hash = hrefNome(novo.nome);
    else { cli.telefone = novo.telefone; zap.href = linkZap(novo.telefone); zap.hidden = !novo.telefone; }
  });
  const hrefNome = (n) => "#cliente/" + encodeURIComponent(n);
  if (!edita) { campoNome.disabled = campoTel.disabled = campoAtivo.disabled = true; form.querySelector("button").hidden = true; }

  const hist = historico({ clientes, clienteId: cli.id, podeEditar: edita, aoMudar: async () => {
    const novos = await carregaPagamentos(); pagamentos.splice(0, pagamentos.length, ...novos); calculaTopo();
  } });

  raiz.append(voltar, topo,
    bloco("b-fdados", "Dados do cliente", null, form),
    bloco("b-fhist", "Histórico de pagamentos", "Do mais recente para o mais antigo. Corrija ou exclua aqui se algo foi lançado errado.", hist.elemento));
}
