// Räknar modellens sannolikheter för alla marknader i senaste Kambi-hämtningen och jämför med marknaden.
// → data/prediktioner/ÅÅÅÅ-MM-DDTHH-MM.json och data/prediktioner/latest.json
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { lasMatcher, lasTurneringar, underlag } from './lib/data.mjs';
import { Rating } from './lib/rating.mjs';
import { marknaderForm, justera, over } from './lib/modell.mjs';
import { skapaUppslag, normalisera } from './lib/namn.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('./data/parametrar.json')));
const VARDE = 0.05; // flagga spel där modellen ger minst 5 % förväntad avkastning
const MIN_HISTORIK = 10;

// Ratings fram till senaste spelade match
const matcher = lasMatcher();
const r = new Rating(param);
for (const mt of matcher) r.uppdatera(mt);
const idag = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) / 864e5;

// Kambis spelarnamn → id (bara spelare med matcher, senast spelade vinner)
const profiler = {};
for (const mt of matcher) { profiler[mt.a] = { namn: mt.namnA, senast: mt.ds }; profiler[mt.b] = { namn: mt.namnB, senast: mt.ds }; }
const hitta = skapaUppslag(Object.fromEntries(Object.entries(profiler).map(([id, p]) => [id, { id, ...p }])));

// Kambis turneringsnamn → underlag och bäst av 5 (senaste turneringen med samma ort eller namn)
const turneringar = Object.values(lasTurneringar()).sort((a, b) => (a.start_dtm < b.start_dtm ? 1 : -1));
function turnering(namn) {
  const n = normalisera(namn.replace(/qualification|qualifying|\d+/gi, ''));
  const t = turneringar.find(t => [t.location, t.name, t.slug].some(x => x && normalisera(x).includes(n)));
  return t ? { u: underlag(t), bo5: t.series_id === 'gs' && !/qualif/i.test(namn), namn: t.name, hittad: true }
    : { u: 'hard', bo5: false, namn, hittad: false };
}

const oddsfil = readdirSync(fil('./data/odds/')).sort().at(-1);
const { hamtad, matcher: kambi } = JSON.parse(readFileSync(fil(`./data/odds/${oddsfil}`)));

const ut = [];
for (const km of kambi) {
  const A = hitta(km.hemma), B = hitta(km.borta);
  const t = turnering(km.turnering ?? '');
  const varningar = [];
  if (!t.hittad) varningar.push(`okänt underlag för "${km.turnering}", räknar som hard`);
  if (!A || !B) { ut.push({ ...km, varningar: [...varningar, `saknar historik: ${!A ? km.hemma : km.borta}`], marknader: [] }); continue; }
  for (const [id, namn] of [[A.id, km.hemma], [B.id, km.borta]]) {
    const s = r.spelare.get(id);
    if ((s?.statMatcher ?? 0) < MIN_HISTORIK) varningar.push(`${namn}: bara ${s?.statMatcher ?? 0} matcher med statistik`);
    if (s?.senast && idag - Date.UTC(+s.senast.slice(0, 4), +s.senast.slice(4, 6) - 1, +s.senast.slice(6, 8)) / 864e5 > 120) varningar.push(`${namn}: inte spelat sedan ${s.senast}`);
  }
  const f = r.forutsag(A.id, B.id, t.u, idag, t.bo5);
  const [pA, pB] = justera(f.pA, f.pB, f.blandad, t.bo5, param.sd);
  const mk = marknaderForm(pA, pB, t.bo5, param.sd);
  const setDiff = {};
  for (const [k, p] of Object.entries(mk.setResultat)) { const [a, b] = k.split('-').map(Number); setDiff[a - b] = (setDiff[a - b] ?? 0) + p; }
  const arA = n => n === km.hemma, under = (d, l) => 1 - over(d, l);
  const spelarenA = label => label.includes(km.hemma) ? true : label.includes(km.borta) ? false : null;

  // Modellens sannolikhet för ett utfall i en Kambi-marknad (null = marknaden stöds inte)
  function modellP(marknad, o) {
    const m = marknad, n = o.namn, l = o.linje;
    if (m === 'Match Odds') return arA(n) ? mk.matchA : 1 - mk.matchA;
    if (m === 'Set 1') return arA(n) ? mk.set1.vinstA : 1 - mk.set1.vinstA;
    if (m === 'Set 2') return arA(n) ? mk.set2.vinstA : 1 - mk.set2.vinstA;
    if (m === 'Set Betting') return mk.setResultat[n] ?? null;
    if (m === 'Total Sets') return n === 'Over' ? over(mk.antalSet, l) : under(mk.antalSet, l);
    if (m === 'Total Games') return n === 'Over' ? over(mk.totalGames, l) : under(mk.totalGames, l);
    if (m === 'Total Games - Set 1') return n === 'Over' ? over(mk.set1.games, l) : under(mk.set1.games, l);
    if (m === 'Game Handicap') return arA(n) ? over(mk.gameDiff, -l) : under(mk.gameDiff, l);
    if (m === 'Set Handicap') return arA(n) ? over(setDiff, -l) : under(setDiff, l);
    if (m.startsWith('Total games won by')) {
      const d = spelarenA(m) ? mk.gamesA : spelarenA(m) === false ? mk.gamesB : null;
      return d && (n === 'Over' ? over(d, l) : under(d, l));
    }
    if (m.endsWith('to win their first Service Game')) {
      const h = spelarenA(m) ? mk.forstaServegameA : spelarenA(m) === false ? mk.forstaServegameB : null;
      return h == null ? null : n === 'Yes' ? h : 1 - h;
    }
    return null;
  }

  const marknader = [];
  for (const mm of km.marknader) {
    const marginal = mm.utfall.reduce((s, o) => s + 1 / o.odds, 0);
    for (const o of mm.utfall) {
      const p = modellP(mm.marknad, o);
      if (p == null || !(o.odds > 1)) continue;
      marknader.push({
        marknad: mm.marknad, utfall: o.namn, linje: o.linje, odds: o.odds,
        marknadP: +(1 / o.odds / marginal).toFixed(4), modellP: +p.toFixed(4), modellOdds: +(1 / p).toFixed(2),
        varde: +(p * o.odds - 1).toFixed(4),
      });
    }
  }
  ut.push({
    id: km.id, start: km.start, niva: km.niva, turnering: km.turnering, underlag: t.u, bo5: t.bo5,
    hemma: km.hemma, borta: km.borta, idA: A.id, idB: B.id,
    modell: { pA: +pA.toFixed(4), pB: +pB.toFixed(4), poang: +f.poang.toFixed(4), elo: +f.elo.toFixed(4), blandad: +f.blandad.toFixed(4) },
    varningar, marknader,
  });
}

const resultat = { byggd: new Date().toISOString(), oddsHamtade: hamtad, param, matcher: ut };
mkdirSync(fil('./data/prediktioner/'), { recursive: true });
writeFileSync(fil(`./data/prediktioner/${oddsfil}`), JSON.stringify(resultat, null, 1));
writeFileSync(fil('./data/prediktioner/latest.json'), JSON.stringify(resultat, null, 1));

const varden = ut.flatMap(m => m.marknader.filter(x => x.varde >= VARDE && !m.varningar.length)
  .map(x => ({ match: `${m.hemma} – ${m.borta}`, ...x })));
console.log(`${ut.length} matcher, ${ut.reduce((s, m) => s + m.marknader.length, 0)} utfall jämförda, ${varden.length} med ≥ ${VARDE * 100} % värde (utan varningar)`);
for (const v of varden.sort((a, b) => b.varde - a.varde).slice(0, 15))
  console.log(`  ${(v.varde * 100).toFixed(1).padStart(5)} %  ${v.match} | ${v.marknad} ${v.utfall}${v.linje != null ? ' ' + v.linje : ''} @ ${v.odds} (modell ${v.modellOdds})`);
