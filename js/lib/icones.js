// Ícones de traço simples (24x24) para os indicadores.
const NS = "http://www.w3.org/2000/svg";
const CAMINHOS = {
  recibo: ["M6 3h12v18l-3-2-3 2-3-2-3 2V3z", "M9 8h6M9 12h6"],
  moeda: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z", "M12 7v10M9.5 9.7c0-1 1.1-1.6 2.5-1.6s2.5.6 2.5 1.7c0 2.4-5 1.3-5 3.7 0 1.1 1.1 1.7 2.5 1.7s2.5-.6 2.5-1.6"],
  pessoas: ["M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20", "M10 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M20 20v-1.5a3.5 3.5 0 0 0-2.5-3.3M15.5 5.2a3.5 3.5 0 0 1 0 6.6"],
  novo: ["M15 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 3 18.5V20", "M9 12a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z", "M19 8v6M16 11h6"],
  repetir: ["M17 2l4 4-4 4", "M3 11V9a3 3 0 0 1 3-3h15", "M7 22l-4-4 4-4", "M21 13v2a3 3 0 0 1-3 3H3"],
  alerta: ["M12 3l10 18H2L12 3z", "M12 10v5M12 18h.01"],
  tendencia: ["M3 17l6-6 4 4 8-8", "M15 7h6v6"],
  barras: ["M4 20V10M10 20V4M16 20v-7M22 20H2"],
  dados: ["M4 6c0-1.7 3.6-3 8-3s8 1.3 8 3-3.6 3-8 3-8-1.3-8-3z", "M4 6v6c0 1.7 3.6 3 8 3s8-1.3 8-3V6", "M4 12v6c0 1.7 3.6 3 8 3s8-1.3 8-3v-6"],
  agenda: ["M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M3 10h18M8 3v4M16 3v4", "M9 15l2 2 4-4"],
};
export function icone(nome) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("aria-hidden", "true");
  for (const d of CAMINHOS[nome]) {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", d);
    svg.append(p);
  }
  return svg;
}
