// Skattar hur mycket modellen ska vägas mot Kambi (lib/marknad.mjs: vag) ur alla sparade prediktioner med
// känt resultat: den vikt som ger lägst logloss över alla utfall. Under MIN_MATCHER matcher används en fast
// startvikt (0,5), eftersom några dussin matcher är för lite för att skatta den. → data/kalibrering.json
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { lasAllaMatcher } from './lib/data.mjs';
import { avgor } from './lib/avgor.mjs';
import { vag } from './lib/marknad.mjs';

const MIN_MATCHER = 150, STARTVIKT = 0.5;
const fil = p => new URL(p, import.meta.url);
const mapp = fil('./data/prediktioner/');

// Senaste prediktionen före matchstart per match
const sista = new Map();
if (existsSync(mapp)) for (const f of readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(new URL(f, mapp)));
  for (const m of d.matcher) if (m.marknader?.length && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}

const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const rader = [];
for (const m of sista.values()) {
  const d = dag(m.start);
  const r = resultat.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16);
  if (!r || r.ret) continue;
  for (const x of m.marknader) {
    // Marknader med bara ett öppet utfall (Kambis chans 100 %) räknas inte, se jamfor i lib/marknad.mjs
    if (!(x.marknadP > 0 && x.marknadP < 1)) continue;
    const res = avgor({ ...x, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r);
    if (res === 'vinst' || res === 'forlust') rader.push({ id: m.id, ra: x.radP ?? x.modellP, kp: x.marknadP, y: res === 'vinst' });
  }
}

const logloss = f => rader.reduce((s, r) => s - Math.log(Math.max(r.y ? f(r) : 1 - f(r), 1e-6)), 0) / rader.length;
const matcher = new Set(rader.map(r => r.id)).size;
const kurva = Array.from({ length: 11 }, (_, i) => i / 10).map(v => ({ vikt: v, logloss: rader.length ? +logloss(r => vag(r.ra, r.kp, v)).toFixed(4) : null }));
const bast = kurva.reduce((a, b) => (b.logloss < a.logloss ? b : a));
const skattad = matcher >= MIN_MATCHER;
const ut = {
  beraknad: new Date().toISOString(), matcher, utfall: rader.length, minMatcher: MIN_MATCHER,
  vikt: skattad ? bast.vikt : STARTVIKT, skattad, bastHittills: rader.length ? bast.vikt : null,
  loglossModell: rader.length ? +logloss(r => r.ra).toFixed(4) : null, loglossKambi: rader.length ? +logloss(r => r.kp).toFixed(4) : null,
  kurva,
};
writeFileSync(fil('./data/kalibrering.json'), JSON.stringify(ut, null, 1));
console.log(`kalibrering: ${matcher} matcher, ${rader.length} utfall, logloss modell ${ut.loglossModell} / Kambi ${ut.loglossKambi}, vikt ${ut.vikt}${skattad ? ' (skattad)' : ` (fast tills ${MIN_MATCHER} matcher)`}`);
