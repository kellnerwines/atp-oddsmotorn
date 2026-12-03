// Backtest: går igenom alla matcher i datumordning, förutsäger varje match med det som var känt före den,
// och mäter träffsäkerhet. Trimmar parametrar på 2015–2022 och redovisar på 2023–2026 (orörd testperiod).
// Resultat → data/backtest.json och data/parametrar.json (används av prediktera.mjs).
import { writeFileSync } from 'node:fs';
import { lasMatcher } from './lib/data.mjs';
import { Rating } from './lib/rating.mjs';
import { marknaderForm, justera, over } from './lib/modell.mjs';

const TRIM = [2015, 2022], TEST = [2023, 2026], MIN_HISTORIK = 10;
const ar = mt => +mt.ds.slice(0, 4);
const atpNiva = n => ['atp', '1000', 'gs', 'og'].includes(n);
const ll = p => -Math.log(Math.min(1 - 1e-9, Math.max(1e-9, p)));
const logit = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));

console.time('läsning');
const matcher = lasMatcher();
console.timeEnd('läsning');
console.log(`${matcher.length} matcher`);

function kor(param, spara) {
  const r = new Rating(param);
  const ut = [];
  for (const mt of matcher) {
    const y = ar(mt);
    if (y >= TRIM[0] && !mt.ret) {
      const A = r.spelare.get(mt.a), B = r.spelare.get(mt.b);
      if (A?.statMatcher >= MIN_HISTORIK && B?.statMatcher >= MIN_HISTORIK) {
        const f = r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5);
        ut.push({ y, atp: atpNiva(mt.niva), poang: f.poang, elo: f.elo, ...(spara ? { mt, pA: f.pA, pB: f.pB } : {}) });
      }
    }
    r.uppdatera(mt);
  }
  return ut;
}

const matt = (rader, f) => {
  let l = 0, b = 0, ratt = 0;
  for (const x of rader) { const p = f(x); l += ll(p); b += (1 - p) ** 2; ratt += p > 0.5; }
  const n = rader.length;
  return { n, logloss: +(l / n).toFixed(4), brier: +(b / n).toFixed(4), traff: +(ratt / n).toFixed(4) };
};
const blanda = w => x => sig(w * logit(Math.min(.99, Math.max(.01, x.poang))) + (1 - w) * logit(Math.min(.99, Math.max(.01, x.elo))));
const i = (x, [a, b]) => x.y >= a && x.y <= b;

// --- 1. Parametersökning
const resultat = [];
for (const H of [180, 365, 730]) for (const k of [250, 1000]) for (const m of [500, 2000]) {
  const t0 = Date.now();
  const rader = kor({ H, k, m }).filter(x => i(x, TRIM));
  let bast = null;
  for (let w = 0; w <= 1.001; w += 0.1) {
    const mm = matt(rader, blanda(w));
    if (!bast || mm.logloss < bast.logloss) bast = { w: +w.toFixed(1), ...mm };
  }
  const rad = { H, k, m, poang: matt(rader, x => x.poang).logloss, elo: matt(rader, x => x.elo).logloss, ...bast };
  resultat.push(rad);
  console.log(JSON.stringify(rad), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
const bast = resultat.sort((a, b) => a.logloss - b.logloss)[0];
const param = { H: bast.H, k: bast.k, m: bast.m, w: bast.w };
console.log('Bäst:', param);

// --- 2. Testperiod med bästa parametrar
const sparade = kor(param, true);
const alla = sparade.filter(x => i(x, TEST));
const rapport = {};
for (const [namn, urval] of [['alla', alla], ['atp', alla.filter(x => x.atp)], ['challenger', alla.filter(x => !x.atp)]]) {
  rapport[namn] = { elo: matt(urval, x => x.elo), poang: matt(urval, x => x.poang), blandad: matt(urval, blanda(param.w)) };
}
console.log('Matchvinnare 2023–2026:', JSON.stringify(rapport));

// --- 3. Kalibrering av matchvinnare (A är alltid vinnaren i datan – slumpa sida)
const vand = x => (x.mt.d + x.mt.a.charCodeAt(0)) % 2 === 1;
const kalib = (urval, prob, utfall) => {
  const fack = Array.from({ length: 10 }, () => ({ n: 0, p: 0, u: 0 }));
  for (const x of urval) { const p = prob(x), f = fack[Math.min(9, Math.floor(p * 10))]; f.n++; f.p += p; f.u += utfall(x); }
  return fack.filter(f => f.n >= 30).map(f => ({ n: f.n, modell: +(f.p / f.n).toFixed(3), utfall: +(f.u / f.n).toFixed(3) }));
};
const pBl = blanda(param.w);
const kalibMatch = kalib(alla, x => (vand(x) ? 1 - pBl(x) : pBl(x)), x => (vand(x) ? 0 : 1));

// --- 4. Övriga marknader på ATP-nivå. Dagsformens spridning (sd) trimmas på 2021–2022, redovisas på 2023–2026.
const komplett = x => {
  const v = x.mt.set.filter(s => s[0] > s[1]).length, f = x.mt.set.filter(s => s[1] > s[0]).length;
  return x.atp && v === (x.mt.bo5 ? 3 : 2) && f < v;
};
function utvardera(rader, sd) {
  const o = [];
  for (const x of rader) {
    const v = vand(x);
    const [qA, qB] = v ? [x.pB, x.pA] : [x.pA, x.pB];
    const [pA, pB] = justera(qA, qB, v ? 1 - pBl(x) : pBl(x), x.mt.bo5, sd);
    const mk = marknaderForm(pA, pB, x.mt.bo5, sd);
    const set = v ? x.mt.set.map(([a, b]) => [b, a]) : x.mt.set;
    const [ga, gb] = v ? [x.mt.gb, x.mt.ga] : [x.mt.ga, x.mt.gb];
    const linje = x.mt.bo5 ? 38.5 : 22.5;
    o.push({
      bo5: x.mt.bo5, games: ga + gb, medelGames: Object.entries(mk.totalGames).reduce((s, [k, p]) => s + k * p, 0),
      pGames: mk.totalGames[ga + gb] ?? 1e-9,
      over: over(mk.totalGames, linje), overU: ga + gb > linje ? 1 : 0,
      set: mk.setResultat, setU: `${set.filter(s => s[0] > s[1]).length}-${set.filter(s => s[1] > s[0]).length}`,
      set1: mk.set1.vinstA, set1U: set[0][0] > set[0][1] ? 1 : 0,
      hcp: over(mk.gameDiff, 3.5), hcpU: ga - gb > 3.5 ? 1 : 0,
    });
  }
  const snitt = f => o.reduce((s, r) => s + f(r), 0) / o.length;
  const bo3 = o.filter(r => !r.bo5), bo5 = o.filter(r => r.bo5);
  const m = u => +(u.reduce((s, r) => s + r.medelGames, 0) / u.length).toFixed(2), a = u => +(u.reduce((s, r) => s + r.games, 0) / u.length).toFixed(2);
  return {
    sd, n: o.length, rader: o,
    gamesLogloss: +snitt(r => ll(r.pGames)).toFixed(4),
    overLogloss: +snitt(r => ll(r.overU ? r.over : 1 - r.over)).toFixed(4),
    setLogloss: +snitt(r => ll(r.set[r.setU] ?? 1e-9)).toFixed(4),
    medelGames: { bo3: { modell: m(bo3), utfall: a(bo3) }, bo5: { modell: m(bo5), utfall: a(bo5) } },
  };
}
const trimRader = sparade.filter(x => x.y >= 2021 && x.y <= 2022 && komplett(x));
let bastSd = null;
for (const sd of [0, 0.02, 0.03, 0.04, 0.05, 0.06]) {
  const r = utvardera(trimRader, sd);
  console.log(`sd ${sd}: games-logloss ${r.gamesLogloss}, över/under ${r.overLogloss}, set ${r.setLogloss}, medel bo3 ${JSON.stringify(r.medelGames.bo3)} bo5 ${JSON.stringify(r.medelGames.bo5)}`);
  if (!bastSd || r.gamesLogloss < bastSd.gamesLogloss) bastSd = r;
}
param.sd = bastSd.sd;
console.log('Bäst sd:', param.sd);

const test = utvardera(alla.filter(komplett), param.sd);
const o = test.rader;
const frekv = (f) => { const d = {}; for (const r of o) d[f(r)] = (d[f(r)] ?? 0) + 1 / o.length; return d; };
const setFrekv = frekv(r => `${r.bo5}${r.setU}`);
const basOver = { false: 0, true: 0 }, nb = { false: 0, true: 0 };
for (const r of o) { basOver[r.bo5] += r.overU; nb[r.bo5]++; }
for (const k in basOver) basOver[k] /= nb[k] || 1;
const marknadsrapport = {
  n: o.length, sd: param.sd, medelGames: test.medelGames,
  overUnder: { linjer: 'bäst av 3: 22,5 / bäst av 5: 38,5', logloss: test.overLogloss,
    basLogloss: +(o.reduce((s, r) => s + ll(r.overU ? basOver[r.bo5] : 1 - basOver[r.bo5]), 0) / o.length).toFixed(4),
    kalibrering: kalib(o, r => r.over, r => r.overU) },
  setResultat: { logloss: test.setLogloss, basLogloss: +(o.reduce((s, r) => s + ll(setFrekv[`${r.bo5}${r.setU}`]), 0) / o.length).toFixed(4) },
  set1: { kalibrering: kalib(o, r => r.set1, r => r.set1U) },
  gameHandikapp: { linje: 'A -3,5', kalibrering: kalib(o, r => r.hcp, r => r.hcpU) },
};
console.log('Marknader ATP 2023–2026:', JSON.stringify(marknadsrapport));
console.log('Kalibrering matchvinnare:', JSON.stringify(kalibMatch));

writeFileSync(new URL('./data/parametrar.json', import.meta.url), JSON.stringify({ ...param, trimmad: new Date().toISOString(), trimperiod: TRIM }, null, 1));
writeFileSync(new URL('./data/backtest.json', import.meta.url), JSON.stringify({ korning: new Date().toISOString(), param, sokning: resultat, test: rapport, kalibMatch, marknader: marknadsrapport }, null, 1));
