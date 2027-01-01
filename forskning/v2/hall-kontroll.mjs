// Kontroller av måttet "hållna servegames mot förväntat" (lib/v2/klutch.mjs), på förslag från ChatGPT:
//  1. Nolltest: varje verklig match 2019–2026 spelas om i simulering med oberoende poäng, där servechansen är
//     matchens egen andel vunna servepoäng. Då finns ingen spelareffekt, så spridningen i simuleringen är den
//     som metoden ger av sig själv (slump och ickelinjäriteten i hall()).
//  2. Stabilitet: spelarens överskott ett år mot nästa år, i verklig och simulerad data.
// node forskning/v2/hall-kontroll.mjs → data/experiments/v2-hall-kontroll.json
import { writeFileSync } from 'node:fs';
import { lasMatcher } from '../../lib/data.mjs';
import { klutchMatch } from '../../lib/v2/klutch.mjs';
import { hall } from '../../lib/modell.mjs';
import { slump } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const rnd = slump(+(process.env.SEED ?? 1));
const ar = d => new Date(d * 864e5).getUTCFullYear();

// Ett game med oberoende poäng: [vunnet, poäng, vunna poäng]
function game(p) {
  let a = 0, b = 0, n = 0;
  for (;;) {
    n++; if (rnd() < p) a++; else b++;
    if ((a >= 4 || b >= 4) && Math.abs(a - b) >= 2) return [a > b, n, a];
  }
}
// Tiebreak till 7 (s servar först): [s vinner, poäng och vunna poäng per spelare på egen serve]
function tiebreak(ps, pr) {
  let s = 0, r = 0, i = 0; const st = { s: [0, 0], r: [0, 0] };
  for (;;) {
    const sServar = i === 0 || Math.floor((i - 1) / 2) % 2 === 1;
    const p = sServar ? ps : pr, v = rnd() < p, k = sServar ? 's' : 'r';
    st[k][0]++; if (v) st[k][1]++;
    if (sServar === v) s++; else r++;
    i++;
    if ((s >= 7 || r >= 7) && Math.abs(s - r) >= 2) return [s > r, st];
  }
}
// Hel match i bäst av 3 eller 5 med oberoende poäng: statistik i samma format som ManTennisData
function simulera(pA, pB, bo5) {
  const mal = bo5 ? 3 : 2, S = { A: { svpt: 0, svptW: 0, svGms: 0, bpF: 0, bpS: 0 }, B: { svpt: 0, svptW: 0, svGms: 0, bpF: 0, bpS: 0 } };
  const set = []; let aForst = rnd() < 0.5, sa = 0, sb = 0;
  while (sa < mal && sb < mal) {
    let ga = 0, gb = 0, n = 0;
    for (;;) {
      if (ga === 6 && gb === 6) {
        const [vs, st] = aForst === (n % 2 === 0) ? tiebreak(pA, pB) : tiebreak(pB, pA);
        const aServarForst = aForst === (n % 2 === 0), [x, y] = aServarForst ? ['A', 'B'] : ['B', 'A'];
        S[x].svpt += st.s[0]; S[x].svptW += st.s[1]; S[y].svpt += st.r[0]; S[y].svptW += st.r[1];
        if (vs === aServarForst) ga++; else gb++;
        n++; break;
      }
      const aServar = aForst === (n % 2 === 0), k = aServar ? 'A' : 'B';
      const [vann, pts, w] = game(aServar ? pA : pB);
      S[k].svpt += pts; S[k].svptW += w; S[k].svGms++;
      if (!vann) { S[k].bpF++; } // ett brutet game har minst en breakboll; sparade bollar spelar ingen roll för håll
      if (vann === aServar) ga++; else gb++;
      n++;
      if ((ga >= 6 || gb >= 6) && Math.abs(ga - gb) >= 2) break;
    }
    set.push([ga, gb]); if (ga > gb) sa++; else sb++;
    if (n % 2 === 1) aForst = !aForst;
  }
  return { set, S };
}

// Verkliga matcher med fullständig statistik 2019–2026
const verkliga = lasMatcher().filter(m => ar(m.d) >= 2019 && !m.ret && klutchMatch(m));
const simMatch = m => {
  const { set, S } = simulera(m.sA.svptW / m.sA.svpt, m.sB.svptW / m.sB.svpt, m.bo5);
  const ga = set.reduce((s, x) => s + x[0], 0), gb = set.reduce((s, x) => s + x[1], 0);
  return { ...m, set, ga, gb, sA: S.A, sB: S.B }; // bpS = 0: hållna = svGms − bpF
};

// Överskott per spelare och år (hållna minus förväntat, per servegame), tourens medel bortdraget
function perAr(matcher) {
  const sum = new Map(); let tr = 0, tw = 0;
  for (const m of matcher) {
    const x = klutchMatch(m); if (!x) continue;
    for (const { srv, res, g } of x) {
      const k = `${srv}|${ar(m.d)}`, v = sum.get(k) ?? [0, 0];
      v[0] += res; v[1] += g; sum.set(k, v); tr += res; tw += g;
    }
  }
  const mu = tr / tw;
  return { mu, per: new Map([...sum].map(([k, [r, w]]) => [k, { o: r / w - mu, w }])) };
}
const kvantiler = v => { const s = [...v].sort((a, b) => a - b), q = p => +(s[Math.floor(p * (s.length - 1))] * 100).toFixed(2); return { n: s.length, p5: q(0.05), p25: q(0.25), p50: q(0.5), p75: q(0.75), p95: q(0.95) }; };
const sd = v => { const m = v.reduce((a, b) => a + b, 0) / v.length; return +(Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length) * 100).toFixed(3); };

function analys(matcher) {
  const { mu, per } = perAr(matcher);
  const stora = [...per.values()].filter(x => x.w >= 300).map(x => x.o);
  // År till år: spelare med minst 150 servegames båda åren
  const par = [];
  for (const [k, x] of per) {
    const [id, y] = k.split('|'), n = per.get(`${id}|${+y + 1}`);
    if (n && x.w >= 150 && n.w >= 150) par.push([x.o, n.o, n.w]);
  }
  const mx = par.reduce((s, p) => s + p[0], 0) / par.length, my = par.reduce((s, p) => s + p[1], 0) / par.length;
  const sxy = par.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0), sxx = par.reduce((s, p) => s + (p[0] - mx) ** 2, 0), syy = par.reduce((s, p) => s + (p[1] - my) ** 2, 0);
  const korg = [[-Infinity, -0.01], [-0.01, -0.005], [-0.005, 0], [0, 0.005], [0.005, 0.01], [0.01, Infinity]].map(([lo, hi]) => {
    const u = par.filter(p => p[0] >= lo && p[0] < hi), w = u.reduce((s, p) => s + p[2], 0);
    return { fran: lo * 100, till: hi * 100, spelarAr: u.length, iAr: +(u.reduce((s, p) => s + p[0], 0) / u.length * 100).toFixed(2), nastaAr: +(u.reduce((s, p) => s + p[1] * p[2], 0) / w * 100).toFixed(2) };
  });
  return { tourMedel: +(mu * 100).toFixed(3), spelarAr300: { ...kvantiler(stora), sd: sd(stora) }, arTillAr: { par: par.length, korrelation: +(sxy / Math.sqrt(sxx * syy)).toFixed(3), lutning: +(sxy / sxx).toFixed(3) }, korgar: korg };
}

const ut = { matcher: verkliga.length, enhet: 'procentenheter i hållchans', verklig: analys(verkliga), simulerad: analys(verkliga.map(simMatch)) };
writeFileSync(fil('../../data/experiments/v2-hall-kontroll.json'), JSON.stringify(ut, null, 1));
console.log(JSON.stringify(ut, null, 1));
