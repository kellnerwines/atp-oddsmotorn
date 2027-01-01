// ChatGPT-granskningens förslag "M2": låt Kambis matchvinnare (utan marginal) bestämma styrkeskillnaden och låt
// modellen bara stå för matchens serveprofil (hur ofta serven hålls). Serve-chanserna förskjuts lika mycket åt var sitt
// håll tills poängmodellens matchchans = Kambis, och set-/games-marknaderna räknas om. Jämförs med dagens modell (M1)
// och Kambi på alla sparade prediktioner med resultat. node forskning/m2-kambilast.mjs
import { readFileSync, readdirSync } from 'node:fs';
import { lasAllaMatcher } from '../lib/data.mjs';
import { avgor } from '../lib/avgor.mjs';
import { modellP, vag } from '../lib/marknad.mjs';
import { marknaderForm, justera } from '../lib/modell.mjs';

const param = JSON.parse(readFileSync(new URL('../data/parametrar.json', import.meta.url)));
const mapp = new URL('../data/prediktioner/', import.meta.url);
const sista = new Map();
for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, mapp)));
  for (const m of d.matcher) if (m.marknader?.length && m.modell && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const grupp = m => (m === 'Match Odds' ? 'matchvinnare'
  : ['Set 1', 'Set 2', 'Set Betting', 'Total Sets', 'Set Handicap'].includes(m) ? 'set' : 'games');
const fordelning = mk => {
  const setDiff = {};
  for (const [k, p] of Object.entries(mk.setResultat)) { const [a, b] = k.split('-').map(Number); setDiff[a - b] = (setDiff[a - b] ?? 0) + p; }
  return { matchA: mk.matchA, set1A: mk.set1.vinstA, set2A: mk.set2.vinstA, hallA: mk.forstaServegameA, hallB: mk.forstaServegameB,
    setResultat: mk.setResultat, setDiff, antalSet: mk.antalSet, totalGames: mk.totalGames, gameDiff: mk.gameDiff,
    gamesA: mk.gamesA, gamesB: mk.gamesB, set1Games: mk.set1.games };
};

const rader = [];
for (const m of sista.values()) {
  const d = dag(m.start);
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret || m.baraMatchvinnare) continue;
  const mo = m.marknader.find(x => x.marknad === 'Match Odds' && x.utfall === m.hemma);
  if (!mo || !(mo.marknadP > 0 && mo.marknadP < 1)) continue;
  const sd = m.niva === 'Challenger' ? (param.sdChallenger ?? param.sd) : param.sd;
  const [pA, pB] = justera(m.modell.pA, m.modell.pB, mo.marknadP, m.bo5, sd);
  const f2 = fordelning(marknaderForm(pA, pB, m.bo5, sd));
  for (const x of m.marknader) {
    if (!(x.marknadP > 0 && x.marknadP < 1)) continue;
    const u = avgor({ ...x, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r);
    if (u !== 'vinst' && u !== 'forlust') continue;
    const p2 = modellP(f2, m.hemma, m.borta, x.marknad, x.utfall, x.linje);
    if (p2 == null) continue;
    rader.push({ id: m.id, g: grupp(x.marknad), mk: x.marknad, y: u === 'vinst', m1: x.radP ?? x.modellP, m2: Math.min(Math.max(p2, 1e-4), 1 - 1e-4), k: x.marknadP });
  }
}
const ll = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p));
const rad = (namn, u) => {
  const L = f => u.reduce((s, r) => s + ll(f(r), r.y), 0) / u.length;
  // medelfel för M2 − Kambi med matchen som enhet
  const per = new Map(); for (const r of u) per.set(r.id, (per.get(r.id) ?? 0) + ll(r.m2, r.y) - ll(r.k, r.y));
  const v = [...per.values()], n = u.length, se = Math.sqrt(v.length) * Math.sqrt(v.reduce((s, x) => s + (x - v.reduce((a, b) => a + b, 0) / v.length) ** 2, 0) / v.length) / n;
  const bastV = [0, 0.1, 0.2, 0.3, 0.5].map(w => [w, L(r => vag(r.m2, r.k, w))]).reduce((a, b) => (b[1] < a[1] ? b : a));
  console.log(`${namn.padEnd(14)} ${String(new Set(u.map(r => r.id)).size).padStart(4)} matcher ${String(n).padStart(5)} utfall | M1 ${L(r => r.m1).toFixed(4)} | M2 ${L(r => r.m2).toFixed(4)} | Kambi ${L(r => r.k).toFixed(4)} | M2−Kambi ${(L(r => r.m2) - L(r => r.k)).toFixed(4)} ± ${se.toFixed(4)} | bästa vikt M2 ${bastV[0]} → ${bastV[1].toFixed(4)}`);
};
rad('set', rader.filter(r => r.g === 'set'));
rad('games', rader.filter(r => r.g === 'games'));
for (const mk of ['Set Handicap', 'Total Sets', 'Total Games', 'Game Handicap']) rad(mk, rader.filter(r => r.mk === mk));
