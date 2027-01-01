// v3 (forskning): omvänd marknadsmodell. Vilka servechanser (pA, pB) får poängmodellen att återge både Kambis
// matchchans och en andra marknad (t.ex. över 21,5 games)? Servenivån S = (pA+pB)/2 söks; för varje S sätts
// skillnaden så att matchchansen träffar (produktionens justera), och den andra marknaden räknas ur fördelningen.
import { marknaderForm, justera } from '../modell.mjs';
import { modellP } from '../marknad.mjs';

// Produktionens fördelningsformat (samma som prediktera.mjs) ur marknaderForm
export function fordelningFran(mk) {
  const setDiff = {};
  for (const [k, p] of Object.entries(mk.setResultat)) { const [a, b] = k.split('-').map(Number); setDiff[a - b] = (setDiff[a - b] ?? 0) + p; }
  return { matchA: mk.matchA, set1A: mk.set1.vinstA, set2A: mk.set2.vinstA, hallA: mk.forstaServegameA, hallB: mk.forstaServegameB,
    setResultat: mk.setResultat, setDiff, antalSet: mk.antalSet, totalGames: mk.totalGames, gameDiff: mk.gameDiff,
    gamesA: mk.gamesA, gamesB: mk.gamesB, set1Games: mk.set1.games };
}

// Servechanser med nivån S och matchchansen pm (dagsform sd, som produktionen)
export function medNiva(S, pm, bo5, sd) { return justera(S, S, pm, bo5, sd); }

// Ankare: { marknad, utfall, linje, p } där p är Kambis chans (utan marginal) för utfallet; hemma = A
export function inferera({ pm, ankare, bo5, sd, S0, hemma = 'A', borta = 'B', lambda = 0, grid = [0.5, 0.82, 0.01], tol = 1e-5 }) {
  const vid = S => {
    const [pA, pB] = medNiva(S, pm, bo5, sd);
    const f = fordelningFran(marknaderForm(pA, pB, bo5, sd));
    return { S, pA, pB, f, g: modellP(f, hemma, borta, ankare.marknad, ankare.utfall, ankare.linje) };
  };
  // Grovt rutnät: hitta teckenbyten (möjliga lösningar) och kontrollera monotonitet
  const pts = [];
  for (let S = grid[0]; S <= grid[1] + 1e-9; S += grid[2]) pts.push(vid(+S.toFixed(4)));
  const r = x => x.g - ankare.p;
  const byten = [];
  for (let i = 1; i < pts.length; i++) if (Math.sign(r(pts[i - 1])) !== Math.sign(r(pts[i]))) byten.push(i);
  const diff = pts.slice(1).map((x, i) => Math.sign(x.g - pts[i].g)).filter(Boolean), monoton = diff.every(s => s === diff[0]);
  let losning, reserv = null;
  if (lambda > 0) {
    // Regulariserad: minimera (g − G)² + λ·(S − S0)² på rutnätet, förfina med gyllene snittet
    const loss = x => (x.g - ankare.p) ** 2 + lambda * (x.S - S0) ** 2;
    let b = pts.reduce((a, x) => (loss(x) < loss(a) ? x : a));
    let lo = Math.max(grid[0], b.S - grid[2]), hi = Math.min(grid[1], b.S + grid[2]);
    for (let i = 0; i < 20; i++) { const m1 = lo + (hi - lo) * 0.382, m2 = lo + (hi - lo) * 0.618; if (loss(vid(m1)) < loss(vid(m2))) hi = m2; else lo = m1; }
    losning = vid((lo + hi) / 2);
  } else if (byten.length) {
    // Bisektion i varje intervall med teckenbyte; vid flera lösningar väljs den närmast den egna servenivån
    const rotter = byten.map(i => {
      let a = pts[i - 1], b = pts[i];
      for (let k = 0; k < 30 && Math.abs(b.S - a.S) > 1e-6; k++) { const m = vid((a.S + b.S) / 2); if (Math.sign(r(m)) === Math.sign(r(a))) a = m; else b = m; if (Math.abs(r(m)) < tol) { a = b = m; break; } }
      return Math.abs(r(a)) < Math.abs(r(b)) ? a : b;
    });
    losning = rotter.reduce((a, x) => (Math.abs(x.S - S0) < Math.abs(a.S - S0) ? x : a));
  } else {
    losning = pts.reduce((a, x) => (Math.abs(r(x)) < Math.abs(r(a)) ? x : a));
    reserv = 'ingen lösning inom servenivåerna – närmaste kant';
  }
  return {
    S: losning.S, pA: losning.pA, pB: losning.pB, f: losning.f, S0,
    malMatch: pm, anpassadMatch: losning.f.matchA, malAndra: ankare.p, anpassadAndra: losning.g,
    matchRest: losning.f.matchA - pm, andraRest: losning.g - ankare.p,
    konvergerade: Math.abs(losning.g - ankare.p) < 1e-3 && Math.abs(losning.f.matchA - pm) < 1e-3,
    unik: byten.length === 1, antalLosningar: byten.length, kant: losning.S <= grid[0] + 1e-9 || losning.S >= grid[1] - 1e-9, monoton, reserv,
  };
}
