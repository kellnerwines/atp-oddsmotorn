// v3: fryst framåtriktat test av M1C på setmarknader (protokoll: docs/TESTPROTOKOLL_M1C_2027.md,
// konfiguration: config/frozen-m1c-2027.json). Läser bara produktionens sparade prognoser och oddshämtningar –
// inga nya Kambi-anrop, inga ändringar i produktionen. Observationer läggs till i data/lab/m1c-fryst/, skrivs aldrig över.
// node forskning/v3/m1c-fryst.mjs → data/lab/m1c-fryst/observationer.json + rapport.json
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { lasAllaMatcher } from '../../lib/data.mjs';
import { avgor } from '../../lib/avgor.mjs';
import { modellP } from '../../lib/marknad.mjs';
import { marknaderForm, justera } from '../../lib/modell.mjs';
import { kontrolleraMarknad, grupperaPrognos, utanMarginal } from '../../lib/v2/marknadskontroll.mjs';
import { fordelningFran } from '../../lib/v2/omvand.mjs';
import { bootstrap } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const KONFIG_TEXT = readFileSync(fil('../../config/frozen-m1c-2027.json'), 'utf8'), K = JSON.parse(KONFIG_TEXT);
const HASH = createHash('sha256').update(KONFIG_TEXT).digest('hex').slice(0, 16);
// TORRKORNING=1 START=… provkör logiken på äldre matcher i en separat mapp (räknas aldrig in i testet)
const TORR = !!process.env.TORRKORNING, START = TORR ? process.env.START ?? '2026-12-01' : K.start;
const UT = fil(TORR ? '../../data/lab/m1c-fryst-torrkorning/' : '../../data/lab/m1c-fryst/');
mkdirSync(UT, { recursive: true });
const lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;

// Prognosregel: senaste prognosen med oddshämtning minst 60 min före starttiden i samma prognos
const val = new Map();
for (const f of readdirSync(fil('../../data/prediktioner/')).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(fil(`../../data/prediktioner/${f}`)));
  for (const m of d.matcher) {
    if (!m.marknader?.length || !m.modell || m.baraMatchvinnare || m.start < START) continue;
    if (new Date(m.start) - new Date(d.oddsHamtade) >= 60 * 60e3) val.set(m.id, { m, fil: f, hamtad: d.oddsHamtade });
  }
}
// Slutodds (för CLV): sista oddshämtningen före start
const slut = new Map();
for (const f of readdirSync(fil('../../data/odds/')).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(fil(`../../data/odds/${f}`)));
  for (const m of d.matcher) if (new Date(d.hamtad) < new Date(m.start)) slut.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= START.slice(0, 4));

const obsFil = new URL('observationer.json', UT);
const obs = existsSync(obsFil) ? JSON.parse(readFileSync(obsFil)) : [];
const redan = new Set(obs.map(o => `${o.matchId}|${o.marketType}|${o.line}`));
let nya = 0;
for (const { m, fil: pf, hamtad } of val.values()) {
  const d = dag(m.start);
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret || !r.set?.length) continue; // inte spelad än, uppgiven eller utan resultat
  const grupper = grupperaPrognos(m).filter(g => kontrolleraMarknad(g, m.hemma, m.borta, m.bo5).ok);
  const mo = grupper.find(g => g.marknad === 'Match Odds'); if (!mo) continue;
  const kp = g => { const p = utanMarginal(g.utfall.map(o => o.odds)); return g.utfall.map((o, i) => ({ ...o, p: p[i] })); };
  const pm = kp(mo).find(o => o.namn === m.hemma).p, egen = m.modell.efter ?? m.modell.blandad, sd = m.niva === 'Challenger' ? K.sd.challenger : K.sd.atp;
  const f = w => { const [pA, pB] = justera(m.modell.pA, m.modell.pB, w === null ? egen : sig(w * lg(pm) + (1 - w) * lg(egen)), m.bo5, sd); return fordelningFran(marknaderForm(pA, pB, m.bo5, sd)); };
  const F = { M0: f(null), M1A: f(K.vikter.M1A), M1C: f(K.vikter.M1C) };
  for (const g of grupper.filter(g => ['Total Sets', 'Set Handicap', 'Set Betting'].includes(g.marknad))) {
    const u = kp(g), linje = g.marknad === 'Set Betting' ? null : g.hemmaLinje, nyckel = `${m.id}|${g.marknad}|${linje}`;
    if (redan.has(nyckel)) continue;
    const vinnare = u.filter(o => avgor({ marknad: g.marknad, utfall: o.namn, linje: o.linje, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r) === 'vinst');
    if (vinnare.length !== 1) continue;
    const utfall = u.map(o => ({ namn: o.namn, linje: o.linje, odds: o.odds, kambi: +o.p.toFixed(5), M0: +modellP(F.M0, m.hemma, m.borta, g.marknad, o.namn, o.linje).toFixed(5), M1A: +modellP(F.M1A, m.hemma, m.borta, g.marknad, o.namn, o.linje).toFixed(5), M1C: +modellP(F.M1C, m.hemma, m.borta, g.marknad, o.namn, o.linje).toFixed(5) }));
    // Slutodds för samma marknad och linje, om de finns
    const sm = slut.get(m.id)?.marknader.find(x => x.marknad === g.marknad && (linje == null || x.utfall.some(o => o.namn === m.hemma ? o.linje === linje : o.linje === -linje || o.linje === linje)));
    const slutP = sm && kontrolleraMarknad(sm, m.hemma, m.borta, m.bo5).ok ? Object.fromEntries(sm.utfall.map((o, i) => [o.namn, +utanMarginal(sm.utfall.map(x => x.odds))[i].toFixed(5)])) : null;
    obs.push({ matchId: m.id, predictionFile: pf, snapshotTimestamp: hamtad, scheduledStart: m.start, modelVersion: K.modelVersion, configurationHash: HASH,
      matchFormat: m.bo5 ? 'bo5' : 'bo3', level: m.niva, tournament: m.turnering, marketType: g.marknad, line: linje, outcomes: utfall, closing: slutP,
      winner: vinnare[0].namn, margin: +(g.utfall.reduce((a, o) => a + 1 / o.odds, 0) - 1).toFixed(4), archived: new Date().toISOString() });
    nya++;
  }
}
writeFileSync(obsFil, JSON.stringify(obs, null, 1));

// Rapport: primär hypotes (Total Sets 2,5 i bäst av 3) och sekundära, med kontrollpunkter
const ll = (o, k) => -Math.log(Math.min(1 - 1e-6, Math.max(1e-6, o.outcomes.find(x => x.namn === o.winner)[k])));
const vecka = o => Math.floor((dag(o.scheduledStart) + 3) / 7);
const test = (u, modell, konf) => {
  if (!u.length) return null;
  const diff = u.map(o => ll(o, modell) - ll(o, 'kambi')), b = bootstrap(diff, u.map(vecka), 10000, 23);
  return { matcher: new Set(u.map(o => o.matchId)).size, marknader: u.length, veckor: new Set(u.map(vecka)).size, diff: +b.medel.toFixed(5), ki95: b.ki95.map(x => +x.toFixed(5)), ...(konf ? { not: `formellt test med ${konf * 100} %-intervall görs vid ${K.formellaTest.vid.join(' och ')} matcher` } : {}) };
};
const primUrval = obs.filter(o => o.marketType === 'Total Sets' && o.line === 2.5 && o.matchFormat === 'bo3');
const n = new Set(primUrval.map(o => o.matchId)).size;
const rapport = {
  skapad: new Date().toISOString(), modelVersion: K.modelVersion, configurationHash: HASH, nyaObservationer: nya, observationer: obs.length,
  kvalificeradeMatcherPrimar: n, nastaKontrollpunkt: K.kontrollpunkter.find(x => x > n) ?? null,
  primar: test(primUrval, 'M1C', 0.975),
  sekundara: {
    'M1C Set Handicap': test(obs.filter(o => o.marketType === 'Set Handicap'), 'M1C'),
    'M1A Total Sets': test(primUrval, 'M1A'),
    'M1C Set Betting': test(obs.filter(o => o.marketType === 'Set Betting'), 'M1C'),
    'M0 Total Sets': test(primUrval, 'M0'),
    'M1C Brier Total Sets': (() => { const br = k => primUrval.reduce((a, o) => a + (1 - o.outcomes.find(x => x.namn === o.winner)[k]) ** 2, 0) / Math.max(1, primUrval.length); return primUrval.length ? { M1C: +br('M1C').toFixed(5), kambi: +br('kambi').toFixed(5) } : null; })(),
    // CLV: utfall där M1C ger minst 5 % värde och odds ≤ 3,5 (samma urval som gröna spel); slutets rättvisa chans × odds − 1
    'M1C CLV': (() => { const v = obs.flatMap(o => o.closing ? o.outcomes.filter(x => x.M1C * x.odds - 1 >= 0.05 && x.odds <= 3.5 && o.closing[x.namn] != null).map(x => o.closing[x.namn] * x.odds - 1) : []); return v.length ? { spel: v.length, medelCLV: +(v.reduce((a, b) => a + b, 0) / v.length).toFixed(4) } : null; })(),
  },
};
writeFileSync(new URL('rapport.json', UT), JSON.stringify(rapport, null, 1));
console.log(JSON.stringify(rapport, null, 1));
