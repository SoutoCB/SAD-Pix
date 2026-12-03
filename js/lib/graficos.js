// Gráficos em SVG puro (sem biblioteca): barras, linhas/áreas, calendário de calor, rosca,
// mini barras e lista de barras. Cores vêm de variáveis CSS (--s1, --s2, --s3), claras e escuras.
import { el } from "./dom.js";
import { semMovimento } from "./animacao.js";

const NS = "http://www.w3.org/2000/svg";
function s(tag, attrs = {}, ...filhos) {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...filhos.flat().filter((f) => f != null));
  return e;
}

// ---- dica ao passar o mouse, focar ou tocar ----
let caixa, timer;
function dica() {
  if (!caixa) {
    caixa = el("div", { class: "dica", role: "tooltip" });
    caixa.hidden = true;
    document.body.append(caixa);
  }
  return caixa;
}
function mostraDica(texto, x, y) {
  clearTimeout(timer);
  const c = dica();
  c.textContent = texto; c.hidden = false;
  c.style.left = Math.min(Math.max(8, x - c.offsetWidth / 2), innerWidth - c.offsetWidth - 8) + "px";
  c.style.top = Math.max(8, y - c.offsetHeight - 14) + "px";
}
function escondeDica(depois = 0) { clearTimeout(timer); timer = setTimeout(() => { dica().hidden = true; }, depois); }
function ligaDica(alvo, texto) {
  const move = (e) => mostraDica(texto, e.clientX, e.clientY);
  alvo.addEventListener("pointermove", move);
  alvo.addEventListener("pointerdown", move);
  alvo.addEventListener("pointerleave", (e) => escondeDica(e.pointerType === "touch" ? 1800 : 0));
  alvo.addEventListener("focus", () => { const r = alvo.getBoundingClientRect(); mostraDica(texto, r.left + r.width / 2, r.top); });
  alvo.addEventListener("blur", () => escondeDica());
}

// Redesenha quando a largura muda (o texto não deforma). A animação só roda na primeira vez.
function desenhaEm(container, fn) {
  let ultimo = 0, primeira = true;
  const desenha = () => {
    const w = Math.floor(container.clientWidth);
    if (!w || w === ultimo) return;
    ultimo = w;
    container.replaceChildren(fn(w, primeira && !semMovimento));
    primeira = false;
  };
  new ResizeObserver(desenha).observe(container);
  desenha();
}

export const compacto = (v) =>
  v >= 1000 ? (v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " mil" : String(Math.round(v));

function ticksBonitos(max, n = 4) {
  const bruto = max / n, pot = 10 ** Math.floor(Math.log10(bruto)), f = bruto / pot;
  const passo = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * pot;
  const ticks = [];
  for (let t = 0; t <= Math.ceil(max / passo) * passo + 1e-9; t += passo) ticks.push(t);
  return ticks;
}

function eixoY(svg, ticks, y, m, W) {
  ticks.forEach((t) => svg.append(
    s("line", { x1: m.e, x2: W - m.d, y1: y(t), y2: y(t), class: "grade-linha" }),
    s("text", { x: m.e - 8, y: y(t) + 4, "text-anchor": "end", class: "eixo" }, compacto(t))));
}

// ---------- barras verticais ----------
function caminhoBarra(x, topo, largura, base) {
  const h = base - topo, r = Math.min(4, h / 2, largura / 2);
  return `M${x},${base} V${topo + r} Q${x},${topo} ${x + r},${topo} H${x + largura - r} ` +
         `Q${x + largura},${topo} ${x + largura},${topo + r} V${base} Z`;
}

let contador = 0;
// dados: [{ rotulo, valor, tipo?: "destaque"|"previsto", rotuloValor?, dica }]
export function barras(container, { dados, altura = 230, titulo = "Gráfico de barras" }) {
  desenhaEm(container, (W, anima) => {
    const id = "hach" + ++contador;
    const m = { e: 40, d: 6, t: 20, b: 26 };
    const iw = W - m.e - m.d, ih = altura - m.t - m.b;
    const ticks = ticksBonitos(Math.max(...dados.map((d) => d.valor), 1));
    const topo = ticks[ticks.length - 1];
    const y = (v) => m.t + ih - (v / topo) * ih;
    const banda = iw / dados.length, bw = Math.min(Math.max(banda * 0.6, 6), 40);
    const salto = Math.ceil((Math.max(...dados.map((d) => d.rotulo.length)) * 6.5 + 12) / banda);

    const svg = s("svg", { width: W, height: altura, viewBox: `0 0 ${W} ${altura}`, role: "img", "aria-label": titulo, class: anima ? "anima" : "" },
      s("defs", {}, s("pattern", { id, width: 6, height: 6, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
        s("line", { x1: 0, y1: 0, x2: 0, y2: 6, class: "hach-linha", "stroke-width": 3 }))));
    eixoY(svg, ticks, y, m, W);
    dados.forEach((d, i) => {
      const x0 = m.e + i * banda, x = x0 + (banda - bw) / 2;
      let barra = null;
      if (d.valor > 0) {
        barra = s("path", { d: caminhoBarra(x, y(d.valor), bw, m.t + ih), class: "barra " + (d.tipo || ""), style: `--k:${i}` });
        if (d.tipo === "previsto") barra.setAttribute("style", `--k:${i};fill:url(#${id})`);
        svg.append(barra);
      }
      if (d.rotuloValor) svg.append(s("text", { x: x + bw / 2, y: y(d.valor) - 6, class: "valor-barra" }, d.rotuloValor));
      if ((dados.length - 1 - i) % salto === 0) {
        svg.append(s("text", { x: x0 + banda / 2, y: altura - 8, "text-anchor": "middle", class: "eixo" }, d.rotulo));
      }
      const alvo = s("rect", { x: x0, y: m.t, width: banda, height: ih, class: "hit", tabindex: 0, "aria-label": d.dica });
      ligaDica(alvo, d.dica);
      if (barra && !d.tipo) {
        alvo.addEventListener("pointerenter", () => barra.classList.add("sel"));
        alvo.addEventListener("pointerleave", () => barra.classList.remove("sel"));
      }
      svg.append(alvo);
    });
    return svg;
  });
}

// ---------- linhas e áreas ----------
// series: [{ nome, classe: "s1"|"s2"|"s3", valores: [n números ou null], area?, tracejado?, rotuloFinal? }]
export function linhas(container, { n, rotuloX, series, dica: textoDica, altura = 260, titulo = "Gráfico de linhas" }) {
  desenhaEm(container, (W, anima) => {
    const id = "grad" + ++contador;
    const m = { e: 44, d: 16, t: 18, b: 26 };
    const iw = W - m.e - m.d, ih = altura - m.t - m.b;
    const todos = series.flatMap((x) => x.valores.filter((v) => v != null));
    const ticks = ticksBonitos(Math.max(...todos, 1));
    const topo = ticks[ticks.length - 1];
    const x = (i) => m.e + (n <= 1 ? 0 : (i / (n - 1)) * iw);
    const y = (v) => m.t + ih - (v / topo) * ih;
    const svg = s("svg", { width: W, height: altura, viewBox: `0 0 ${W} ${altura}`, role: "img", "aria-label": titulo, class: anima ? "anima" : "" },
      s("defs", {}, s("linearGradient", { id, x1: 0, y1: 0, x2: 0, y2: 1 },
        s("stop", { offset: "0%", class: "grad-topo" }), s("stop", { offset: "100%", class: "grad-base" }))));
    eixoY(svg, ticks, y, m, W);

    const passo = Math.max(1, Math.ceil(64 / (iw / Math.max(n - 1, 1))));
    for (let i = n - 1; i >= 0; i -= passo) {
      svg.append(s("text", { x: x(i), y: altura - 8, "text-anchor": i === 0 ? "start" : "middle", class: "eixo" }, rotuloX(i)));
    }

    // trechos contínuos (sem valores nulos) de cada série
    const trechos = (sr) => {
      const out = []; let atual = [];
      sr.valores.forEach((v, i) => { if (v == null) { if (atual.length) out.push(atual); atual = []; } else atual.push([x(i), y(v)]); });
      if (atual.length) out.push(atual);
      return out;
    };
    series.forEach((sr) => {
      trechos(sr).forEach((pts) => {
        const d = pts.map(([px, py], k) => `${k ? "L" : "M"}${px.toFixed(1)},${py.toFixed(1)}`).join(" ");
        if (sr.area && pts.length > 1) {
          svg.append(s("path", { d: `${d} L${pts[pts.length - 1][0]},${m.t + ih} L${pts[0][0]},${m.t + ih} Z`, class: `area ${sr.classe}`, style: `fill:url(#${id})` }));
        }
        svg.append(s("path", { d, class: `linha ${sr.classe}${sr.tracejado ? " tracejado" : ""}`, ...(sr.tracejado ? {} : { pathLength: 1 }) }));
      });
      const ultimoI = sr.valores.map((v) => v != null).lastIndexOf(true);
      if (ultimoI >= 0 && sr.rotuloFinal) {
        const px = x(ultimoI), py = y(sr.valores[ultimoI]);
        svg.append(s("circle", { cx: px, cy: py, r: 4.5, class: `ponto ${sr.classe}` }),
          s("text", { x: Math.min(px, W - m.d), y: sr.abaixo ? py + 20 : py - 10, style: `text-anchor:${px > W - 110 ? "end" : "middle"}`, class: "valor-barra" }, sr.rotuloFinal));
      }
    });

    // cursor: linha vertical, pontos e dica
    const cruz = s("line", { y1: m.t, y2: m.t + ih, class: "cruz", visibility: "hidden" });
    const pontos = series.map((sr) => s("circle", { r: 4.5, class: `ponto ${sr.classe}`, visibility: "hidden" }));
    const alvo = s("rect", { x: m.e, y: m.t, width: iw, height: ih, class: "hit", tabindex: 0, "aria-label": titulo });
    const mostra = (cx, cy, i) => {
      cruz.setAttribute("x1", x(i)); cruz.setAttribute("x2", x(i)); cruz.setAttribute("visibility", "visible");
      pontos.forEach((p, k) => {
        const v = series[k].valores[i];
        if (v == null) p.setAttribute("visibility", "hidden");
        else { p.setAttribute("cx", x(i)); p.setAttribute("cy", y(v)); p.setAttribute("visibility", "visible"); }
      });
      mostraDica(textoDica(i), cx, cy);
    };
    const indice = (e) => Math.max(0, Math.min(n - 1, Math.round(((e.clientX - alvo.getBoundingClientRect().left) / iw) * (n - 1))));
    const sai = (e) => { cruz.setAttribute("visibility", "hidden"); pontos.forEach((p) => p.setAttribute("visibility", "hidden")); escondeDica(e.pointerType === "touch" ? 1800 : 0); };
    alvo.addEventListener("pointermove", (e) => mostra(e.clientX, e.clientY, indice(e)));
    alvo.addEventListener("pointerdown", (e) => mostra(e.clientX, e.clientY, indice(e)));
    alvo.addEventListener("pointerleave", sai);
    svg.append(cruz, ...pontos, alvo);
    return svg;
  });
}

// Legenda em HTML: quadradinho (ou traço) + nome.
export function legenda(itens) {
  return el("div", { class: "legenda" }, itens.map((i) =>
    el("span", {}, el("i", { class: `chave ${i.classe}${i.tracejado ? " tracejado" : ""}` }), i.nome)));
}

// ---------- calendário de calor ----------
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const dowSegunda = (iso) => (new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7;
const dd = (iso) => iso.slice(8) + "/" + iso.slice(5, 7);
// dias: [{ data: "AAAA-MM-DD", valor }] contínuos. Cada coluna é uma semana (segunda a domingo).
export function calendario(container, { dias, formatoValor, titulo = "Calendário de recebimentos" }) {
  desenhaEm(container, (W, anima) => {
    const desloc = dowSegunda(dias[0].data), cols = Math.ceil((desloc + dias.length) / 7);
    const e = 34, topo = 18;
    const folga = cols > 14 ? 3 : 4;
    const lado = Math.max(12, Math.min(38, Math.floor((W - e - folga * (cols - 1)) / cols)));
    const altura = topo + 7 * (lado + folga) - folga;
    const positivos = dias.map((d) => d.valor).filter((v) => v > 0).sort((a, b) => a - b);
    const maximo = positivos[Math.floor(positivos.length * 0.95)] || 1;
    const svg = s("svg", { width: e + cols * (lado + folga), height: altura, role: "img", "aria-label": titulo, class: anima ? "anima" : "" });
    [0, 2, 4, 6].forEach((k) => svg.append(s("text", { x: 0, y: topo + k * (lado + folga) + lado / 2 + 4, class: "eixo" }, DIAS[k].slice(0, 3))));
    dias.forEach((d, i) => {
      const col = Math.floor((desloc + i) / 7), lin = (desloc + i) % 7;
      const cx = e + col * (lado + folga), cy = topo + lin * (lado + folga);
      if (d.data.endsWith("-01") || i === 0) {
        const nome = new Date(d.data + "T00:00:00Z").toLocaleDateString("pt-BR", { month: "short", timeZone: "UTC" }).replace(".", "");
        svg.append(s("text", { x: cx, y: 11, class: "eixo" }, nome));
      }
      const nivel = d.valor > 0 ? 0.16 + 0.84 * Math.sqrt(Math.min(d.valor / maximo, 1)) : 0;
      const celula = s("rect", { x: cx, y: cy, width: lado, height: lado, rx: Math.min(5, lado / 4),
        class: "celula" + (d.valor > 0 ? "" : " zero"), style: `--k:${col};${d.valor > 0 ? `fill-opacity:${nivel.toFixed(2)}` : ""}`, tabindex: 0,
        "aria-label": `${dd(d.data)}: ${formatoValor(d.valor)}` });
      ligaDica(celula, `${DIAS[lin][0].toUpperCase() + DIAS[lin].slice(1)}, ${dd(d.data)}\n${d.valor > 0 ? formatoValor(d.valor) : "Sem recebimentos"}`);
      svg.append(celula);
    });
    const escala = el("div", { class: "escala-calor" }, "menos",
      [0.16, 0.38, 0.6, 0.8, 1].map((o) => el("i", { style: `opacity:${o}` })), "mais");
    return el("div", { class: "calendario" }, svg, escala);
  });
}

// ---------- rosca ----------
// fatias: [{ rotulo, valor, classe: "s1"|"s2"|"s3"|"neutro", detalhe }]
export function rosca(container, { fatias, centroValor, centroRotulo, formatoValor }) {
  const total = fatias.reduce((a, f) => a + f.valor, 0) || 1;
  const pct = (x) => (x > 0 && x < 0.005 ? "<1%" : Math.round(x * 100) + "%");
  desenhaEm(container, (W, anima) => {
    const lado = Math.min(190, W), r = lado / 2 - 15, C = 2 * Math.PI * r;
    const svg = s("svg", { width: lado, height: lado, viewBox: `0 0 ${lado} ${lado}`, role: "img", "aria-label": "Composição do valor recebido", class: anima ? "anima" : "" });
    svg.append(s("circle", { cx: lado / 2, cy: lado / 2, r, class: "rosca-fundo", "stroke-width": 26 }));
    let acc = 0;
    fatias.forEach((f, i) => {
      const comp = (f.valor / total) * C;
      if (comp <= 0) return;
      const vis = Math.max(comp - (fatias.length > 1 ? 3 : 0), 0.5);
      const arco = s("circle", { cx: lado / 2, cy: lado / 2, r, class: `rosca-arco ${f.classe}`, "stroke-width": 26,
        "stroke-dasharray": `${vis} ${C - vis}`, "stroke-dashoffset": -acc, transform: `rotate(-90 ${lado / 2} ${lado / 2})`,
        style: `--C:${C};--k:${i}`, tabindex: 0, "aria-label": `${f.rotulo}: ${formatoValor(f.valor)}` });
      ligaDica(arco, `${f.rotulo}\n${formatoValor(f.valor)} (${pct(f.valor / total)})${f.detalhe ? "\n" + f.detalhe : ""}`);
      svg.append(arco);
      acc += comp;
    });
    svg.append(s("text", { x: lado / 2, y: lado / 2 + 2, "text-anchor": "middle", class: "rosca-valor" }, centroValor),
      s("text", { x: lado / 2, y: lado / 2 + 20, "text-anchor": "middle", class: "eixo" }, centroRotulo));
    const lista = el("ul", { class: "legenda-lista" }, fatias.map((f) => el("li", {},
      el("i", { class: `chave ${f.classe}` }),
      el("span", {}, el("strong", {}, f.rotulo), el("small", {}, `${formatoValor(f.valor)} · ${pct(f.valor / total)}`)))));
    return el("div", { class: "rosca-caixa" }, svg, lista);
  });
}

// ---------- barrinhas e lista ----------
export function miniBarras(container, valores, altura = 56) {
  desenhaEm(container, (W, anima) => {
    const max = Math.max(...valores, 1), banda = W / valores.length, bw = Math.max(banda - 2, 1.5);
    const svg = s("svg", { width: W, height: altura, viewBox: `0 0 ${W} ${altura}`, "aria-hidden": "true", class: anima ? "anima" : "" });
    valores.forEach((v, i) => {
      const h = v > 0 ? Math.max((v / max) * altura, 2) : 0;
      if (h) svg.append(s("rect", { x: i * banda, y: altura - h, width: bw, height: h, rx: Math.min(2, bw / 2), class: "mini-barra", style: `--k:${i}` }));
    });
    return svg;
  });
}

// dados: [{ rotulo, valor, texto, dica }]
export function listaBarras(dados) {
  const max = Math.max(...dados.map((d) => d.valor), 1);
  return el("div", { class: "lista-barras" }, dados.map((d, i) =>
    el("div", { class: "lb", title: d.dica || "" },
      el("span", { class: "nome" }, d.rotulo),
      el("div", { class: "trilho" }, el("div", { style: `width:${((100 * d.valor) / max).toFixed(1)}%;--k:${i}` })),
      el("span", { class: "v" }, d.texto))));
}

// Barras que partem do centro: valores positivos para a direita, negativos para a esquerda.
// dados: [{ rotulo, valor, texto, dica }]
export function barrasDivergentes(dados) {
  const max = Math.max(...dados.map((d) => Math.abs(d.valor)), 1);
  return el("div", { class: "dv" }, dados.map((d, i) => {
    const pct = (50 * Math.abs(d.valor)) / max;
    const lado = d.valor >= 0 ? "pos" : "neg";
    return el("div", { class: "dv-linha", title: d.dica || "" },
      el("span", { class: "nome" }, d.rotulo),
      el("div", { class: "dv-trilho" }, el("div", { class: `dv-barra ${lado}`, style: `width:${pct.toFixed(1)}%;--k:${i}` })),
      el("span", { class: "v" }, d.texto));
  }));
}

// ---------- Pareto: barras por cliente (cor = classe ABC) e linha do acumulado ----------
// dados: [{ rotulo, valor, acum (0..1), classe: "A"|"B"|"C", dica }]
export function pareto(container, { dados, altura = 300, titulo = "Curva ABC" }) {
  desenhaEm(container, (W, anima) => {
    const m = { e: 44, d: 40, t: 16, b: 14 };
    const iw = W - m.e - m.d, ih = altura - m.t - m.b;
    const ticks = ticksBonitos(Math.max(...dados.map((d) => d.valor), 1));
    const topo = ticks[ticks.length - 1];
    const y = (v) => m.t + ih - (v / topo) * ih, yp = (f) => m.t + ih - f * ih;
    const banda = iw / dados.length, bw = Math.max(Math.min(banda * 0.7, 22), 2);
    const svg = s("svg", { width: W, height: altura, viewBox: `0 0 ${W} ${altura}`, role: "img", "aria-label": titulo, class: anima ? "anima" : "" });
    eixoY(svg, ticks, y, m, W);
    [0, 0.5, 0.8, 1].forEach((f) => svg.append(s("text", { x: W - m.d + 6, y: yp(f) + 4, class: "eixo", style: "text-anchor:start" }, Math.round(f * 100) + "%")));
    [0.8, 0.95].forEach((f) => svg.append(s("line", { x1: m.e, x2: W - m.d, y1: yp(f), y2: yp(f), class: "ref-linha" })));
    const pts = [];
    dados.forEach((d, i) => {
      const x0 = m.e + i * banda, x = x0 + (banda - bw) / 2;
      if (d.valor > 0) svg.append(s("path", { d: caminhoBarra(x, y(d.valor), bw, m.t + ih), class: "barra cls-" + d.classe, style: `--k:${Math.min(i, 30)}` }));
      pts.push([x0 + banda / 2, yp(d.acum)]);
      const alvo = s("rect", { x: x0, y: m.t, width: banda, height: ih, class: "hit", tabindex: 0, "aria-label": d.dica });
      ligaDica(alvo, d.dica);
      svg.append(alvo);
    });
    svg.append(s("path", { d: pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + "," + p[1].toFixed(1)).join(" "), class: "linha acum", "pointer-events": "none" }));
    return svg;
  });
}
