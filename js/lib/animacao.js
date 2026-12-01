// Animações leves: contagem de números e entrada escalonada dos cartões.
export const semMovimento = matchMedia("(prefers-reduced-motion: reduce)").matches;

// Anima o texto de `elem` de 0 até `alvo`, usando `formata` para escrever o número.
export function contaAte(elem, alvo, formata, duracao = 1000) {
  if (semMovimento || !isFinite(alvo)) { elem.textContent = formata(alvo); return; }
  elem.textContent = formata(0);
  const ini = performance.now();
  const passo = (t) => {
    const p = Math.min((t - ini) / duracao, 1);
    elem.textContent = formata(alvo * (1 - (1 - p) ** 4));
    if (p < 1) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

// Faz os cartões de `raiz` entrarem em sequência.
export function revela(raiz) {
  raiz.querySelectorAll(".kpi, .bloco, .cartao, .filtro").forEach((e, i) => {
    e.style.setProperty("--i", Math.min(i, 14));
    e.classList.add("revela");
  });
}
