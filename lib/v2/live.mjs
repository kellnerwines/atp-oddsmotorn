// v3 (forskning): aktuell turneringshastighet ur setresultaten från lottnings-PDF:erna (ingen poängstatistik).
// För varje färdigspelad match räknas sannolikheten för den observerade setsekvensen (t.ex. 7–6 6–4) när båda
// spelarnas servechans flyttas med γ, för ett rutnät av γ. Summan över turneringens tidigare matcher ger en
// log-likelihood för turneringens serveförhållanden, som kombineras med historiska upplagor som prior.
import { setFordelning } from '../modell.mjs';
import { punkter } from './fordelning.mjs';

const kl = p => Math.min(0.97, Math.max(0.25, p));
export const GAMMA = Array.from({ length: 33 }, (_, i) => +(-0.04 + i * 0.0025).toFixed(4));

// P(setsekvens | pA, pB), A servar först med chans ½, dagsformen (V0, sd) gemensam för hela matchen
function sekvens(pA, pB, set) {
  const tab = f => {
    const m = new Map();
    for (const s of setFordelning(pA, pB, f)) m.set(`${s.ga}-${s.gb}`, s);
    return m;
  };
  const t = { 1: tab(true), 0: tab(false) };
  let sum = 0;
  for (const forst of [1, 0]) {
    let p = 0.5, f = forst;
    for (const [a, b] of set) {
      const s = t[f].get(`${a}-${b}`);
      if (!s) { p = 0; break; }
      p *= s.p; f = +s.aForstNasta;
    }
    sum += p;
  }
  return sum;
}

// Log-likelihood över γ-rutnätet för en match (A = spelaren vars servechans är pA, set från A:s håll)
export function likelihood(pA, pB, set, sd) {
  const P = punkter({ typ: 'V0', sd }, 5);
  return GAMMA.map(g => Math.log(Math.max(1e-300, P.reduce((s, [dA, dB, w]) => s + w * sekvens(kl(pA + g + dA), kl(pB + g + dB), set), 0))));
}

// Posterior över γ: summerad log-likelihood L (eller null) och normalprior N(mu, tau²) → { medel, sd, map }
export function posterior(L, mu, tau) {
  const lp = GAMMA.map((g, i) => (L ? L[i] : 0) - (g - mu) ** 2 / (2 * tau * tau));
  const mx = Math.max(...lp), w = lp.map(x => Math.exp(x - mx)), W = w.reduce((a, b) => a + b, 0);
  const medel = GAMMA.reduce((s, g, i) => s + g * w[i], 0) / W;
  return { medel, sd: Math.sqrt(GAMMA.reduce((s, g, i) => s + (g - medel) ** 2 * w[i], 0) / W), map: GAMMA[lp.indexOf(mx)] };
}
