import { JULGAMENTOS_PADRAO, escalaMaisProxima } from "./ahp.js";
import { supabase, buscaTudo } from "../supabase.js";

// Todos os pagamentos como { cliente, data: "AAAA-MM-DD", valor }.
export async function carregaPagamentos() {
  const linhas = await buscaTudo(() =>
    supabase.from("pagamento").select("id, data_pagamento, valor, cliente(nome)").order("id"));
  return linhas.map((p) => ({ cliente: p.cliente.nome, data: p.data_pagamento, valor: Number(p.valor) }));
}

export const ultimaData = (pagamentos) => pagamentos.reduce((m, p) => (p.data > m ? p.data : m), "");

// Julgamentos do AHP: os padrões, sobrepostos pelos que o usuário logado salvou.
export async function carregaJulgamentos() {
  const julg = { ...JULGAMENTOS_PADRAO };
  const { data } = await supabase.from("ahp_julgamento").select("criterio_a, criterio_b, valor");
  (data || []).forEach((j) => { julg[`${j.criterio_a}|${j.criterio_b}`] = escalaMaisProxima(Number(j.valor)); });
  return julg;
}

// Cadastro de clientes (com id e telefone), para telas que editam.
export async function carregaClientes() {
  const { data, error } = await supabase.from("cliente").select("id, nome, telefone, ativo").order("nome");
  if (error) throw error;
  return data;
}
