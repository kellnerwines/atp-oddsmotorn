// Modell v2 på de sparade Kambi-prognoserna: marknadsförankring (M1A–M1D) och dagsformsvarianter mot både
// utfallen och Kambis egna sidomarknader. Senaste prognosen före start per match. Kambis matchvinnarodds från samma
// hämtning används som ankare; sidomarknaden som utvärderas används aldrig som indata.
// Turneringshastighet och spelarspecifik varians ingår inte här (kräver underlaget från underlag.mjs för matcherna).
// [VARIANS='{"typ":"V2","sd":0.06,"gem":0}'] node forskning/v2/kambi-v2.mjs → data/experiments/v2-kambi.json
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { lasAllaMatcher, lasMatcher } from '../../lib/data.mjs';
import { Klutch, klutchJustera } from '../../lib/v2/klutch.mjs';
import { avgor } from '../../lib/avgor.mjs';
import { modellP } from '../../lib/marknad.mjs';
import { integrera, forankra } from '../../lib/v2/fordelning.mjs';
import { marknaderForm } from '../../lib/modell.mjs';
import { SD0 } from '../../lib/v2/varianter.mjs';
import { ll, llKat, rps, stod, bootstrap } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const mapp = fil('../../data/prediktioner/');
const sista = new Map();
for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, mapp)));
  for (const m of d.matcher) if (m.marknader?.length && m.modell && !m.baraMatchvinnare && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
const EXTRA = process.env.VARIANS ? JSON.parse(process.env.VARIANS) : null;

// Håll mot förväntat: statistik som publicerats 7 dagar efter turneringsstart, parametrar valda för 2026 (på 2025)
const klFil = fil('../../data/experiments/v2-ar-2026.json');
const KL = existsSync(klFil) ? JSON.parse(readFileSync(klFil)).valer : null;
const klutch = new Klutch(), klMatcher = lasMatcher().filter(x => x.sA && x.sB);
let klI = 0;
const klLas = (m, d) => { while (klI < klMatcher.length && klMatcher[klI].d + 7 <= d) klutch.lagg(klMatcher[klI++]); return klutch.las(m.idA, m.idB, d); };

const MODELLER = {
  M0: { vikt: 0 }, M1A: { vikt: 1 }, M1B: { vikt: 0.9 }, M1C: { vikt: 0.8 }, M1D: { vikt: 0.5 },
  ...(KL ? { M7_hall: { vikt: 0, klutch: true }, M7_hall_M1A: { vikt: 1, klutch: true } } : {}),
  ...(EXTRA ? { M3_extra: { vikt: 0, varians: EXTRA }, M5_extra: { vikt: 1, varians: EXTRA } } : {}),
};
const sidoFamilj = mk => (mk === 'Total Sets' || mk === 'Set Handicap' || mk === 'Set Betting' ? 'set' : mk === 'Total Games' ? 'games'
  : mk === 'Game Handicap' || mk === 'Total Games - Set 1' || mk.startsWith('Total games won by') ? 'fler games' : null);
// Marknaden "vinner sitt första servegame" går inte att avgöra: resultaten saknar poäng-för-poäng-data.
const SPELARGAMES = 'Spelarens games';

const rader = [], sido = [];
let utanAnkare = 0, ejKonv = 0;
for (const m of [...sista.values()].sort((a, b) => a.start.localeCompare(b.start))) {
  const d = dag(m.start);
  const kl = KL ? klLas(m, d) : null;
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret || !r.set?.length) continue;
  const mo = m.marknader.find(x => x.marknad === 'Match Odds' && x.utfall === m.hemma);
  if (!mo || !(mo.marknadP > 0 && mo.marknadP < 1)) { utanAnkare++; continue; }
  const hemmaVann = r.a === m.idA, set = hemmaVann ? r.set : r.set.map(([a, b]) => [b, a]);
  const y = { games: r.ga + r.gb, antalSet: set.length, tb: set.some(([a, b]) => a + b === 13), setRes: `${set.filter(([a, b]) => a > b).length}-${set.filter(([a, b]) => a < b).length}`, hemmaVann };
  const rad = { id: m.id, d: m.start.slice(0, 10), niva: m.niva };
  for (const [namn, k] of Object.entries(MODELLER)) {
    const varians = k.varians ? (k.varians.typ === 'V2' ? { typ: 'V2', sdA: k.varians.sd, sdB: k.varians.sd, sdGem: k.varians.gem } : { typ: 'V1', sdA: k.varians.sd, sdB: k.varians.sd })
      : { typ: 'V0', sd: m.niva === 'Challenger' ? SD0.challenger : SD0.atp };
    const egen = m.modell.efter ?? m.modell.blandad; // efterkalibreringen finns i prognoserna från mitten av december
    const malP = sig(k.vikt * lg(mo.marknadP) + (1 - k.vikt) * lg(egen));
    const kp = k.klutch ? klutchJustera(m.modell.pA, m.modell.pB, kl, KL[m.niva === 'Challenger' ? 'challenger' : 'atp'].kl) : m.modell;
    const fa = forankra({ pA: kp.pA, pB: kp.pB, mal: malP, bo5: m.bo5, varians });
    if (!fa.konvergerade) ejKonv++;
    const f = integrera(fa.pA, fa.pB, m.bo5, varians);
    const [min, max] = stod(m.bo5), avg = m.bo5 ? 5 : 3;
    rad[namn] = { rps: rps(f.totalGames, y.games, min, max), avg: ll(f.antalSet[avg] ?? 0, y.antalSet === avg), tb: ll(f.tiebreak, y.tb), setRes: llKat(f.setResultat, y.setRes), match: ll(f.matchA, y.hemmaVann) };
    // Mot Kambis sidomarknader
    const setDiff = {};
    for (const [kk, p] of Object.entries(f.setResultat)) { const [a, b] = kk.split('-').map(Number); setDiff[a - b] = (setDiff[a - b] ?? 0) + p; }
    const fo = { matchA: f.matchA, setResultat: f.setResultat, setDiff, antalSet: f.antalSet, totalGames: f.totalGames };
    // Game handicap, games i första set och spelarens games finns bara i produktionens poängmodell (dagsform V0)
    if (varians.typ === 'V0') {
      const mk = marknaderForm(fa.pA, fa.pB, m.bo5, varians.sd);
      Object.assign(fo, { gameDiff: mk.gameDiff, gamesA: mk.gamesA, gamesB: mk.gamesB, set1Games: mk.set1.games });
    }
    for (const x of m.marknader) {
      const fam = sidoFamilj(x.marknad);
      if (!fam || !(x.marknadP > 0 && x.marknadP < 1)) continue;
      const u = avgor({ ...x, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r);
      if (u !== 'vinst' && u !== 'forlust') continue;
      const p = modellP(fo, m.hemma, m.borta, x.marknad, x.utfall, x.linje);
      if (p == null) continue;
      const mkNamn = x.marknad.startsWith('Total games won by') ? SPELARGAMES : x.marknad;
      sido.push({ id: m.id, modell: namn, fam, mk: mkNamn, d: ll(Math.min(1 - 1e-6, Math.max(1e-6, p)), u === 'vinst') - ll(x.marknadP, u === 'vinst'), kambi: ll(x.marknadP, u === 'vinst') });
    }
  }
  rader.push(rad);
}

const ut = { skapad: new Date().toISOString(), matcher: rader.length, utanAnkare, ejKonvergerade: ejKonv, modeller: Object.keys(MODELLER), motUtfall: {}, motKambi: {} };
for (const namn of Object.keys(MODELLER)) {
  ut.motUtfall[namn] = {};
  for (const k of ['rps', 'avg', 'tb', 'setRes', 'match']) {
    const v = rader.map(r => r[namn][k]), v0 = rader.map(r => r.M0[k]);
    ut.motUtfall[namn][k] = { medel: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(5), motM0: bootstrap(v.map((x, i) => x - v0[i]), null, 10000, 7) };
  }
  ut.motKambi[namn] = {};
  for (const fam of ['set', 'games', 'Total Sets', 'Set Handicap', 'Total Games', 'fler games', 'Game Handicap', 'Total Games - Set 1', SPELARGAMES]) {
    const u = sido.filter(s => s.modell === namn && (s.fam === fam || s.mk === fam));
    if (!u.length) continue;
    ut.motKambi[namn][fam] = { utfall: u.length, kambi: +(u.reduce((a, s) => a + s.kambi, 0) / u.length).toFixed(5), diff: bootstrap(u.map(s => s.d), u.map(s => s.id), 10000, 7) };
  }
}
mkdirSync(fil('../../data/experiments/'), { recursive: true });
writeFileSync(fil('../../data/experiments/v2-kambi.json'), JSON.stringify(ut, null, 1));
const f4 = x => (x >= 0 ? '+' : '') + x.toFixed(4);
console.log(`${rader.length} Kambi-matcher (${utanAnkare} utan matchodds, ${ejKonv} ej konvergerade)`);
for (const namn of Object.keys(MODELLER)) {
  const u = ut.motUtfall[namn], k = ut.motKambi[namn];
  console.log(namn.padEnd(9), 'RPS', u.rps.medel, 'avg', u.avg.medel, 'tb', u.tb.medel, 'match', u.match.medel, '| mot Kambi:',
    Object.entries(k).map(([fam, v]) => `${fam} ${f4(v.diff.medel)} [${f4(v.diff.ki95[0])}, ${f4(v.diff.ki95[1])}]`).join(' · '));
}
