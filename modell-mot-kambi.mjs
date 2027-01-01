// Modell mot Kambi på alla matcher med sparade odds och resultat: logloss för modellens egen chans, Kambis chans
// (marginalen borträknad) och den vägda chansen, per marknadsgrupp och period, med medelfel där matchen är enheten
// (utfallen i en match hänger ihop). Dessutom hur Kambis odds rör sig från utläggning till start jämfört med modellen
// (data/oddshistorik, bara matcher där öppningsoddsen verkligen är de första). Senaste prediktionen före start räknas.
// → data/modell-mot-kambi.json (läses av bygg-dashboard.mjs)
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { lasAllaMatcher } from './lib/data.mjs';
import { avgor } from './lib/avgor.mjs';
import { vag } from './lib/marknad.mjs';

// Efterkalibreringen och Challengers egen sd kom in i bygget 14/12 kl 22.44; matcher från 15/12 räknas med dem
const BYTE = '2026-12-15';
const fil = p => new URL(p, import.meta.url);
const kalib = existsSync(fil('./data/kalibrering.json')) ? JSON.parse(readFileSync(fil('./data/kalibrering.json'))) : null;
const VIKT = kalib?.vikt ?? 0.5;

const sista = new Map();
const mapp = fil('./data/prediktioner/');
for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, mapp)));
  for (const m of d.matcher) if (m.marknader?.length && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const grupp = m => (m === 'Match Odds' ? 'matchvinnare'
  : ['Set 1', 'Set 2', 'Set Betting', 'Total Sets', 'Set Handicap'].includes(m) ? 'set' : 'games');

const rader = [];
for (const m of sista.values()) {
  const d = dag(m.start);
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret) continue;
  for (const x of m.marknader) {
    if (!(x.marknadP > 0 && x.marknadP < 1)) continue; // bara ett öppet utfall, se jamfor i lib/marknad.mjs
    const u = avgor({ ...x, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r);
    if (u !== 'vinst' && u !== 'forlust') continue;
    rader.push({ id: m.id, efter: m.start >= BYTE, g: grupp(x.marknad), y: u === 'vinst', p: x.radP ?? x.modellP, k: x.marknadP });
  }
}

const ll = (p, y) => -Math.log(Math.max(1e-6, y ? p : 1 - p));
function matt(u) {
  if (!u.length) return { matcher: 0 };
  const per = new Map(), antal = new Map();
  for (const r of u) { per.set(r.id, (per.get(r.id) ?? 0) + ll(r.p, r.y) - ll(r.k, r.y)); antal.set(r.id, (antal.get(r.id) ?? 0) + 1); }
  const n = u.length, diff = [...per.values()].reduce((a, b) => a + b, 0) / n;
  const se = Math.sqrt([...per].reduce((s, [id, v]) => s + (v - diff * antal.get(id)) ** 2, 0)) / n;
  const snitt = f => +(u.reduce((s, r) => s + ll(f(r), r.y), 0) / n).toFixed(4);
  return { matcher: per.size, utfall: n, modell: snitt(r => r.p), kambi: snitt(r => r.k), vagd: snitt(r => vag(r.p, r.k, VIKT)),
    diff: +diff.toFixed(4), se: +se.toFixed(4) };
}
const tabell = {};
for (const [p, urval] of [['alla', rader], ['fore', rader.filter(r => !r.efter)], ['efter', rader.filter(r => r.efter)]])
  tabell[p] = Object.fromEntries(['alla', 'matchvinnare', 'set', 'games'].map(g => [g, matt(g === 'alla' ? urval : urval.filter(r => r.g === g))]));

// Oddsrörelse: där modellen avvek minst 3 procentenheter från Kambis öppningsodds och oddset sedan rörde sig minst 0,5
const hmapp = fil('./data/oddshistorik/');
const fair = mk => { const s = mk.utfall.reduce((a, o) => a + 1 / o.odds, 0); return Object.fromEntries(mk.utfall.map(o => [`${o.namn}|${o.linje ?? ''}`, 1 / o.odds / s])); };
const rorelse = { matcher: 0 };
for (const g of ['matchvinnare', 'set', 'games']) rorelse[g] = { mot: 0, bort: 0 };
if (existsSync(hmapp)) for (const f of readdirSync(hmapp).filter(f => f.endsWith('.json'))) {
  const h = JSON.parse(readFileSync(new URL(f, hmapp)));
  const m = sista.get(h.id);
  if (!h.slut || h.redanUte || !m) continue;
  rorelse.matcher++;
  for (const mo of h.oppning) {
    const ms = h.slut.find(x => x.marknad === mo.marknad);
    if (!ms) continue;
    const fo = fair(mo), fs = fair(ms);
    for (const x of m.marknader.filter(x => x.marknad === mo.marknad)) {
      const k = `${x.utfall}|${x.linje ?? ''}`;
      if (fo[k] == null || fs[k] == null) continue;
      const avvik = (x.radP ?? x.modellP) - fo[k], rorde = fs[k] - fo[k];
      if (Math.abs(avvik) < 0.03 || Math.abs(rorde) < 0.005) continue;
      rorelse[grupp(mo.marknad)][Math.sign(avvik) === Math.sign(rorde) ? 'mot' : 'bort']++;
    }
  }
}

const ut = { byggd: new Date().toISOString(), byte: BYTE, vikt: VIKT, tabell, rorelse };
writeFileSync(fil('./data/modell-mot-kambi.json'), JSON.stringify(ut, null, 1));
const a = tabell.alla.alla, e = tabell.efter.alla;
console.log(`modell mot Kambi: ${a.matcher} matcher, logloss ${a.modell} / ${a.kambi} (från ${BYTE}: ${e.matcher ?? 0} matcher, ${e.modell ?? '–'} / ${e.kambi ?? '–'})`);
