// Indicadores do painel (funções puras sobre a lista de pagamentos).
import { NAO_IDENTIFICADO, diaNum } from "./clientes.js";

const identificado = (p) => p.cliente !== NAO_IDENTIFICADO;
export const mesDe = (iso) => iso.slice(0, 7);
export const mesesDisponiveis = (pag) => [...new Set(pag.map((p) => mesDe(p.data)))].sort();
const diasNoMes = (mes) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).getUTCDate();
export const mesAnterior = (mes) =>
  new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
const variacao = (atual, antes) => (antes > 0 ? (atual - antes) / antes : null);

function agrega(lista) {
  const dias = new Map();                       // cliente -> dias distintos em que pagou
  let total = 0;
  for (const p of lista) {
    total += p.valor;
    if (!identificado(p)) continue;
    if (!dias.has(p.cliente)) dias.set(p.cliente, new Set());
    dias.get(p.cliente).add(p.data);
  }
  return {
    total, n: lista.length, ticket: lista.length ? total / lista.length : 0,
    ativos: dias.size, recorrentes: [...dias.values()].filter((s) => s.size >= 2).length,
  };
}

const doMes = (pag, mes, ate) => pag.filter((p) => mesDe(p.data) === mes && +p.data.slice(8) <= ate);

// Resumo de um mês até o último dia com dados (mês completo se não for o último mês da base),
// comparado com o mesmo trecho do mês anterior.
export function resumoMes(pag, mes, ultima) {
  const meses = mesesDisponiveis(pag);
  const dLim = mes < mesDe(ultima) ? diasNoMes(mes) : +ultima.slice(8);
  const atual = agrega(doMes(pag, mes, dLim));
  const ant = mesAnterior(mes);
  const temAnt = meses.includes(ant);
  const antes = agrega(doMes(pag, ant, Math.min(dLim, diasNoMes(ant))));

  const primeira = new Map();                   // primeira data de cada cliente na base
  for (const p of pag) if (identificado(p) && (!primeira.has(p.cliente) || p.data < primeira.get(p.cliente))) primeira.set(p.cliente, p.data);
  const primeiroMes = meses[0] === mes;
  const novos = primeiroMes ? null : [...primeira.values()].filter((d) => mesDe(d) === mes && +d.slice(8) <= dLim).length;

  const diario = Array(dLim).fill(0);
  for (const p of doMes(pag, mes, dLim)) diario[+p.data.slice(8) - 1] += p.valor;

  return {
    mes, dLim, diasNoMes: diasNoMes(mes), ref: `${mes}-${String(dLim).padStart(2, "0")}`,
    ...atual, novos, primeiroMes, diario, anterior: temAnt ? { mes: ant, ...antes } : null,
    delta: temAnt ? {
      total: variacao(atual.total, antes.total), n: variacao(atual.n, antes.n),
      ticket: variacao(atual.ticket, antes.ticket), ativos: variacao(atual.ativos, antes.ativos),
    } : null,
  };
}

export function totaisMensais(pag) {
  const m = new Map();
  for (const p of pag) {
    const x = m.get(mesDe(p.data)) || { mes: mesDe(p.data), total: 0, n: 0 };
    x.total += p.valor; x.n++; m.set(x.mes, x);
  }
  return [...m.values()].sort((a, b) => (a.mes < b.mes ? -1 : 1));
}

export function topClientes(pag, mes, dLim, k = 8) {
  const m = new Map();
  for (const p of doMes(pag, mes, dLim)) if (identificado(p)) m.set(p.cliente, (m.get(p.cliente) || 0) + p.valor);
  return [...m].map(([cliente, total]) => ({ cliente, total })).sort((a, b) => b.total - a.total).slice(0, k);
}

// Média diária por dia da semana (segunda a domingo) na série regular.
export function mediaPorDiaSemana(datas, valores) {
  const soma = Array(7).fill(0), qtd = Array(7).fill(0);
  datas.forEach((d, i) => {
    const k = (new Date(diaNum(d) * 86400000).getUTCDay() + 6) % 7;
    soma[k] += valores[i]; qtd[k]++;
  });
  return soma.map((s, k) => (qtd[k] ? s / qtd[k] : 0));
}

// Últimos n blocos de 7 dias terminando na última data da série.
export function blocosSemanais(datas, valores, n = 12) {
  const blocos = [];
  for (let fim = valores.length; fim - 7 >= 0 && blocos.length < n; fim -= 7) {
    blocos.unshift({ ini: datas[fim - 7], fim: datas[fim - 1], total: valores.slice(fim - 7, fim).reduce((s, x) => s + x, 0) });
  }
  return blocos;
}

// Total acumulado dia a dia dentro do mês (todos os pagamentos).
export function acumuladoMes(pag, mes, dLim) {
  const dia = Array(dLim).fill(0);
  for (const p of doMes(pag, mes, dLim)) dia[+p.data.slice(8) - 1] += p.valor;
  let acc = 0;
  return dia.map((v) => (acc += v));
}

// Quantidade e total de pagamentos por faixa de valor.
const FAIXAS = [["Até 20", 0, 20], ["20 a 50", 20, 50], ["50 a 100", 50, 100], ["100 a 300", 100, 300], ["Mais de 300", 300, Infinity]];
export function faixasDeValor(pag, mes, dLim) {
  const lista = doMes(pag, mes, dLim);
  return FAIXAS.map(([rotulo, de, ate]) => {
    const sel = lista.filter((p) => p.valor > de && p.valor <= ate);
    return { rotulo, n: sel.length, total: sel.reduce((s, p) => s + p.valor, 0) };
  });
}

// De onde vem o valor do mês: clientes que pagaram em 2 dias ou mais, em 1 dia só, e sem nome.
export function composicaoMes(pag, mes, dLim) {
  const por = new Map();
  let semNome = 0, nSemNome = 0;
  for (const p of doMes(pag, mes, dLim)) {
    if (!identificado(p)) { semNome += p.valor; nSemNome++; continue; }
    const c = por.get(p.cliente) || { dias: new Set(), total: 0 };
    c.dias.add(p.data); c.total += p.valor; por.set(p.cliente, c);
  }
  const grupo = (f) => { const l = [...por.values()].filter(f); return { total: l.reduce((s, c) => s + c.total, 0), clientes: l.length }; };
  return { recorrentes: grupo((c) => c.dias.size >= 2), ocasionais: grupo((c) => c.dias.size < 2), semNome: { total: semNome, pagamentos: nSemNome } };
}

export const diasDoMes = diasNoMes;
