// Curva ABC (Pareto): ordena os clientes pelo total pago e separa, pelo acumulado,
// A = os que juntos fazem até 80% do valor, B = próximos 15%, C = os 5% finais.
// Usa todos os pagamentos identificados (inclusive os de valor atípico), porque o
// objetivo é mostrar quem sustenta o faturamento.
import { NAO_IDENTIFICADO, diaNum } from "./clientes.js";

export const LIMITES = { A: 0.8, B: 0.95 };

export function curvaABC(pagamentos, desdeISO = "") {
  const por = new Map();
  for (const p of pagamentos) {
    if (p.cliente === NAO_IDENTIFICADO || (desdeISO && p.data < desdeISO)) continue;
    const c = por.get(p.cliente) || { cliente: p.cliente, total: 0, pagamentos: 0, dias: new Set(), ultimo: "" };
    c.total += p.valor; c.pagamentos++; c.dias.add(p.data); if (p.data > c.ultimo) c.ultimo = p.data;
    por.set(p.cliente, c);
  }
  const lista = [...por.values()].sort((a, b) => b.total - a.total);
  const geral = lista.reduce((s, c) => s + c.total, 0) || 1;
  let acum = 0;
  for (const c of lista) {
    const antes = acum / geral;       // classe pelo acumulado ANTES do cliente: o que cruza 80% ainda é A
    acum += c.total;
    c.pct = c.total / geral; c.acum = acum / geral; c.dias = c.dias.size;
    c.classe = antes < LIMITES.A ? "A" : antes < LIMITES.B ? "B" : "C";
  }
  const resumo = { total: geral === 1 && !lista.length ? 0 : geral, clientes: lista.length };
  for (const k of ["A", "B", "C"]) {
    const g = lista.filter((c) => c.classe === k);
    resumo[k] = { n: g.length, total: g.reduce((s, c) => s + c.total, 0), pct: g.reduce((s, c) => s + c.pct, 0) };
  }
  return { lista, resumo };
}

// ABC sobre os últimos N dias da base (a partir da última data registrada).
export const desde = (ultimaISO, dias) => new Date((diaNum(ultimaISO) - dias + 1) * 86400000).toISOString().slice(0, 10);
