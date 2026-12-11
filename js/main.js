import { supabase, exigeLogin } from "./supabase.js";
import { revela } from "./lib/animacao.js";

const telas = {
  painel:    { carrega: () => import("./views/painel.js"),    titulo: "Painel", sub: "O que entrou, o que vem por aí e quem pede atenção." },
  pagamento: { carrega: () => import("./views/pagamento.js"), titulo: "Registrar pagamento", sub: "Anote um Pix recebido." },
  previsao:  { carrega: () => import("./views/previsao.js"),  titulo: "Previsão semanal", sub: "Quanto deve entrar na próxima semana.", info: "#metodo" },
  metodo:    { carrega: () => import("./views/metodo.js"),    titulo: "Como funciona a previsão", sub: "A ideia do Holt-Winters e o quanto ele acerta nos seus dados.", pai: "previsao" },
  clientes:  { carrega: () => import("./views/clientes.js"),  titulo: "Clientes", sub: "Quem mais paga (curva ABC) e a ficha de cada cliente." },
  cliente:   { carrega: () => import("./views/cliente.js"),   titulo: "Ficha do cliente", sub: "", pai: "clientes" },
  sumidos:   { carrega: () => import("./views/sumidos.js"),   titulo: "Clientes sumidos", sub: "Quem contatar primeiro, ordenado pelo método AHP.", info: "#metodo-ahp" },
  "metodo-ahp": { carrega: () => import("./views/metodo-ahp.js"), titulo: "Como funciona o ranking AHP", sub: "Como os critérios viram pesos e os pesos viram a ordem de contato.", pai: "sumidos" },
  lucro:     { carrega: () => import("./views/lucro.js"),     titulo: "Calculadora de lucro", sub: "Receita de todas as fontes menos os custos, mês a mês." },
  dados:     { carrega: () => import("./views/dados.js"),     titulo: "Dados: duplicados e backup", sub: "Junte nomes repetidos e guarde uma cópia dos dados." },
  sobre:     { carrega: () => import("./views/sobre.js"),     titulo: "Como usar a ferramenta", sub: "Apresentação, o que cada tela responde e uma rotina de uso." },
  equipe:    { carrega: () => import("./views/equipe.js"),    titulo: "Equipe de desenvolvimento", sub: "Quem construiu a ferramenta e como falar com a equipe." },
  esperados: { carrega: () => import("./views/esperados.js"), titulo: "Pagamentos esperados", sub: "Clientes que costumam pagar nos próximos dias." },
};
const conteudo = document.getElementById("conteudo");
let versao = 0;

async function mostra() {
  const minha = ++versao;
  const [rota, ...resto] = location.hash.slice(1).split("/");
  const nome = rota in telas ? rota : "painel";
  let param = "";
  try { param = decodeURIComponent(resto.join("/")); } catch { param = resto.join("/"); }
  document.querySelectorAll("#menu a, .apoio a, .rodape a").forEach((a) =>
    a.classList.toggle("ativo", a.getAttribute("href") === "#" + (telas[nome].pai ?? nome)));
  const info = document.getElementById("info");
  info.hidden = !telas[nome].info;
  if (telas[nome].info) info.href = telas[nome].info;
  document.getElementById("titulo").textContent = telas[nome].titulo;
  document.getElementById("subtitulo").textContent = telas[nome].sub;
  document.title = telas[nome].titulo + " — Restaurante do Leão";
  const esqueleto = document.createElement("div");
  esqueleto.innerHTML = '<div class="esqueleto" style="height:150px;margin-bottom:14px"></div>' +
    '<div class="esqueleto" style="height:320px"></div>';
  conteudo.replaceChildren(esqueleto);
  scrollTo({ top: 0 });
  try {
    const tela = await telas[nome].carrega();
    const destino = document.createElement("div");
    await tela.render(destino, param, {
      titulo: (t, sub) => { if (minha !== versao) return; document.getElementById("titulo").textContent = t; document.getElementById("subtitulo").textContent = sub ?? ""; document.title = t + " — Restaurante do Leão"; },
    });
    if (minha !== versao) return;  // o usuário trocou de tela no meio
    conteudo.replaceChildren(...destino.childNodes);
    revela(conteudo);
  } catch (e) {
    if (minha !== versao) return;
    const p = document.createElement("p");
    p.className = "erro";
    p.textContent = "Erro ao carregar a tela: " + (e.message || e);
    conteudo.replaceChildren(p);
  }
}

document.getElementById("sair").addEventListener("click", async () => {
  await supabase.auth.signOut();
  location.replace("index.html");
});

const sessao = await exigeLogin();
document.getElementById("usuario").textContent = sessao?.user?.email ?? "";
window.addEventListener("hashchange", mostra);
mostra();
