// v3: multipla jämförelser för M1-familjen från v2.0 (alla vikter, set och games, även dåliga resultat) och för
// den omvända marknadsmodellen (oberoende familjer). Läser per-match-observationerna från omvand-marknad.mjs.
// Enhet = match (veckoblocken är bara 3–4 på Kambi-datan, för få för en stabil bootstrap; redovisas som känslighet).
// node forskning/v3/multipel.mjs → reports/v3/06_MULTIPLE_TESTING.json
import { readFileSync, writeFileSync } from 'node:fs';
import { holm, bootstrapTest } from '../../lib/v2/multipel.mjs';

const fil = p => new URL(p, import.meta.url);
const obs = JSON.parse(readFileSync(fil('../../data/experiments/v3-omvand-obs.json')));
const SET = ['Total Sets', 'Set Handicap', 'Set Betting'], GAMES = ['Total Games', 'Game Handicap', 'Total Games - Set 1', 'Spelarens games'];
// Per match och modell: medel av familjernas skillnad mot Kambi inom set respektive games (bara oberoende familjer)
const enheter = (jamf, blockAv) => {
  const m = new Map();
  for (const o of obs) {
    for (const [namn, fam] of jamf) {
      const i = namn.indexOf(' '), modell = namn.slice(0, i), grupp = namn.slice(i + 1);
      if (o.modell !== modell || !o.oberoende || !(grupp === 'set' ? SET : grupp === 'games' ? GAMES : [grupp]).includes(o.fam) || !fam) continue;
      const e = m.get(o.id) ?? { block: blockAv(o), d: {}, s: {} };
      e.s[namn] ??= []; e.s[namn].push(o.diff); m.set(o.id, e);
    }
  }
  for (const e of m.values()) for (const [k, v] of Object.entries(e.s)) e.d[k] = v.reduce((a, b) => a + b, 0) / v.length;
  return [...m.values()];
};
const kor = (namn, jamforelser, blockAv) => {
  const e = enheter(jamforelser.map(k => [k, true]), blockAv), r = bootstrapTest(e, jamforelser, 10000);
  return holm(r.map(x => ({ ...x, p: x.p }))).sort((a, b) => jamforelser.indexOf(a.jamforelse) - jamforelser.indexOf(b.jamforelse));
};
const M1 = ['M0', 'M1A', 'M1B', 'M1C', 'M1D'].flatMap(m => [`${m} set`, `${m} games`]);
const R = ['R1 set', 'R2 set', 'R4 set', 'R3 games']; // bara oberoende familjer (ankarets familj räknas inte)
const match = o => o.id, vecka = o => Math.floor((o.d + 3) / 7);
const ut = {
  skapad: new Date().toISOString(), not: 'Tvåsidiga p-värden ur centrerad bootstrap (10 000 dragningar). Minus = bättre än Kambi.',
  M1_match: kor('M1', M1, match), M1_vecka: kor('M1', M1, vecka), omvand_match: kor('R', R, match),
};
writeFileSync(fil('../../reports/v3/06_MULTIPLE_TESTING.json'), JSON.stringify(ut, null, 1));
const f = x => (x >= 0 ? '+' : '') + x.toFixed(4);
for (const [k, v] of Object.entries(ut).filter(([k]) => k.includes('_'))) { console.log(`\n== ${k} (${v[0].block} block)`); for (const x of v) console.log(x.jamforelse.padEnd(24), f(x.medel), 'p', x.p.toFixed(4), 'Holm', x.holm.toFixed(4), 'maxT', x.maxT.toFixed(4)); }
