import { supabase, exigeLogin } from "./supabase.js";
import { revela } from "./lib/animacao.js";

const telas = {
  painel:    { carrega: () => import("./views/painel.js"),    titulo: "Painel", sub: "O que entrou, o que vem por aí e quem pede atenção." },
  pagamento: { carrega: () => import("./views/pagamento.js"), titulo: "Registrar pagamento", sub: "Anote um Pix recebido." },
  previsao:  { carrega: () => import("./views/previsao.js"),  titulo: "Previsão semanal", sub: "Quanto deve entrar na próxima semana." },
  sumidos:   { carrega: () => import("./views/sumidos.js"),   titulo: "Clientes sumidos", sub: "Quem contatar primeiro, ordenado pelo método AHP." },
  esperados: { carrega: () => import("./views/esperados.js"), titulo: "Pagamentos esperados", sub: "Clientes que costumam pagar nos próximos dias." },
};
const conteudo = document.getElementById("conteudo");
let versao = 0;

async function mostra() {
  const minha = ++versao;
  const nome = location.hash.slice(1) in telas ? location.hash.slice(1) : "painel";
  document.querySelectorAll("#menu a").forEach((a) =>
    a.classList.toggle("ativo", a.getAttribute("href") === "#" + nome));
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
    await tela.render(destino);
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
