import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm";
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Se não houver login ativo, volta para a tela de entrada.
export async function exigeLogin() {
  const { data } = await supabase.auth.getSession();
  if (!data.session) location.replace("index.html");
  return data.session;
}

// O Supabase limita cada consulta a 1000 linhas; esta função busca em páginas.
export async function buscaTudo(consulta) {
  const passo = 1000, linhas = [];
  for (let de = 0; ; de += passo) {
    const { data, error } = await consulta().range(de, de + passo - 1);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < passo) return linhas;
  }
}

// Quem está marcado como "leitor" (ex.: conta da professora) só consulta; o resto pode editar.
// A regra de verdade está no banco (supabase_permissoes.sql); aqui só escondemos os botões.
export async function podeEditar() {
  const { data } = await supabase.auth.getSession();
  return data.session?.user?.app_metadata?.papel !== "leitor";
}
