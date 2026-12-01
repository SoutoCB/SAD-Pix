// Holt-Winters aditivo (sem tendência), sazonalidade semanal, sobre o total diário recebido.
import { diaNum, isoDeDia, LIMITE_ATIPICO } from "./clientes.js";

export const PERIODO = 7;

// Série diária contínua (dias sem pagamento = 0), só com pagamentos regulares.
export function serieDiaria(pagamentos) {
  const reg = pagamentos.filter((p) => p.valor <= LIMITE_ATIPICO);
  if (!pagamentos.length) return { datas: [], valores: [], atipicos: 0 };
  const dias = pagamentos.map((p) => diaNum(p.data));
  const ini = Math.min(...dias), fim = Math.max(...dias);
  const valores = Array(fim - ini + 1).fill(0);
  for (const p of reg) valores[diaNum(p.data) - ini] += p.valor;
  return {
    datas: valores.map((_, i) => isoDeDia(ini + i)),
    valores,
    atipicos: pagamentos.length - reg.length,
  };
}

function ajusta(v, a, g) {
  const M = PERIODO;
  let l = v.slice(0, M).reduce((s, x) => s + x, 0) / M;
  const s = v.slice(0, M).map((x) => x - l);
  let sse = 0;
  for (let t = M; t < v.length; t++) {
    const i = t % M;
    sse += (v[t] - (l + s[i])) ** 2;
    const novo = a * (v[t] - s[i]) + (1 - a) * l;
    s[i] = g * (v[t] - novo) + (1 - g) * s[i];
    l = novo;
  }
  return { sse, l, s };
}

// Escolhe alfa e gama que minimizam o erro quadrático (grade grossa e depois refinamento).
export function otimiza(v) {
  let melhor = { sse: Infinity, a: 0.2, g: 0.2 };
  const busca = (as, gs) => {
    for (const a of as) for (const g of gs) {
      const { sse } = ajusta(v, a, g);
      if (sse < melhor.sse) melhor = { sse, a, g };
    }
  };
  const faixa = (de, ate, passo) => {
    const r = [];
    for (let x = de; x <= ate + 1e-9; x += passo) r.push(Math.min(Math.max(+x.toFixed(4), 0.01), 0.99));
    return r;
  };
  busca(faixa(0.05, 0.95, 0.05), faixa(0.05, 0.95, 0.05));
  const { a, g } = melhor;
  busca(faixa(a - 0.04, a + 0.04, 0.01), faixa(g - 0.04, g + 0.04, 0.01));
  return melhor;
}

// Previsão dos próximos h dias a partir da série v (precisa de pelo menos 2 semanas).
export function preve(v, h = 7) {
  const { a, g } = otimiza(v);
  const { l, s } = ajusta(v, a, g);
  return Array.from({ length: h }, (_, k) => Math.max(l + s[(v.length + k) % PERIODO], 0));
}

// Teste em janela móvel: toda segunda-feira (com >= 8 semanas de histórico), treina com o
// passado e prevê a semana seguinte; compara com a média simples. Erro = |previsto - real| / real.
export function backtest(datas, v, minDias = 56) {
  let nHW = 0, eHW = 0, eMedia = 0, vies = 0;
  for (let i = minDias; i + 7 <= v.length; i++) {
    if (new Date(diaNum(datas[i]) * 86400000).getUTCDay() !== 1) continue;
    const treino = v.slice(0, i);
    const real = v.slice(i, i + 7).reduce((s, x) => s + x, 0);
    if (real <= 0) continue;
    const prevHW = preve(treino, 7).reduce((s, x) => s + x, 0);
    const prevMedia = (treino.reduce((s, x) => s + x, 0) / treino.length) * 7;
    eHW += Math.abs(prevHW - real) / real;
    eMedia += Math.abs(prevMedia - real) / real;
    vies += prevHW - real;
    nHW++;
  }
  return nHW ? { semanas: nHW, erroHW: eHW / nHW, erroMedia: eMedia / nHW, viesSemanal: vies / nHW } : null;
}
