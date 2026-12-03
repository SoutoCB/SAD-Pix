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

const soma = (v) => v.reduce((x, y) => x + y, 0);
const diaSemanaSeg = (iso) => (new Date(diaNum(iso) * 86400000).getUTCDay() + 6) % 7;  // segunda = 0

// Teste em janela móvel: toda segunda-feira (com >= 8 semanas de histórico), treina só com o
// passado e prevê a semana seguinte; guarda também a média simples como referência.
export function detalheBacktest(datas, v, minDias = 56) {
  const semanas = [];
  for (let i = minDias; i + 7 <= v.length; i++) {
    if (diaSemanaSeg(datas[i]) !== 0) continue;
    const treino = v.slice(0, i), real = v.slice(i, i + 7), prev = preve(treino, 7);
    const mediaDia = soma(treino) / treino.length;
    semanas.push({ ini: datas[i], fim: datas[i + 6], datas: datas.slice(i, i + 7), real, prev, mediaDia,
      totalReal: soma(real), totalPrev: soma(prev), totalMedia: mediaDia * 7 });
  }
  return semanas;
}

export function resumoBacktest(semanas) {
  const uteis = semanas.filter((w) => w.totalReal > 0);
  if (!uteis.length) return null;
  const media = (f) => soma(uteis.map(f)) / uteis.length;
  const erroDia = soma(semanas.flatMap((w) => w.real.map((r, k) => Math.abs(w.prev[k] - r))));
  return {
    semanas: uteis.length,
    erroHW: media((w) => Math.abs(w.totalPrev - w.totalReal) / w.totalReal),
    erroMedia: media((w) => Math.abs(w.totalMedia - w.totalReal) / w.totalReal),
    wapeDiario: erroDia / soma(semanas.map((w) => w.totalReal)),
    viesSemanal: media((w) => w.totalPrev - w.totalReal),
  };
}

export function backtest(datas, v, minDias = 56) {
  return resumoBacktest(detalheBacktest(datas, v, minDias));
}

// Modelo ajustado com tudo o que a tela de explicação mostra: alfa, gama, nível atual,
// efeito de cada dia da semana (segunda a domingo) e a montagem da previsão do próximo dia.
export function modelo(datas, v) {
  const { a, g } = otimiza(v);
  const { l, s } = ajusta(v, a, g);
  const dow0 = diaSemanaSeg(datas[0]);
  const efeito = Array(PERIODO);
  for (let i = 0; i < PERIODO; i++) efeito[(dow0 + i) % PERIODO] = s[i];
  const n = v.length, k = n % PERIODO;
  return {
    alfa: a, gama: g, nivel: l, efeito,
    proximo: { data: isoDeDia(diaNum(datas[n - 1]) + 1), dia: (dow0 + n) % PERIODO, nivel: l, efeito: s[k], previsto: Math.max(l + s[k], 0) },
  };
}

// Alerta de queda (ou alta): compara o que entrou na semana com o que o modelo previu para ela,
// usando só o histórico anterior à segunda-feira daquela semana.
// - quarta a sábado: semana em andamento, comparada só nos dias já passados;
// - domingo: semana fechada; segunda e terça: ainda pouco dado, usa a semana anterior (fechada).
// A faixa de normalidade é o erro semanal médio do próprio modelo (mínimo de 10%), ampliada
// quando há menos dias na comparação, porque poucos dias oscilam mais.
export function alertaSemana(datas, v) {
  const n = v.length;
  if (n < 63) return null;
  const dow = diaSemanaSeg(datas[n - 1]);
  let ini, dias, tipo;
  if (dow >= 2 && dow <= 5) { dias = dow + 1; ini = n - dias; tipo = "parcial"; }
  else if (dow === 6) { dias = 7; ini = n - 7; tipo = "fechada"; }
  else { dias = 7; ini = n - (dow + 1) - 7; tipo = "fechada"; }
  if (ini < 56) return null;
  const prev = preve(v.slice(0, ini), 7).slice(0, dias);
  const real = v.slice(ini, ini + dias);
  const totalReal = soma(real), totalPrev = soma(prev);
  if (totalPrev <= 0) return null;
  const r = backtest(datas, v);
  const faixaSemana = Math.max(r ? r.erroHW : 0.1, 0.1);
  const faixa = faixaSemana * Math.sqrt(7 / dias);
  const desvio = (totalReal - totalPrev) / totalPrev;
  const nivel = desvio < -2 * faixa ? "queda-forte" : desvio < -faixa ? "queda" : desvio > faixa ? "alta" : "normal";
  return { tipo, ini: datas[ini], fim: datas[ini + dias - 1], dias, totalReal, totalPrev, desvio, faixa, nivel };
}
