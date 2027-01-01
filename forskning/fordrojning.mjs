// Läcker backtestet framtida statistik? Live har vi resultat dagen efter (lottnings-PDF:er) men serve-/returstatistik
// först när ManTennisData uppdateras, ungefär en vecka senare. I backtestet har alla matcher i en turnering samma
// dag (turneringens start) och statistiken läggs in direkt, så omgång 2 får se omgång 1:s statistik.
// Här fördröjs statistiken FORD dagar (Elo uppdateras direkt) och matchvinnarens logloss jämförs på senaste året.
// FORD=7 node forskning/fordrojning.mjs
import { readFileSync } from 'node:fs';
import { lasMatcher } from '../lib/data.mjs';
import { Rating } from '../lib/rating.mjs';

const param = JSON.parse(readFileSync(new URL('../data/parametrar.json', import.meta.url)));
const FORD = (process.env.FORD ?? '0,3,7,14').split(',').map(Number);
const matcher = lasMatcher(), slut = matcher.at(-1).d + 1, TEST = slut - 365;

function kor(ford) {
  const r = new Rating(param), ko = [], ut = new Map();
  const statsNu = mt => {
    // Statistiken läggs in i efterhand: spara Elo och räknare, kör hela uppdateringen, återställ det som inte är statistik
    const spar = [mt.a, mt.b].map(id => { const s = r.spelare.get(id); return s && { id, elo: structuredClone(s.elo), matcher: s.matcher, senast: s.senast }; });
    r.uppdatera(mt);
    for (const x of spar) if (x) Object.assign(r.spelare.get(x.id), { elo: x.elo, matcher: x.matcher, senast: x.senast });
  };
  for (const [i, mt] of matcher.entries()) {
    while (ko.length && ko[0].d + ford <= mt.d) statsNu(ko.shift().mt);
    if (mt.d >= TEST) {
      const a = r.spelare.get(mt.a), b = r.spelare.get(mt.b);
      if (!mt.ret && a?.statMatcher >= 10 && b?.statMatcher >= 10) ut.set(i, r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5).blandad);
    }
    if (!ford || !mt.sA || !mt.sB) { r.uppdatera(mt); continue; }
    r.uppdatera({ ...mt, sA: null, sB: null }); // Elo direkt
    ko.push({ d: mt.d, mt });
  }
  return ut;
}
const res = FORD.map(f => [f, kor(f)]);
const gem = [...res[0][1].keys()].filter(i => res.every(([, u]) => u.has(i)));
for (const [f, u] of res) {
  const l = gem.reduce((s, i) => s - Math.log(Math.max(1e-9, u.get(i))), 0) / gem.length;
  console.log(`fördröjning ${String(f).padStart(2)} dagar: ${gem.length} matcher, logloss matchvinnare ${l.toFixed(4)}`);
}
