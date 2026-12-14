// Experiment: jämför dagens modell, modellen med de nya features och Kambi på de matcher där Kambis odds
// sparats före start och resultatet finns. Alla utfall i varje marknad räknas som egna ja/nej-utfall (som i
// kalibrera.mjs). Både dagens modell och varianten räknas om här på samma sätt, så att bara featuren skiljer.
// Kör: node forskning/kambi.mjs  (efter features.mjs och matchvinnare.mjs)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { lasAllaMatcher } from '../lib/data.mjs';
import { avgor } from '../lib/avgor.mjs';
import { modellP, vag } from '../lib/marknad.mjs';
import { marknaderForm, justera } from '../lib/modell.mjs';
import { lg, sig, KOMBO, KAND } from './kandidater.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('../data/parametrar.json')));
const { kombination, basVikt } = JSON.parse(readFileSync(fil('./ut/matchvinnare.json')));
const rader = JSON.parse(readFileSync(fil('./ut/features.json'))).filter(r => !r.tunn).filter(r => r.ds >= '20261101');

const sista = new Map();
const mapp = fil('../data/prediktioner/');
for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, mapp)));
  for (const m of d.matcher) if (m.marknader?.length && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;

const grupp = m => m === 'Match Odds' ? 'matchvinnare'
  : ['Set 1', 'Set 2', 'Set Betting', 'Total Sets', 'Set Handicap'].includes(m) ? 'set' : 'games';
const fordelning = (pA, pB, bo5, malP) => {
  const [a, b] = justera(pA, pB, malP, bo5, param.sd);
  const mk = marknaderForm(a, b, bo5, param.sd);
  const setDiff = {};
  for (const [k, p] of Object.entries(mk.setResultat)) { const [x, y] = k.split('-').map(Number); setDiff[x - y] = (setDiff[x - y] ?? 0) + p; }
  return { matchA: mk.matchA, set1A: mk.set1.vinstA, set2A: mk.set2.vinstA, hallA: mk.forstaServegameA, hallB: mk.forstaServegameB,
    setResultat: mk.setResultat, setDiff, antalSet: mk.antalSet, totalGames: mk.totalGames, gameDiff: mk.gameDiff,
    gamesA: mk.gamesA, gamesB: mk.gamesB, set1Games: mk.set1.games };
};

const ut = [];
let saknas = 0;
for (const m of sista.values()) {
  const d = dag(m.start);
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret) continue;
  const fr = rader.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!fr) { saknas++; continue; }
  const somA = fr.a === m.idA; // radens A = Kambis hemma?
  const pNy = sig([lg(fr.base), ...KOMBO.flatMap(k => KAND[k](fr))].reduce((s, v, j) => s + v * kombination.vikter[j], 0));
  const pBas = sig(lg(fr.base) * basVikt);
  const [pA, pB] = somA ? [fr.pA, fr.pB] : [fr.pB, fr.pA];
  const fBas = fordelning(pA, pB, m.bo5, somA ? pBas : 1 - pBas), fNy = fordelning(pA, pB, m.bo5, somA ? pNy : 1 - pNy);
  for (const x of m.marknader) {
    const res = avgor({ ...x, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r);
    if (res !== 'vinst' && res !== 'forlust') continue;
    const bas = modellP(fBas, m.hemma, m.borta, x.marknad, x.utfall, x.linje), ny = modellP(fNy, m.hemma, m.borta, x.marknad, x.utfall, x.linje);
    if (bas == null || ny == null) continue;
    ut.push({ id: m.id, niva: m.niva, g: grupp(x.marknad), marknad: x.marknad, y: res === 'vinst', live: x.radP ?? x.modellP, bas, ny, kambi: x.marknadP });
  }
}
const ll = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p));
const matt = u => {
  const f = k => +(u.reduce((s, r) => s + ll(typeof k === 'function' ? k(r) : r[k], r.y), 0) / u.length).toFixed(4);
  return { matcher: new Set(u.map(r => r.id)).size, utfall: u.length, live: f('live'), dagens: f('bas'), nya: f('ny'), kambi: f('kambi'),
    'dagens 50/50 Kambi': f(r => vag(r.bas, r.kambi, 0.5)), 'nya 50/50 Kambi': f(r => vag(r.ny, r.kambi, 0.5)),
    'nya 20/80 Kambi': f(r => vag(r.ny, r.kambi, 0.2)), 'nya−dagens': se(u, 'ny', 'bas'), 'nya−Kambi': se(u, 'ny', 'kambi') };
};
// Skillnad i logloss per utfall med medelfel, där matchen är enheten (utfallen i en match hänger ihop)
function se(u, x, y) {
  const per = new Map();
  for (const r of u) { const v = per.get(r.id) ?? [0, 0]; v[0] += ll(r[x], r.y) - ll(r[y], r.y); v[1]++; per.set(r.id, v); }
  const n = u.length, m = [...per.values()].reduce((s, v) => s + v[0], 0) / n;
  const varians = [...per.values()].reduce((s, [d, k]) => s + (d - m * k) ** 2, 0) / n ** 2;
  return `${m.toFixed(4)} ±${Math.sqrt(varians).toFixed(4)}`;
}
const rapport = { saknarFeatures: saknas };
for (const g of ['matchvinnare', 'set', 'games']) rapport[g] = matt(ut.filter(r => r.g === g));
rapport.alla = matt(ut);
for (const m of ['Set Handicap', 'Total Sets']) rapport[m] = matt(ut.filter(r => r.marknad === m));
console.table(rapport.alla && Object.fromEntries(Object.entries(rapport).filter(([k]) => k !== 'saknarFeatures')));
console.log(`matcher utan feature-rad (för lite statistik): ${saknas}`);
writeFileSync(fil('./ut/kambi.json'), JSON.stringify(rapport, null, 1));
