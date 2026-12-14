// Backtest: går igenom alla matcher i datumordning, förutsäger varje match med det som var känt före den,
// och mäter träffsäkerhet. Fönstren rullar med datan: parametrarna trimmas på åtta år som slutar för ett år sedan
// och redovisas på det senaste året (orörd testperiod). Parametrarna som används live trimmas sedan på de senaste
// åtta åren inklusive det senaste året, så att nya matcher får flytta vikterna.
// Resultat → data/backtest.json och data/parametrar.json (används av prediktera.mjs).
import { writeFileSync } from 'node:fs';
import { lasMatcher } from './lib/data.mjs';
import { Rating } from './lib/rating.mjs';
import { marknaderForm, justera, over } from './lib/modell.mjs';

const MIN_HISTORIK = 10, AR = 365;
const datum = d => new Date(d * 864e5).toISOString().slice(0, 10);
const atpNiva = n => ['atp', '1000', 'gs', 'og'].includes(n);
const ll = p => -Math.log(Math.min(1 - 1e-9, Math.max(1e-9, p)));
const logit = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));

console.time('läsning');
const matcher = lasMatcher();
console.timeEnd('läsning');
console.log(`${matcher.length} matcher`);
// Dagnummer, halvöppna intervall [från, till)
const slut = matcher.at(-1).d + 1;
const TEST = [slut - AR, slut], TRIM = [slut - 9 * AR, slut - AR], LIVE = [slut - 8 * AR, slut];
const period = ([a, b]) => [datum(a), datum(b - 1)];
console.log('trim', period(TRIM), 'test', period(TEST), 'live', period(LIVE));

function kor(param, spara) {
  const r = new Rating(param);
  const ut = [];
  for (const mt of matcher) {
    if (mt.d >= TRIM[0] && !mt.ret) {
      const A = r.spelare.get(mt.a), B = r.spelare.get(mt.b);
      if (A?.statMatcher >= MIN_HISTORIK && B?.statMatcher >= MIN_HISTORIK) {
        const f = r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5);
        ut.push({ d: mt.d, atp: atpNiva(mt.niva), poang: f.poang, elo: f.elo, ...(spara ? { mt, pA: f.pA, pB: f.pB } : {}) });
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
const i = (x, [a, b]) => x.d >= a && x.d < b;

// --- 1. Parametersökning
const resultat = [];
for (const H of [180, 365, 730]) for (const k of [250, 1000]) for (const m of [500, 2000]) {
  const t0 = Date.now();
  const kord = kor({ H, k, m });
  const bastW = rader => {
    let b = null;
    for (let w = 0; w <= 1.001; w += 0.1) { const mm = matt(rader, blanda(w)); if (!b || mm.logloss < b.logloss) b = { w: +w.toFixed(1), ...mm }; }
    return b;
  };
  const rader = kord.filter(x => i(x, TRIM)), live = bastW(kord.filter(x => i(x, LIVE)));
  const rad = { H, k, m, poang: matt(rader, x => x.poang).logloss, elo: matt(rader, x => x.elo).logloss, ...bastW(rader), live: { w: live.w, logloss: live.logloss } };
  resultat.push(rad);
  console.log(JSON.stringify(rad), `${((Date.now() - t0) / 1000).toFixed(1)} s`);
}
const bast = [...resultat].sort((a, b) => a.logloss - b.logloss)[0];
const param = { H: bast.H, k: bast.k, m: bast.m, w: bast.w };
const bastLive = [...resultat].sort((a, b) => a.live.logloss - b.live.logloss)[0];
const paramLive = { H: bastLive.H, k: bastLive.k, m: bastLive.m, w: bastLive.live.w };
console.log('Bäst (trim):', param, 'live:', paramLive);

// --- 2. Testperiod med bästa parametrar
const sparade = kor(param, true);
const alla = sparade.filter(x => i(x, TEST));
const rapport = {};
for (const [namn, urval] of [['alla', alla], ['atp', alla.filter(x => x.atp)], ['challenger', alla.filter(x => !x.atp)]]) {
  rapport[namn] = { elo: matt(urval, x => x.elo), poang: matt(urval, x => x.poang), blandad: matt(urval, blanda(param.w)) };
}
console.log(`Matchvinnare ${period(TEST).join(' – ')}:`, JSON.stringify(rapport));

// --- 3. Kalibrering av matchvinnare (A är alltid vinnaren i datan – slumpa sida)
const vand = x => (x.mt.d + x.mt.a.charCodeAt(0)) % 2 === 1;
const kalib = (urval, prob, utfall) => {
  const fack = Array.from({ length: 10 }, () => ({ n: 0, p: 0, u: 0 }));
  for (const x of urval) { const p = prob(x), f = fack[Math.min(9, Math.floor(p * 10))]; f.n++; f.p += p; f.u += utfall(x); }
  return fack.filter(f => f.n >= 30).map(f => ({ n: f.n, modell: +(f.p / f.n).toFixed(3), utfall: +(f.u / f.n).toFixed(3) }));
};
const pBl = blanda(param.w);
const kalibMatch = kalib(alla, x => (vand(x) ? 1 - pBl(x) : pBl(x)), x => (vand(x) ? 0 : 1));

// --- 4. Övriga marknader på ATP-nivå. Dagsformens spridning (sd) trimmas på trimperiodens två sista år, redovisas på testperioden.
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
const trimRader = sparade.filter(x => i(x, [TRIM[1] - 2 * AR, TRIM[1]]) && komplett(x));
let bastSd = null;
// Valet görs på summan av games-, över/under- och setresultat-logloss: games ensam skiljer för lite mellan grannvärdena
const samlad = r => r.gamesLogloss + r.overLogloss + r.setLogloss;
for (const sd of [0, 0.02, 0.03, 0.035, 0.04, 0.045, 0.05, 0.06]) {
  const r = utvardera(trimRader, sd);
  console.log(`sd ${sd}: games-logloss ${r.gamesLogloss}, över/under ${r.overLogloss}, set ${r.setLogloss}, medel bo3 ${JSON.stringify(r.medelGames.bo3)} bo5 ${JSON.stringify(r.medelGames.bo5)}`);
  if (!bastSd || samlad(r) < samlad(bastSd)) bastSd = r;
}
param.sd = bastSd.sd;
console.log('Bäst sd:', param.sd);

// Challenger får egen spridning: med ATP-nivåns sd räknade modellen ca 0,6 games för mycket per match (forskning, 2026-12-14).
// Var fjärde kompletta Challenger-match från samma två år, för att hålla nere tiden.
const kompletCh = x => !x.atp && komplett({ ...x, atp: true });
const trimCh = sparade.filter(x => i(x, [TRIM[1] - 2 * AR, TRIM[1]]) && kompletCh(x)).filter((_, j) => j % 4 === 0);
let bastCh = null;
const sokningCh = [];
for (const sd of [0.035, 0.04, 0.045, 0.05, 0.055]) {
  const r = utvardera(trimCh, sd);
  sokningCh.push({ sd, games: r.gamesLogloss, overUnder: r.overLogloss, set: r.setLogloss, medelGames: r.medelGames.bo3 });
  console.log(`Challenger sd ${sd}: games-logloss ${r.gamesLogloss}, över/under ${r.overLogloss}, set ${r.setLogloss}, medel ${JSON.stringify(r.medelGames.bo3)}`);
  if (!bastCh || samlad(r) < samlad(bastCh)) bastCh = r;
}
param.sdChallenger = bastCh.sd;
console.log('Bäst sd Challenger:', param.sdChallenger, `(${trimCh.length} matcher)`);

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
console.log('Marknader ATP, testperioden:', JSON.stringify(marknadsrapport));
console.log('Kalibrering matchvinnare:', JSON.stringify(kalibMatch));

// Live: vikterna från de senaste åtta åren; dagsformens spridning från testen (stabil, kräver kompletta setresultat)
paramLive.sd = param.sd;
paramLive.sdChallenger = param.sdChallenger;
const perioder = { trim: period(TRIM), test: period(TEST), live: period(LIVE) };
writeFileSync(new URL('./data/parametrar.json', import.meta.url), JSON.stringify({ ...paramLive, trimmad: new Date().toISOString(), trimperiod: perioder.live }, null, 1));
writeFileSync(new URL('./data/backtest.json', import.meta.url), JSON.stringify({ korning: new Date().toISOString(), param, paramLive, perioder, sokning: resultat, test: rapport, kalibMatch, marknader: marknadsrapport, sokningSdChallenger: sokningCh }, null, 1));
