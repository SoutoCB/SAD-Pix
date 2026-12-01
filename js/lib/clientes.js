// Perfil de cada cliente a partir dos pagamentos (mesmas regras usadas na análise do projeto).
export const NAO_IDENTIFICADO = "Não identificado";
export const LIMITE_ATIPICO = 300;  // pagamento acima disso não entra em valores nem na série
export const PISO_DIAS = 7;         // ausência menor que isso nunca conta como "sumido"
export const MIN_DIAS_PAGOS = 3;    // histórico mínimo para ter um intervalo médio
export const MULT_SUMIDO = 2;       // sumido = sem pagar há mais de 2x o intervalo médio

export const diaNum = (iso) => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 86400000;
export const isoDeDia = (n) => new Date(n * 86400000).toISOString().slice(0, 10);

// Só considera pagamentos até a data de referência. Recência e intervalo usam todos os
// pagamentos; valor total e ticket médio usam só os regulares (<= LIMITE_ATIPICO).
export function perfilClientes(pagamentos, refISO) {
  const ref = diaNum(refISO);
  const por = new Map();
  for (const p of pagamentos) {
    if (p.cliente === NAO_IDENTIFICADO || p.data > refISO) continue;
    if (!por.has(p.cliente)) por.set(p.cliente, { dias: new Set(), regDias: new Set(), regValor: 0 });
    const c = por.get(p.cliente);
    c.dias.add(diaNum(p.data));
    if (p.valor <= LIMITE_ATIPICO) { c.regDias.add(diaNum(p.data)); c.regValor += p.valor; }
  }
  const perfis = [];
  for (const [cliente, c] of por) {
    const dias = [...c.dias].sort((a, b) => a - b);
    if (dias.length < MIN_DIAS_PAGOS) continue;
    const intervaloMedio = (dias[dias.length - 1] - dias[0]) / (dias.length - 1);
    perfis.push({
      cliente,
      valorTotal: c.regValor,
      diasPagos: dias.length,
      ticketMedio: c.regValor / Math.max(c.regDias.size, 1),
      intervaloMedio,
      diasSemPagar: ref - dias[dias.length - 1],
      ultimoDia: dias[dias.length - 1],
    });
  }
  return perfis;
}

export const ehSumido = (p) => p.diasSemPagar > Math.max(MULT_SUMIDO * p.intervaloMedio, PISO_DIAS);

// Clientes que devem pagar até 6 dias depois da data de referência: último pagamento + intervalo
// médio. Quem está sumido fica de fora (aparece na tela de clientes sumidos).
export function esperadosNaSemana(perfis, refISO) {
  const ref = diaNum(refISO);
  return perfis
    .filter((p) => !ehSumido(p))
    .map((p) => ({ ...p, esperado: p.ultimoDia + Math.round(p.intervaloMedio) }))
    .filter((p) => p.esperado <= ref + 6)
    .sort((a, b) => a.esperado - b.esperado);
}
