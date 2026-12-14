// Körs av launchd var 30:e minut. Samlar Kambis öppnings- och slutodds för alla bevakade matcher, för att mäta
// om Kambis odds rör sig mot modellen från att matchen läggs ut till start (i så fall finns värdet i att spela tidigt).
// - Ett anrop till Kambis tennislista. Matcher vi inte sett förut: alla marknader hämtas och sparas som öppningsodds.
// - Matcher som börjar inom 40 minuter: hämtas igen och sparas som slutodds (skrivs över tills start).
//   → data/oddshistorik/<matchId>.json
// - Öppna gröna spel i de matcherna får samtidigt slutOdds i data/spel.json (oddsrörelsen i uppföljningen).
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmdirSync, appendFileSync, readdirSync } from 'node:fs';
import { kambiMarknader } from './lib/marknad.mjs';
import { BAS, Q, hamta, paus, kommandeMatcher } from './lib/kambi.mjs';

const FONSTER = 40 * 60e3;
const fil = p => new URL(p, import.meta.url);
const hist = id => fil(`./data/oddshistorik/${id}.json`);
const nu = Date.now();

// Samma lås som kor.sh, så att spel.json inte skrivs av två samtidigt (krockar det tas nästa halvtimme)
try { mkdirSync(fil('./data/.las')); } catch { process.exit(0); }
try {
  mkdirSync(fil('./data/oddshistorik/'), { recursive: true });
  // Första körningen: matcherna låg redan ute, så deras "öppningsodds" är inte de riktiga – märks och räknas inte
  const forsta = !readdirSync(fil('./data/oddshistorik/')).length;
  const matcher = await kommandeMatcher();
  const tid = new Date().toISOString();
  const hamtade = new Map();
  let nya = 0, slut = 0;
  for (const e of matcher) {
    const finns = existsSync(hist(e.id));
    const nara = new Date(e.start) - nu > 0 && new Date(e.start) - nu <= FONSTER;
    if (finns && !nara) continue;
    const d = await hamta(`${BAS}/betoffer/event/${e.id}.json?${Q}`).catch(() => null);
    await paus(1500);
    if (!d?.betOffers?.length) continue;
    const marknader = kambiMarknader(d.betOffers);
    hamtade.set(e.id, marknader);
    const h = finns ? JSON.parse(readFileSync(hist(e.id))) : {
      id: e.id, niva: e.path[1].englishName, turnering: e.path[2]?.englishName, hemma: e.homeName, borta: e.awayName,
      oppnad: tid, oppning: marknader, ...(forsta && { redanUte: true }),
    };
    h.start = e.start;
    if (finns) { h.slutTid = tid; h.slut = marknader; slut++; } else nya++;
    writeFileSync(hist(e.id), JSON.stringify(h));
  }

  // Gröna spel nära start: slutOdds ur samma hämtning
  let satta = 0;
  if (existsSync(fil('./data/spel.json'))) {
    const bok = JSON.parse(readFileSync(fil('./data/spel.json')));
    for (const s of Object.values(bok.spel)) {
      const marknader = !s.resultat && hamtade.get(s.matchId);
      if (!marknader || !(new Date(s.start) - nu > 0 && new Date(s.start) - nu <= FONSTER)) continue;
      const o = marknader.find(m => m.marknad === s.marknad)?.utfall.find(u => u.namn === s.utfall && (u.linje ?? null) === (s.linje ?? null));
      if (o) { s.slutOdds = o.odds; s.slutOddsTid = tid; satta++; }
    }
    if (satta) writeFileSync(fil('./data/spel.json'), JSON.stringify(bok, null, 1));
  }
  if (nya || slut || satta) appendFileSync(fil('./data/logg.txt'), `${new Date().toLocaleString('sv-SE')} oddshistorik: ${nya} nya matcher, ${slut} slutodds, ${satta} gröna spel\n`);
} finally {
  rmdirSync(fil('./data/.las'));
}
