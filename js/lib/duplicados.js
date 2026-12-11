// Procura cadastros que parecem ser a mesma pessoa (erro de digitação, nome abreviado).
import { NAO_IDENTIFICADO } from "./clientes.js";

export const normaliza = (n) => n.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length];
}

// Retorna pares { a, b, motivo, forca } (forca 1 = quase certo, 2 = possível), mais fortes primeiro.
export function acharDuplicados(clientes) {
  const lista = clientes.filter((c) => c.nome !== NAO_IDENTIFICADO).map((c) => ({ c, n: normaliza(c.nome) }));
  const pares = [];
  for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
    const x = lista[i], y = lista[j];
    let motivo = null, forca = 0;
    if (x.n.replace(/ /g, "") === y.n.replace(/ /g, "")) { motivo = "Mesmo nome com espaços ou acentos diferentes"; forca = 1; }
    else {
      const menor = Math.min(x.n.length, y.n.length), dist = distancia(x.n, y.n);
      if (menor >= 5 && dist <= (menor >= 9 ? 2 : 1)) { motivo = "Nomes quase iguais, parece erro de digitação"; forca = 1; }
      else {
        const [curto, longo] = x.n.length <= y.n.length ? [x.n, y.n] : [y.n, x.n];
        if (curto.length >= 4 && (longo.startsWith(curto + " ") || longo.endsWith(" " + curto))) { motivo = "Um nome está dentro do outro, pode ser o nome abreviado"; forca = 2; }
      }
    }
    if (motivo) pares.push({ a: x.c, b: y.c, motivo, forca });
  }
  return pares.sort((p, q) => p.forca - q.forca || p.a.nome.localeCompare(q.a.nome));
}
