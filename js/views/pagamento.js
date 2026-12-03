import { supabase, podeEditar } from "../supabase.js";
import { hojeISO } from "../lib/formato.js";
import { carregaClientes } from "../lib/dados.js";
import { historico } from "../lib/historico.js";

export async function render(raiz) {
  raiz.innerHTML = `
    <section class="cartao">
      <h2>Registrar pagamento</h2>
      <form id="form">
        <label>Cliente <select name="cliente" required></select></label>
        <div class="linha">
          <label>Data <input type="date" name="data" required></label>
          <label>Valor em reais <input type="number" name="valor" min="0.01" step="0.01" inputmode="decimal" required></label>
        </div>
        <button type="submit">Salvar</button>
        <span id="aviso" role="status"></span>
      </form>
    </section>
    <section class="cartao">
      <h2>Novo cliente</h2>
      <form id="formCliente" class="linha">
        <input name="nome" placeholder="Nome do cliente" maxlength="120" required>
        <input name="telefone" placeholder="WhatsApp com DDD (opcional)" inputmode="tel" maxlength="20">
        <button type="submit" class="secundario">Adicionar</button>
      </form>
    </section>
    <section class="cartao">
      <h2>Pagamentos registrados</h2>
      <p class="suave" id="dica-hist">Os mais recentes primeiro. Use os filtros para achar um pagamento e corrigir ou excluir.</p>
      <div id="hist"></div>
    </section>`;

  const edita = await podeEditar();
  if (!edita) {
    raiz.querySelectorAll("section")[0].replaceWith(Object.assign(document.createElement("p"), { className: "suave", textContent: "Sua conta é só de consulta: não é possível registrar nem alterar pagamentos." }));
    raiz.querySelectorAll("section")[0].remove();
    raiz.querySelector("#hist").replaceChildren(historico({ clientes: await carregaClientes(), podeEditar: false }).elemento);
    return;
  }
  const form = raiz.querySelector("#form");
  const aviso = raiz.querySelector("#aviso");
  const msg = (texto, classe) => { aviso.textContent = texto; aviso.className = classe; };
  form.data.value = hojeISO();

  async function carregaSelect(selecionar) {
    const { data, error } = await supabase.from("cliente").select("id, nome").eq("ativo", true).order("nome");
    if (error) throw error;
    form.cliente.replaceChildren(new Option("Escolha…", ""));
    data.forEach((c) => form.cliente.add(new Option(c.nome, c.id)));
    if (selecionar) form.cliente.value = selecionar;
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const { error } = await supabase.from("pagamento").insert({
      cliente_id: Number(form.cliente.value),
      data_pagamento: form.data.value,
      valor: Number(form.valor.value),
    });
    if (error) return msg("Erro ao salvar: " + error.message, "erro");
    msg("Pagamento salvo.", "ok");
    form.valor.value = "";
    hist.recarrega();
  });

  raiz.querySelector("#formCliente").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const { data, error } = await supabase.from("cliente").insert({ nome: f.nome.value.trim(), telefone: f.telefone.value.replace(/\D/g, "") || null }).select("id").single();
    if (error) return msg(error.code === "23505" ? "Esse cliente (ou telefone) já existe." : "Erro: " + error.message, "erro");
    f.reset();
    await carregaSelect(data.id);
    await atualizaHistorico();
    msg("Cliente adicionado.", "ok");
  });

  // a lista de clientes do histórico precisa saber dos novos; recria o componente quando muda
  let hist;
  async function atualizaHistorico() {
    const clientes = await carregaClientes();
    hist = historico({ clientes, podeEditar: await podeEditar() });
    raiz.querySelector("#hist").replaceChildren(hist.elemento);
  }
  await Promise.all([carregaSelect(), atualizaHistorico()]);
}
