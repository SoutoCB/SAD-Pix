// AHP: pesos a partir de comparações par a par (escala de Saaty), razão de consistência e ranking.
export const CRITERIOS = [
  { id: "valor_total", nome: "Valor total" },
  { id: "frequencia", nome: "Frequência" },
  { id: "ticket_medio", nome: "Ticket médio" },
  { id: "dias_sem_pagar", nome: "Dias sem pagar" },  // critério de custo: menos dias = melhor
];
const nome = Object.fromEntries(CRITERIOS.map((c) => [c.id, c.nome]));

// Cada par é guardado numa só direção (a < b em ordem alfabética), como na tabela ahp_julgamento.
export const PARES = [
  ["dias_sem_pagar", "frequencia"], ["dias_sem_pagar", "ticket_medio"], ["dias_sem_pagar", "valor_total"],
  ["frequencia", "ticket_medio"], ["frequencia", "valor_total"], ["ticket_medio", "valor_total"],
];
export const nomePar = ([a, b]) => `${nome[a]} × ${nome[b]}`;
export const chavePar = ([a, b]) => `${a}|${b}`;

// valor = quanto o critério da esquerda é mais importante que o da direita.
export const JULGAMENTOS_PADRAO = {
  "dias_sem_pagar|frequencia": 1 / 2, "dias_sem_pagar|ticket_medio": 2, "dias_sem_pagar|valor_total": 1 / 3,
  "frequencia|ticket_medio": 3, "frequencia|valor_total": 1 / 2, "ticket_medio|valor_total": 1 / 4,
};

// Valores possíveis da escala de Saaty: 9, 8, ..., 2, 1, 1/2, ..., 1/9.
export const ESCALA = [9, 8, 7, 6, 5, 4, 3, 2, 1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6, 1 / 7, 1 / 8, 1 / 9];
export const rotuloEscala = (v) => (v >= 1 ? String(Math.round(v)) : `1/${Math.round(1 / v)}`);
export const escalaMaisProxima = (v) =>
  ESCALA.reduce((m, e) => (Math.abs(Math.log(e / v)) < Math.abs(Math.log(m / v)) ? e : m));

export function montaMatriz(julgamentos) {
  const ids = CRITERIOS.map((c) => c.id);
  const A = ids.map(() => ids.map(() => 1));
  for (const par of PARES) {
    const v = julgamentos[chavePar(par)];
    const i = ids.indexOf(par[0]), j = ids.indexOf(par[1]);
    A[i][j] = v;
    A[j][i] = 1 / v;
  }
  return A;
}

// Pesos pelo autovetor principal (método das potências), CI e CR (RI de Saaty).
const RI = { 1: 0, 2: 0, 3: 0.58, 4: 0.9, 5: 1.12 };
export function calculaPesos(A) {
  const n = A.length;
  let w = Array(n).fill(1 / n);
  for (let k = 0; k < 500; k++) {
    const x = A.map((linha) => linha.reduce((s, a, j) => s + a * w[j], 0));
    const soma = x.reduce((s, v) => s + v, 0);
    w = x.map((v) => v / soma);
  }
  const lambda = A.map((linha, i) => linha.reduce((s, a, j) => s + a * w[j], 0) / w[i])
    .reduce((s, v) => s + v, 0) / n;
  const ci = (lambda - n) / (n - 1);
  return { pesos: w, lambda, ci, cr: RI[n] ? ci / RI[n] : 0 };
}

// Nota de cada cliente: soma dos pesos x participação do cliente em cada critério.
export function pontua(perfis, pesos) {
  const soma = (f) => perfis.reduce((s, p) => s + f(p), 0) || 1;
  const tot = {
    valor_total: soma((p) => p.valorTotal),
    frequencia: soma((p) => p.diasPagos),
    ticket_medio: soma((p) => p.ticketMedio),
    dias_sem_pagar: soma((p) => 1 / p.diasSemPagar),
  };
  const w = Object.fromEntries(CRITERIOS.map((c, i) => [c.id, pesos[i]]));
  return perfis
    .map((p) => ({
      ...p,
      nota: w.valor_total * p.valorTotal / tot.valor_total +
            w.frequencia * p.diasPagos / tot.frequencia +
            w.ticket_medio * p.ticketMedio / tot.ticket_medio +
            w.dias_sem_pagar * (1 / p.diasSemPagar) / tot.dias_sem_pagar,
    }))
    .sort((a, b) => b.nota - a.nota);
}
