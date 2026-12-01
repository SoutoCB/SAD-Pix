import { supabase } from "../supabase.js";
import { reais, dataBR, hojeISO } from "../lib/formato.js";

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
        <button type="submit" class="secundario">Adicionar</button>
      </form>
    </section>
    <section class="cartao">
      <h2>Últimos pagamentos</h2>
      <table class="empilha"><thead><tr><th>Data</th><th>Cliente</th><th class="num">Valor</th></tr></thead><tbody id="ultimos"></tbody></table>
    </section>`;

  const form = raiz.querySelector("#form");
  const aviso = raiz.querySelector("#aviso");
  const msg = (texto, classe) => { aviso.textContent = texto; aviso.className = classe; };
  form.data.value = hojeISO();

  async function carregaClientes(selecionar) {
    const { data, error } = await supabase.from("cliente").select("id, nome").eq("ativo", true).order("nome");
    if (error) throw error;
    form.cliente.replaceChildren(new Option("Escolha…", ""));
    data.forEach((c) => form.cliente.add(new Option(c.nome, c.id)));
    if (selecionar) form.cliente.value = selecionar;
  }

  async function carregaUltimos() {
    const { data, error } = await supabase.from("pagamento")
      .select("id, data_pagamento, valor, cliente(nome)")
      .order("data_pagamento", { ascending: false }).order("id", { ascending: false }).limit(10);
    if (error) throw error;
    const corpo = raiz.querySelector("#ultimos");
    corpo.replaceChildren(...data.map((p) => {
      const tr = document.createElement("tr");
      [dataBR(p.data_pagamento), p.cliente?.nome ?? "", reais(p.valor)].forEach((t, i) => {
        const td = document.createElement("td");
        td.dataset.r = ["Data", "Cliente", "Valor"][i];
        if (i === 2) td.className = "num";
        td.textContent = t;
        tr.append(td);
      });
      return tr;
    }));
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
    await carregaUltimos();
  });

  raiz.querySelector("#formCliente").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const { data, error } = await supabase.from("cliente").insert({ nome: f.nome.value.trim() }).select("id").single();
    if (error) return msg(error.code === "23505" ? "Esse cliente já existe." : "Erro: " + error.message, "erro");
    f.reset();
    await carregaClientes(data.id);
    msg("Cliente adicionado.", "ok");
  });

  await Promise.all([carregaClientes(), carregaUltimos()]);
}
