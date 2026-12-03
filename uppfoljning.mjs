// Bokför flaggade spel (modellen ser ≥ 5 % värde, inga varningar) i data/spel.json, följer oddsen fram till
// matchstart (senast sedda odds, dvs. dagens körning) och avgör spelen när resultatet finns i ManTennisData (uppdateras veckovis).
// Pappersspel: 1 enhet per spel.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { lasAllaMatcher } from './lib/data.mjs';
import { avgor } from './lib/avgor.mjs';

export const VARDE = 0.05;
const fil = p => new URL(p, import.meta.url);
const bok = existsSync(fil('./data/spel.json')) ? JSON.parse(readFileSync(fil('./data/spel.json'))) : { spel: {} };
const pred = JSON.parse(readFileSync(fil('./data/prediktioner/latest.json')));
const nu = new Date();
const nyckel = (m, x) => `${m.id}|${x.marknad}|${x.utfall}|${x.linje ?? ''}`;

// 1. Nya flaggor och uppdaterade odds
let nya = 0;
for (const m of pred.matcher) {
  if (new Date(m.start) <= nu) continue;
  for (const x of m.marknader) {
    const k = nyckel(m, x), s = bok.spel[k];
    if (s) { s.senasteOdds = x.odds; s.senasteModellP = x.modellP; s.senastSedd = pred.oddsHamtade; continue; }
    if (x.varde < VARDE || m.varningar.length) continue;
    bok.spel[k] = {
      matchId: m.id, start: m.start, niva: m.niva, turnering: m.turnering, underlag: m.underlag,
      hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB,
      marknad: x.marknad, utfall: x.utfall, linje: x.linje,
      odds: x.odds, modellP: x.modellP, marknadP: x.marknadP, varde: x.varde, flaggad: pred.oddsHamtade,
      senasteOdds: x.odds, senasteModellP: x.modellP, senastSedd: pred.oddsHamtade, resultat: null,
    };
    nya++;
  }
}

// 2. Avgör spel vars match är spelad
const oavgjorda = Object.values(bok.spel).filter(s => !s.resultat && new Date(s.start) < new Date(nu - 3 * 3600e3));
let avgjorda = 0;
if (oavgjorda.length) {
  const matcher = lasAllaMatcher().filter(m => m.ds >= '2026');
  const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
  for (const s of oavgjorda) {
    const d = dag(s.start);
    // ManTennisData daterar matcher med turneringens startdag
    const mt = matcher.find(m => ((m.a === s.idA && m.b === s.idB) || (m.a === s.idB && m.b === s.idA)) && d - m.d >= -1 && d - m.d <= 16);
    if (!mt) {
      if (d < dag(nu.toISOString()) - 21) { s.resultat = 'saknas'; avgjorda++; }
      continue;
    }
    s.resultat = avgor(s, mt);
    s.matchResultat = (mt.a === s.idA ? mt.set : mt.set.map(([a, b]) => [b, a])).map(x => x.join('-')).join(' ') + (mt.ret ? ' (uppgivet)' : '');
    avgjorda++;
  }
}

bok.uppdaterad = nu.toISOString();
writeFileSync(fil('./data/spel.json'), JSON.stringify(bok, null, 1));
const alla = Object.values(bok.spel);
console.log(`${nya} nya flaggade spel, ${avgjorda} avgjorda, totalt ${alla.length} (${alla.filter(s => !s.resultat).length} öppna)`);
