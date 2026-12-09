// Slutodds: körs av launchd var 30:e minut. För öppna gröna spel vars match börjar inom 40 minuter hämtas
// Kambis odds för samma utfall och sparas som slutOdds i data/spel.json (skrivs över tills matchen startar,
// så det som ligger kvar är det sista oddset före start). Sjunker oddset efter att spelet blev grönt har
// marknaden rört sig åt modellens håll – den tidigaste signalen på att modellen ser något Kambi inte sett.
// Gör inga anrop alls när ingen match med grönt spel är nära start.
import { readFileSync, writeFileSync, existsSync, mkdirSync, rmdirSync, appendFileSync } from 'node:fs';
import { kambiMarknader } from './lib/marknad.mjs';
import { BAS, Q, hamta, paus } from './lib/kambi.mjs';

const FONSTER = 40 * 60e3;
const fil = p => new URL(p, import.meta.url);
if (!existsSync(fil('./data/spel.json'))) process.exit(0);
const nu = Date.now();
const narStart = bok => Object.values(bok.spel).filter(s => !s.resultat && new Date(s.start) - nu > 0 && new Date(s.start) - nu <= FONSTER);
if (!narStart(JSON.parse(readFileSync(fil('./data/spel.json')))).length) process.exit(0);

// Samma lås som kor.sh, så att spel.json inte skrivs av två samtidigt
try { mkdirSync(fil('./data/.las')); } catch { process.exit(0); }
try {
  const bok = JSON.parse(readFileSync(fil('./data/spel.json')));
  const perMatch = Map.groupBy(narStart(bok), s => s.matchId);
  let satta = 0;
  for (const [id, spel] of perMatch) {
    const d = await hamta(`${BAS}/betoffer/event/${id}.json?${Q}`).catch(() => null);
    const marknader = d?.betOffers ? kambiMarknader(d.betOffers) : [];
    for (const s of spel) {
      const o = marknader.find(m => m.marknad === s.marknad)?.utfall.find(u => u.namn === s.utfall && (u.linje ?? null) === (s.linje ?? null));
      if (o) { s.slutOdds = o.odds; s.slutOddsTid = new Date().toISOString(); satta++; }
    }
    await paus(1500);
  }
  writeFileSync(fil('./data/spel.json'), JSON.stringify(bok, null, 1));
  appendFileSync(fil('./data/logg.txt'), `${new Date().toLocaleString('sv-SE')} slutodds: ${satta} spel i ${perMatch.size} matcher\n`);
} finally {
  rmdirSync(fil('./data/.las'));
}
