// Turneringshastighet: håller indexet från ett år till nästa, och vilka turneringar är snabbast/långsammast?
// Läser upplagornas summor ur underlaget (residualer mot grundmodellen, räknade med ratingen före varje match).
// Plus en kontroll av kvadraturen (3, 5, 7 punkter per dimension).
// node forskning/v2/hastighet-rapport.mjs → data/experiments/v2-hastighet.json
import { readFileSync, writeFileSync } from 'node:fs';
import { lasTurneringar } from '../../lib/data.mjs';
import { prognos } from '../../lib/v2/varianter.mjs';
import { over } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const { matcher } = JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag.json')));
const turn = lasTurneringar();
const PRIOR = +(process.env.PRIOR ?? 5000);

// Upplagornas slutsummor: största poängsumman som setts för varje upplaga
const upplaga = new Map();
for (const r of matcher) for (const [id, res, pts] of r.hast.tidigare) {
  const k = `${id.split('-')[1]}|${r.u}`;
  if (!upplaga.has(id) || upplaga.get(id).pts < pts) upplaga.set(id, { id, k, ar: +id.split('-')[0], res, pts });
}
const perNyckel = new Map();
for (const x of upplaga.values()) { if (!perNyckel.has(x.k)) perNyckel.set(x.k, []); perNyckel.get(x.k).push(x); }

// År till år: index (krympt) för en upplaga mot nästa upplaga av samma turnering
const par = [];
for (const u of perNyckel.values()) {
  u.sort((a, b) => a.ar - b.ar);
  for (let i = 1; i < u.length; i++) if (u[i].ar - u[i - 1].ar <= 2 && u[i].pts > 2000 && u[i - 1].pts > 2000)
    par.push([u[i - 1].res / (u[i - 1].pts + PRIOR), u[i].res / u[i].pts]);
}
const korr = p => {
  const n = p.length, mx = p.reduce((s, x) => s + x[0], 0) / n, my = p.reduce((s, x) => s + x[1], 0) / n;
  const sxy = p.reduce((s, x) => s + (x[0] - mx) * (x[1] - my), 0), sxx = p.reduce((s, x) => s + (x[0] - mx) ** 2, 0), syy = p.reduce((s, x) => s + (x[1] - my) ** 2, 0);
  return { n, korrelation: +(sxy / Math.sqrt(sxx * syy)).toFixed(3), lutning: +(sxy / sxx).toFixed(3) };
};

// Samlat index per turnering (alla upplagor i underlaget), krympt
const lista = [...perNyckel.entries()].map(([k, u]) => {
  const res = u.reduce((s, x) => s + x.res, 0), pts = u.reduce((s, x) => s + x.pts, 0), senast = u.at(-1);
  return { nyckel: k, namn: turn[senast.id]?.name ?? k, ort: turn[senast.id]?.location, underlag: k.split('|')[1], niva: turn[senast.id]?.series_id,
    upplagor: u.length, servepoang: pts, index: +(res / (pts + PRIOR)).toFixed(4) };
}).filter(x => x.servepoang >= 5000).sort((a, b) => b.index - a.index);

// Kvadratur: 3, 5 och 7 punkter mot 7 som referens, på 200 matcher med V2
const urval = matcher.filter((_, i) => i % Math.floor(matcher.length / 200) === 0).slice(0, 200);
const v = { varians: { typ: 'V2', sd: 0.06, gem: 0.01 } };
const kvad = {};
const ref = urval.map(r => prognos(r, v, 7));
for (const n of [3, 5, 7]) {
  const t = performance.now(), p = urval.map(r => prognos(r, v, n)), ms = (performance.now() - t) / urval.length;
  const avv = (f) => { const d = p.map((x, i) => Math.abs(f(x) - f(ref[i]))); return { medel: +(d.reduce((a, b) => a + b, 0) / d.length).toExponential(2), max: +Math.max(...d).toExponential(2) }; };
  kvad[n] = { msPerMatch: +ms.toFixed(2), matchA: avv(x => x.matchA), over225: avv(x => over(x.totalGames, 22.5)), treSet: avv(x => x.antalSet[3] ?? x.antalSet[5] ?? 0), tiebreak: avv(x => x.tiebreak) };
}

const ut = { prior: PRIOR, arTillAr: korr(par), snabbast: lista.slice(0, 20), langsammast: lista.slice(-20).reverse(), antalTurneringar: lista.length, kvadratur: kvad };
writeFileSync(fil('../../data/experiments/v2-hastighet.json'), JSON.stringify(ut, null, 1));
console.log('år till år:', ut.arTillAr);
console.log('snabbast:', ut.snabbast.slice(0, 8).map(x => `${x.namn} (${x.underlag}) ${x.index}`).join(' · '));
console.log('långsammast:', ut.langsammast.slice(0, 8).map(x => `${x.namn} (${x.underlag}) ${x.index}`).join(' · '));
console.log('kvadratur:', JSON.stringify(kvad));
