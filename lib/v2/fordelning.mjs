// Modell v2 (forskning, påverkar inte produktionen): matchfördelning med tiebreak, flexibel dagsform och
// marknadsförankring. Bygger på poängmodellen i lib/modell.mjs, som lämnas orörd.
//
// fordelning(pA, pB, bo5) → { matchA, antalSet, totalGames, setResultat, tiebreak }
//   tiebreak = chansen att minst ett set i matchen avgörs i tiebreak.
// integrera(pA, pB, bo5, varians) → samma, integrerad över dagsformen:
//   { typ: 'V0', sd }                     A:s servechans + δ, B:s − δ (dagens modell)
//   { typ: 'V1', sdA, sdB }               oberoende dagsform per spelare
//   { typ: 'V2', sdA, sdB, sdGem }        oberoende dagsform + gemensamma förhållanden (samma riktning för båda)
// Alla är normalfördelade på sannolikhetsskalan, som dagens modell, och klampas till [0,25; 0,97] per punkt.
import { setFordelning } from '../modell.mjs';

const kl = p => Math.min(0.97, Math.max(0.25, p));

// dyn (v3, valfri) = { decay, centrerad }: servechansen i set k (0, 1, 2 …) är p − decay·(k − c), där c = 0 eller,
// centrerat, mittensetet (1 i bäst av 3, 2 i bäst av 5) så att matchens genomsnittliga servenivå ungefär behålls.
export function fordelning(pA, pB, bo5, dyn = null) {
  const mal = bo5 ? 3 : 2;
  const cache = {};
  const c = dyn?.centrerad ? mal - 1 : 0;
  const sets = (f, k = 0) => {
    if (!dyn?.decay) return (cache[f] ??= setFordelning(pA, pB, f));
    const d = dyn.decay * (k - c);
    return (cache[`${f}|${k}`] ??= setFordelning(kl(pA - d), kl(pB - d), f));
  };
  // tillstånd "setA,setB,aForst,tb" → Map(games → p)
  let lager = new Map([['0,0,1,0', new Map([[0, 0.5]])], ['0,0,0,0', new Map([[0, 0.5]])]]);
  const ut = { matchA: 0, antalSet: {}, totalGames: {}, setResultat: {}, tiebreak: 0 };
  while (lager.size) {
    const nasta = new Map();
    for (const [nyckel, games] of lager) {
      const [a, b, f, tb] = nyckel.split(',').map(Number);
      for (const s of sets(f === 1, a + b)) {
        const na = a + (s.ga > s.gb), nb = b + (s.gb > s.ga), ntb = tb || +(s.ga + s.gb === 13);
        const slut = na === mal || nb === mal;
        for (const [g, p] of games) {
          const pn = p * s.p, gn = g + s.ga + s.gb;
          if (slut) {
            if (na === mal) ut.matchA += pn;
            ut.antalSet[na + nb] = (ut.antalSet[na + nb] ?? 0) + pn;
            ut.totalGames[gn] = (ut.totalGames[gn] ?? 0) + pn;
            ut.setResultat[`${na}-${nb}`] = (ut.setResultat[`${na}-${nb}`] ?? 0) + pn;
            if (ntb) ut.tiebreak += pn;
          } else {
            const k = `${na},${nb},${+s.aForstNasta},${ntb}`;
            let m = nasta.get(k);
            if (!m) nasta.set(k, m = new Map());
            m.set(gn, (m.get(gn) ?? 0) + pn);
          }
        }
      }
    }
    lager = nasta;
  }
  return ut;
}

// Gauss–Hermite för standardnormal, n = 3, 5, 7 (punkter, vikter)
const GH = {
  1: [[0, 1]],
  3: [[-1.7320508075688772, 1 / 6], [0, 2 / 3], [1.7320508075688772, 1 / 6]],
  5: [[-2.8569700138728056, 0.011257411327720691], [-1.3556261799742657, 0.2220759220056126], [0, 0.5333333333333333],
    [1.3556261799742657, 0.2220759220056126], [2.8569700138728056, 0.011257411327720691]],
  7: [[-3.750439717725742, 0.0005482688559722184], [-2.366759410734541, 0.030757123967586496], [-1.1544053947399682, 0.2401231786050126],
    [0, 0.4571428571428571], [1.1544053947399682, 0.2401231786050126], [2.366759410734541, 0.030757123967586496],
    [3.750439717725742, 0.0005482688559722184]],
};

// Kovarians för förskjutningarna (dA, dB) i respektive variant
export function kovarians(v) {
  if (!v || v.typ === 'V0') { const s2 = (v?.sd ?? 0) ** 2; return [s2, s2, -s2]; }
  const g2 = v.typ === 'V2' ? (v.sdGem ?? 0) ** 2 : 0;
  return [v.sdA ** 2 + g2, v.sdB ** 2 + g2, g2];
}

// Kvadraturpunkter [dA, dB, vikt] för en bivariat normalfördelning, längs egenvektorerna (klarar singulär kovarians)
export function punkter(v, n = 5) {
  const [a, b, c] = kovarians(v);
  const sp = (a + b) / 2, d = Math.sqrt(((a - b) / 2) ** 2 + c * c);
  const l1 = sp + d, l2 = Math.max(0, sp - d);
  const vinkel = 0.5 * Math.atan2(2 * c, a - b), e1 = [Math.cos(vinkel), Math.sin(vinkel)], e2 = [-Math.sin(vinkel), Math.cos(vinkel)];
  const q1 = l1 > 1e-12 ? GH[n] : GH[1], q2 = l2 > 1e-12 ? GH[n] : GH[1];
  const ut = [];
  for (const [x, wx] of q1) for (const [y, wy] of q2) {
    const s1 = x * Math.sqrt(l1), s2 = y * Math.sqrt(l2);
    ut.push([s1 * e1[0] + s2 * e2[0], s1 * e1[1] + s2 * e2[1], wx * wy]);
  }
  return ut;
}

function blanda(delar) {
  const ut = { matchA: 0, antalSet: {}, totalGames: {}, setResultat: {}, tiebreak: 0 };
  for (const [w, f] of delar) {
    ut.matchA += w * f.matchA; ut.tiebreak += w * f.tiebreak;
    for (const k of ['antalSet', 'totalGames', 'setResultat']) for (const [x, p] of Object.entries(f[k])) ut[k][x] = (ut[k][x] ?? 0) + w * p;
  }
  return ut;
}

export function integrera(pA, pB, bo5, v, n = 5, dyn = null) {
  return blanda(punkter(v, n).map(([dA, dB, w]) => [w, fordelning(kl(pA + dA), kl(pB + dB), bo5, dyn)]));
}

// Bara matchchansen (snabbare, för bisektionen)
import { matchVinst } from '../modell.mjs';
export function matchchans(pA, pB, bo5, v, n = 5, dyn = null) {
  if (dyn?.decay) return punkter(v, n).reduce((s, [dA, dB, w]) => s + w * fordelning(kl(pA + dA), kl(pB + dB), bo5, dyn).matchA, 0);
  return punkter(v, n).reduce((s, [dA, dB, w]) => s + w * matchVinst(kl(pA + dA), kl(pB + dB), bo5), 0);
}

// Marknadsförankring: behåll matchens genomsnittliga servestyrka (pA+pB)/2 och flytta skillnaden tills
// matchchansen = mal. Gränserna väljs så att båda servechanserna stannar inom [0,25; 0,97] utan klampning.
export function forankra({ pA, pB, mal, bo5, varians, tol = 1e-7, maxIter = 60, n = 5, dyn = null }) {
  const niva = (pA + pB) / 2, d0 = (pA - pB) / 2;
  const urspr = matchchans(pA, pB, bo5, varians, n, dyn);
  const grans = Math.min(niva - 0.25, 0.97 - niva);
  const f = d => matchchans(niva + d, niva - d, bo5, varians, n, dyn);
  let lo = -grans, hi = grans, iter = 0;
  const ut = { ursprA: pA, ursprB: pB, ursprMatch: urspr, mal, niva };
  if (!(mal > 0 && mal < 1) || grans <= 0) return { ...ut, pA, pB, match: urspr, justering: 0, iter, konvergerade: false, reserv: 'ogiltigt mål eller servenivå' };
  const flo = f(lo), fhi = f(hi);
  if (mal <= flo || mal >= fhi) {
    const d = mal <= flo ? lo : hi;
    return { ...ut, pA: niva + d, pB: niva - d, match: mal <= flo ? flo : fhi, justering: d - d0, iter, konvergerade: false, reserv: 'målet utanför vad servenivån räcker till' };
  }
  // Illinois (regula falsi med halvering av den fastlåsta ändens värde): några få steg i stället för ~20
  let a = lo, b = hi, fa = flo - mal, fb = fhi - mal, mid = 0, fm = 0, sida = 0;
  while (iter++ < maxIter) {
    mid = (a * fb - b * fa) / (fb - fa); fm = f(mid);
    const r = fm - mal;
    if (Math.abs(r) < tol) break;
    if (r < 0) { a = mid; fa = r; if (sida === -1) fb /= 2; sida = -1; } else { b = mid; fb = r; if (sida === 1) fa /= 2; sida = 1; }
  }
  return { ...ut, pA: niva + mid, pB: niva - mid, match: fm, justering: mid - d0, iter, konvergerade: Math.abs(fm - mal) < 1e-5, reserv: null };
}
