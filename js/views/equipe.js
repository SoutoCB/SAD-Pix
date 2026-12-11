import { PROJETO, EQUIPE, SUPORTE } from "../equipe.js";
import { el } from "../lib/dom.js";

const iniciais = (nome) => nome.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join("");
const zap = (t) => { const d = t.replace(/\D/g, ""); return "https://wa.me/" + (d.length <= 11 ? "55" + d : d); };
const externo = (href, texto) => el("a", { href, target: "_blank", rel: "noopener noreferrer" }, texto);

function contatos(p) {
  const l = [];
  if (p.email) l.push(["E-mail", el("a", { href: "mailto:" + p.email }, p.email)]);
  if (p.whatsapp) l.push(["WhatsApp", externo(zap(p.whatsapp), p.whatsapp)]);
  if (p.github) l.push(["GitHub", externo(p.github, p.github.replace(/^https?:\/\/(www\.)?/, ""))]);
  if (p.linkedin) l.push(["LinkedIn", externo(p.linkedin, p.linkedin.replace(/^https?:\/\/(www\.)?/, ""))]);
  return el("dl", { class: "contatos" }, l.flatMap(([rot, valor]) => [el("dt", {}, rot), el("dd", {}, valor)]));
}

export async function render(raiz) {
  const projeto = el("section", { class: "bloco" },
    el("h2", {}, PROJETO.nome),
    el("p", {}, PROJETO.descricao),
    null);

  const membros = el("div", { class: "equipe-grade" }, EQUIPE.map((p) =>
    el("article", { class: "membro" },
      el("span", { class: "avatar", "aria-hidden": "true" }, iniciais(p.nome)),
      el("h3", {}, p.nome), el("p", { class: "funcao" }, p.funcao), contatos(p))));

  const suporte = el("section", { class: "bloco" }, el("h2", {}, "Dúvidas, erros e sugestões"), el("p", {}, SUPORTE.texto),
    SUPORTE.email ? el("p", {}, el("a", { class: "botao-link", href: "mailto:" + SUPORTE.email + "?subject=" + encodeURIComponent("Restaurante do Leão: dúvida ou sugestão") }, "Escrever para a equipe")) : null);

  raiz.append(projeto, el("h2", { class: "secao-titulo" }, EQUIPE.length > 1 ? "Quem desenvolveu" : "Desenvolvimento"), membros, suporte);
}
