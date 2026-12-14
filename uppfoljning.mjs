// Bokför gröna spel (lib/marknad.mjs: gront – från 2026-12-09 ett per match, odds ≤ 3,5; inga varningar) i data/spel.json, följer oddsen fram till
// matchstart (senast sedda odds, dvs. dagens körning) och avgör spelen när resultatet finns i ManTennisData (uppdateras veckovis).
// Pappersspel: 1 enhet per spel.
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { lasAllaMatcher } from './lib/data.mjs';
import { avgor } from './lib/avgor.mjs';
import { gront, testlage } from './lib/marknad.mjs';

const fil = p => new URL(p, import.meta.url);
const bok = existsSync(fil('./data/spel.json')) ? JSON.parse(readFileSync(fil('./data/spel.json'))) : { spel: {} };
const pred = JSON.parse(readFileSync(fil('./data/prediktioner/latest.json')));
const nu = new Date();
const nyckel = (m, x) => `${m.id}|${x.marknad}|${x.utfall}|${x.linje ?? ''}`;
// Favorit = utfallet med lägst odds i sin marknad (samma linje; handikapp −1,5 hör ihop med motståndarens +1,5). Lika odds → null.
const favorit = (m, x) => {
  const motLinje = /Handicap/.test(x.marknad) ? -(x.linje ?? 0) : (x.linje ?? 0);
  const andra = m.marknader.filter(y => y.marknad === x.marknad && (y.linje ?? 0) === motLinje && !(y.utfall === x.utfall && y.linje === x.linje));
  if (!andra.length) return null;
  const minst = Math.min(...andra.map(y => y.odds));
  return x.odds < minst ? true : x.odds > minst ? false : null;
};

// 1. Nya flaggor och uppdaterade odds
let nya = 0;
for (const m of pred.matcher) {
  if (new Date(m.start) <= nu) continue;
  // Regel 2: matchen har redan ett grönt spel bokfört → inget nytt även om ett annat utfall blivit bäst
  const harSpel = Object.values(bok.spel).some(s => s.matchId === m.id && s.regel === 3);
  const bast = gront(m.marknader);
  for (const x of m.marknader) {
    const k = nyckel(m, x), s = bok.spel[k];
    if (s) { s.senasteOdds = x.odds; s.senasteModellP = x.modellP; s.senastSedd = pred.oddsHamtade; continue; }
    if (x !== bast || harSpel || m.varningar.length) continue;
    bok.spel[k] = {
      matchId: m.id, start: m.start, niva: m.niva, turnering: m.turnering, underlag: m.underlag,
      hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB,
      marknad: x.marknad, utfall: x.utfall, linje: x.linje,
      odds: x.odds, modellP: x.modellP, radP: x.radP, marknadP: x.marknadP, varde: x.varde, flaggad: pred.oddsHamtade, favorit: favorit(m, x),
      tunt: (m.osakert?.length ?? 0) > 0,
      senasteOdds: x.odds, senasteModellP: x.modellP, senastSedd: pred.oddsHamtade, resultat: null, regel: 3,
    };
    nya++;
  }
}

// Spel bokförda innan favorit sparades: hämta marknaden ur sparade prediktioner
const saknarFav = Object.values(bok.spel).filter(s => !('favorit' in s));
if (saknarFav.length) {
  const mapp = fil('./data/prediktioner/');
  const perMatch = new Map();
  for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort())
    for (const m of JSON.parse(readFileSync(new URL(f, mapp))).matcher) perMatch.set(m.id, m);
  for (const s of saknarFav) {
    const m = perMatch.get(s.matchId), x = m?.marknader.find(y => nyckel(m, y) === nyckel({ id: s.matchId }, s));
    if (x) s.favorit = favorit(m, { ...x, odds: s.odds });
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

bok.testlage = testlage(Object.values(bok.spel));
bok.uppdaterad = nu.toISOString();
writeFileSync(fil('./data/spel.json'), JSON.stringify(bok, null, 1));
const alla = Object.values(bok.spel);
console.log(`${nya} nya flaggade spel, ${avgjorda} avgjorda, totalt ${alla.length} (${alla.filter(s => !s.resultat).length} öppna)${bok.testlage.varning ? ' – VARNING: set-testet går tydligt back' : ''}`);
