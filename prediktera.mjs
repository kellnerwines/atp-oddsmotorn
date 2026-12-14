// Räknar modellens sannolikheter för alla marknader i senaste Kambi-hämtningen och jämför med marknaden.
// → data/prediktioner/ÅÅÅÅ-MM-DDTHH-MM.json och data/prediktioner/latest.json
import { readFileSync, readdirSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { lasAllaMatcher, lasTurneringar, underlag } from './lib/data.mjs';
import { Rating } from './lib/rating.mjs';
import { marknaderForm, justera } from './lib/modell.mjs';
import { jamfor, gront, GRON } from './lib/marknad.mjs';
import { skapaUppslag, normalisera } from './lib/namn.mjs';
import { skapaKort } from './lib/spelarkort.mjs';
import { Efter, justeraChans } from './lib/efter.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('./data/parametrar.json')));
const MIN_HISTORIK = 10;
const TUNT_UNDERLAG = 20; // under detta flaggas matchen som osäker men räknas ändå
// Modellens vikt mot Kambi (kalibrera.mjs); 1 om kalibreringen inte körts
const kalib = existsSync(fil('./data/kalibrering.json')) ? JSON.parse(readFileSync(fil('./data/kalibrering.json'))) : null;
const VIKT = kalib?.vikt ?? 1;
// Efterkalibrering av matchvinnaren (ålder, vila, matcher senaste 30 d, hemmaplan, inbördes möten); utan fil oförändrad
const efter = existsSync(fil('./data/efterkalibrering.json')) ? JSON.parse(readFileSync(fil('./data/efterkalibrering.json'))) : null;

// Ratings fram till senaste spelade match
const matcher = lasAllaMatcher();
const r = new Rating(param), e = new Efter();
for (const mt of matcher) { r.uppdatera(mt); e.uppdatera(mt); }
const idag = Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate()) / 864e5;

// Kambis spelarnamn → id (bara spelare med matcher, senast spelade vinner)
const profiler = {};
for (const mt of matcher) { profiler[mt.a] = { namn: mt.namnA, senast: mt.ds }; profiler[mt.b] = { namn: mt.namnB, senast: mt.ds }; }
const hitta = skapaUppslag(Object.fromEntries(Object.entries(profiler).map(([id, p]) => [id, { id, ...p }])));

// Kambis turneringsnamn → underlag och bäst av 5 (senaste turneringen med samma ort eller namn)
const turneringsregister = lasTurneringar();
const turneringar = Object.values(turneringsregister).sort((a, b) => (a.start_dtm < b.start_dtm ? 1 : -1));
// Turneringar med eget format (Next Gen Finals: korta set till 4 games, bäst av 5). Modellen räknar vanliga set,
// så där jämförs bara matchvinnare – set- och games-marknaderna blir annars helt fel.
const KORTA_SET = [{ monster: /next gen/i, u: 'hard' }];
function turnering(namn) {
  const kort = KORTA_SET.find(k => k.monster.test(namn));
  if (kort) return { u: kort.u, bo5: false, namn, hittad: true, kortaSet: true };
  const n = normalisera(namn.replace(/qualification|qualifying|\d+/gi, ''));
  const t = turneringar.find(t => [t.location, t.name, t.slug].some(x => x && normalisera(x).includes(n)));
  return t ? { u: underlag(t), bo5: t.series_id === 'gs' && !/qualif/i.test(namn), namn: t.name, tid: t.id, hittad: true }
    : { u: 'hard', bo5: false, namn, hittad: false };
}

const oddsfil = readdirSync(fil('./data/odds/')).sort().at(-1);
const { hamtad, matcher: kambi } = JSON.parse(readFileSync(fil(`./data/odds/${oddsfil}`)));

// Spelarkort (statistik att läsa, påverkar inte modellen) för alla spelare i dagens matcher
// Alla Kambi-matcher vi sett (en oddsfil per körning): ger matchernas riktiga dag för vilodagsstatistiken
const handelser = [...new Map(readdirSync(fil('./data/odds/')).filter(f => f.endsWith('.json'))
  .flatMap(f => JSON.parse(readFileSync(fil(`./data/odds/${f}`))).matcher)
  .map(h => [h.id, { start: h.start, a: hitta(h.hemma)?.id, b: hitta(h.borta)?.id }])).values()].filter(h => h.a && h.b);
const kort = skapaKort(matcher, turneringsregister, new Set(kambi.flatMap(km => [hitta(km.hemma)?.id, hitta(km.borta)?.id]).filter(Boolean)), handelser);

const ut = [];
for (const km of kambi) {
  const A = hitta(km.hemma), B = hitta(km.borta);
  const t = turnering(km.turnering ?? '');
  const varningar = [], osakert = [];
  if (!t.hittad) varningar.push(`okänt underlag för "${km.turnering}", räknar som hard`);
  if (!A || !B) { ut.push({ ...km, varningar: [...varningar, `saknar historik: ${!A ? km.hemma : km.borta}`], marknader: [] }); continue; }
  for (const [id, namn] of [[A.id, km.hemma], [B.id, km.borta]]) {
    const s = r.spelare.get(id);
    if ((s?.statMatcher ?? 0) < MIN_HISTORIK) varningar.push(`${namn}: bara ${s?.statMatcher ?? 0} matcher med statistik`);
    else if (s.statMatcher < TUNT_UNDERLAG) osakert.push(`${namn}: ${s.statMatcher} matcher med statistik`);
    if (s?.senast && idag - Date.UTC(+s.senast.slice(0, 4), +s.senast.slice(4, 6) - 1, +s.senast.slice(6, 8)) / 864e5 > 120) varningar.push(`${namn}: inte spelat sedan ${s.senast}`);
  }
  const f = r.forutsag(A.id, B.id, t.u, idag, t.bo5);
  // Dagsformens spridning: egen för Challenger (backtest.mjs), annars ATP-nivåns
  const sd = km.niva === 'Challenger' ? (param.sdChallenger ?? param.sd) : param.sd;
  // Turneringen räknas som pågående bara om registrets upplaga startar högst 10 dagar före idag (annars fjolårets)
  const tr = t.tid && turneringsregister[t.tid];
  const dTurn = tr?.start_dtm ? Date.UTC(+tr.start_dtm.slice(0, 4), +tr.start_dtm.slice(4, 6) - 1, +tr.start_dtm.slice(6, 8)) / 864e5 : null;
  const aktuell = dTurn != null && dTurn >= idag - 10 && dTurn <= idag + 3;
  const chans = justeraChans(f.blandad, e.varden(A.id, B.id, aktuell ? { d: dTurn, tid: t.tid, land: tr.country_code } : { d: idag, land: tr?.country_code }), efter?.vikter);
  const [pA, pB] = justera(f.pA, f.pB, chans, t.bo5, sd);
  const mk = marknaderForm(pA, pB, t.bo5, sd);
  const setDiff = {};
  for (const [k, p] of Object.entries(mk.setResultat)) { const [a, b] = k.split('-').map(Number); setDiff[a - b] = (setDiff[a - b] ?? 0) + p; }
  // Fördelningarna sparas så att dashboarden kan räkna om värdet mot färska odds (även flyttade linjer)
  const avr = d => Object.fromEntries(Object.entries(d).filter(([, p]) => p >= 1e-5).map(([k, p]) => [k, +p.toFixed(5)]));
  const fordelning = {
    matchA: mk.matchA, set1A: mk.set1.vinstA, set2A: mk.set2.vinstA, hallA: mk.forstaServegameA, hallB: mk.forstaServegameB,
    setResultat: avr(mk.setResultat), setDiff: avr(setDiff), antalSet: avr(mk.antalSet), totalGames: avr(mk.totalGames),
    gameDiff: avr(mk.gameDiff), gamesA: avr(mk.gamesA), gamesB: avr(mk.gamesB), set1Games: avr(mk.set1.games),
  };
  const marknader = jamfor(fordelning, km.hemma, km.borta, km.marknader, VIKT).filter(x => !t.kortaSet || x.marknad === 'Match Odds');
  // Varning (inga gröna spel bokförs): även matchvinnaren blir osäkrare med korta set
  if (t.kortaSet) varningar.push('korta set till 4 games: bara matchvinnare visas, inga spel bokförs');
  ut.push({
    id: km.id, start: km.start, niva: km.niva, turnering: km.turnering, underlag: t.u, bo5: t.bo5,
    hemma: km.hemma, borta: km.borta, idA: A.id, idB: B.id,
    modell: { pA: +pA.toFixed(4), pB: +pB.toFixed(4), poang: +f.poang.toFixed(4), elo: +f.elo.toFixed(4), blandad: +f.blandad.toFixed(4), efter: +chans.toFixed(4) },
    baraMatchvinnare: t.kortaSet || undefined, varningar, osakert, underlagMatcher: [r.spelare.get(A.id)?.statMatcher ?? 0, r.spelare.get(B.id)?.statMatcher ?? 0], marknader, fordelning,
    kort: kort({ idA: A.id, idB: B.id, tid: t.tid, u: t.u, atpNiva: km.niva !== 'Challenger' }),
  });
}

const resultat = { byggd: new Date().toISOString(), oddsHamtade: hamtad, param: { ...param, marknadsvikt: VIKT }, efterkalibrering: efter && { variabler: efter.variabler, test: efter.test, skattad: efter.skattad }, kalibrering: kalib && { ...kalib, kurva: undefined }, matcher: ut };
mkdirSync(fil('./data/prediktioner/'), { recursive: true });
writeFileSync(fil(`./data/prediktioner/${oddsfil}`), JSON.stringify(resultat, null, 1));
writeFileSync(fil('./data/prediktioner/latest.json'), JSON.stringify(resultat, null, 1));

const varden = ut.filter(m => !m.varningar.length && gront(m.marknader))
  .map(m => ({ match: `${m.hemma} – ${m.borta}`, ...gront(m.marknader) }));
console.log(`${ut.length} matcher, ${ut.reduce((s, m) => s + m.marknader.length, 0)} utfall jämförda, ${varden.length} gröna spel (≥ ${GRON.varde * 100} % värde, odds ≤ ${GRON.maxOdds}, bara set, ett per match)`);
for (const v of varden.sort((a, b) => b.varde - a.varde).slice(0, 15))
  console.log(`  ${(v.varde * 100).toFixed(1).padStart(5)} %  ${v.match} | ${v.marknad} ${v.utfall}${v.linje != null ? ' ' + v.linje : ''} @ ${v.odds} (modell ${v.modellOdds})`);
