// Ajudantes para montar a página sem innerHTML (nomes de clientes entram só como texto).
export function el(tag, attrs = {}, ...filhos) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v);
  }
  e.append(...filhos.flat().filter((f) => f != null));
  return e;
}

// cabecalho: [{ t: "Texto", num: true? }]; linhas: arrays de textos.
// No celular a tabela vira uma lista de cartões (cada célula mostra o título da sua coluna).
export function tabela(cabecalho, linhas) {
  const classe = (c) => (c.num ? "num" : "");
  return el("div", { class: "rolagem" }, el("table", { class: "empilha" },
    el("thead", {}, el("tr", {}, cabecalho.map((c) => el("th", { class: classe(c) }, c.t)))),
    el("tbody", {}, linhas.map((l) =>
      el("tr", {}, l.map((t, i) => el("td", { class: classe(cabecalho[i]), "data-r": cabecalho[i].t }, t instanceof Node ? t : String(t))))))));
}
