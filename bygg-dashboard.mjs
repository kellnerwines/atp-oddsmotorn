// Bygger dashboard/index.html: mallen dashboard/mall.html + data från prediktioner, profiler, uppföljning och backtest.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { normalisera } from './lib/namn.mjs';

const fil = p => new URL(p, import.meta.url);
const las = p => (existsSync(fil(p)) ? JSON.parse(readFileSync(fil(p))) : null);
const pred = las('./data/prediktioner/latest.json');
const { spelare } = las('./data/profiler.json');
const backtest = las('./data/backtest.json');
const bok = las('./data/spel.json') ?? { spel: {} };
// Backtest av reglerna för gröna spel (backtest-grona.mjs): regel 2 och 3 med spel, regel 1 bara sammanfattning
const gb = las('./data/grona-backtest.json');
const kort = s => ({ start: s.start, niva: s.niva, hemma: s.hemma, borta: s.borta, marknad: s.marknad, utfall: s.utfall, linje: s.linje, odds: s.odds, modellP: s.modellP, marknadP: s.marknadP, varde: s.varde, flaggad: s.flaggad, resultat: s.resultat, slutOdds: s.slutOdds });
const gronaBacktest = gb && { byggd: gb.byggd, byte: gb.byte, forsta: gb.forsta, sista: gb.sista, regler: Object.fromEntries(Object.entries(gb.regler).map(([r, R]) => [r, { namn: R.namn, sammanfattning: R.sammanfattning, ...(r !== '1' && { spel: R.spel.map(kort) }) }])) };
// Modell mot Kambi per marknad och period, och oddsrörelser (modell-mot-kambi.mjs)
const modellMotKambi = las('./data/modell-mot-kambi.json');
const analyser = las('./data/analyser.json')?.matcher ?? {};
// Brutna matcher/walkovers senaste 14 dagarna (hamta-skador.mjs, fullständiga namn ur ATP:s data). Matchar på
// hela namnet, annars på efternamn + förnamnets initial (Kambi och ATP stavar ibland förnamn olika).
const skador = las('./data/skador.json')?.rader ?? [];
const skadorFor = namn => {
  const n = normalisera(namn), nd = n.split(' ');
  return skador.filter(r => {
    const s = normalisera(r.namn), sd = s.split(' ');
    return (s === n || (sd.at(-1) === nd.at(-1) && sd[0][0] === nd[0][0])) && Date.now() - new Date(r.datum) <= 14 * 864e5;
  });
};
// Öppningsodds ur slutodds.mjs (data/oddshistorik): kompakt, nyckel marknad|utfall|linje → odds
const oppning = id => {
  const h = las(`./data/oddshistorik/${id}.json`);
  return h && { tid: h.oppnad, redanUte: !!h.redanUte, odds: Object.fromEntries(h.oppning.flatMap(mk => mk.utfall.map(u => [`${mk.marknad}|${u.namn}|${u.linje ?? ''}`, u.odds]))) };
};

const NYCKELTAL = ['matcher', 'vinstAndel', 'hall', 'break', 'servepoang', 'returpoang', 'essPerServegame', 'dfPerServegame', 'tiebreakVinst', 'gamesPerMatch'];
const plocka = (p, u) => {
  if (!p) return null;
  const ur = (yta, f) => { const x = p.profil[yta]?.[f]; return x ? Object.fromEntries(NYCKELTAL.map(k => [k, x[k]])) : null; };
  return {
    namn: p.namn, land: p.land, hand: p.hand, fodd: p.fodd, senast: p.senast,
    elo: p.elo.alla?.r ?? null, eloYta: p.elo[u]?.r ?? null,
    yta12m: ur(u, '12m'), ytaViktat: ur(u, 'viktat'), alla12m: ur('alla', '12m'),
  };
};

const nu = Date.now();
const matcher = pred.matcher
  .filter(m => new Date(m.start).getTime() > nu - 3 * 3600e3)
  .map(m => ({ ...m, profilA: plocka(spelare[m.idA], m.underlag), profilB: plocka(spelare[m.idB], m.underlag), analyser: analyser[m.id] ?? [], oppning: oppning(m.id), skadorA: skadorFor(m.hemma), skadorB: skadorFor(m.borta) }));

const data = {
  byggd: new Date().toISOString(), oddsHamtade: pred.oddsHamtade, param: pred.param, kalibrering: pred.kalibrering ?? null, efterkalibrering: pred.efterkalibrering ?? null,
  matcher,
  spel: Object.values(bok.spel).sort((a, b) => (a.start < b.start ? 1 : -1)),
  gronaBacktest,
  modellMotKambi,
  backtest: backtest && { test: backtest.test, marknader: { ...backtest.marknader }, korning: backtest.korning, kalibMatch: backtest.kalibMatch, perioder: backtest.perioder, paramLive: backtest.paramLive },
};
const mall = readFileSync(fil('./dashboard/mall.html'), 'utf8');
const json = JSON.stringify(data).replace(/</g, '\\u003c');
// Marknadslogiken (lib/marknad.mjs) kopieras in så att sidan kan räkna om värdet mot färska Kambi-odds
const marknad = readFileSync(fil('./lib/marknad.mjs'), 'utf8').replace(/^export /gm, '');
const sida = mall.replace('/*DATA*/null', json).replace('/*MARKNAD*/', () => marknad);
// artefakt.html: utan dokumentskal (Claude-artefakter lägger på eget). index.html: fristående sida.
writeFileSync(fil('./dashboard/artefakt.html'), sida);
writeFileSync(fil('./dashboard/index.html'), '<!doctype html><html lang="sv"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><style>:root{padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}[hidden]{display:none!important}</style>' + sida + '</html>');
console.log(`dashboard/index.html: ${matcher.length} matcher, ${data.spel.length} bokförda spel, ${(json.length / 1024).toFixed(0)} kB data`);
