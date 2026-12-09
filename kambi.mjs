// Hämtar grand slam-, ATP- och Challenger-matcher (herrsingel) med alla marknader från Kambis öppna oddsflöde
// och sparar en ögonblicksbild i data/odds/ÅÅÅÅ-MM-DDTHH-MM.json. En förfrågan i taget, kort paus emellan.
import { mkdir, writeFile } from 'node:fs/promises';
import { kambiMarknader } from './lib/marknad.mjs';
import { BAS, Q, hamta, paus } from './lib/kambi.mjs';

// Grand slam-turneringarna ligger i en egen grupp hos Kambi (herrarnas utan "Women" i namnet)
const NIVAER = ['Grand Slam', 'ATP', 'Challenger'];

const lista = await hamta(`${BAS}/listView/tennis.json?${Q}&useCombined=true`);
const matcher = lista.events.filter(({ event: e }) =>
  e.awayName && !e.name.includes('/') && NIVAER.includes(e.path[1]?.englishName) && !/women/i.test(e.path[2]?.englishName ?? '') && e.state === 'NOT_STARTED');

const ut = [];
for (const { event: e } of matcher) {
  // En match som inte går att hämta hoppas över i stället för att stoppa hela körningen
  const d = await hamta(`${BAS}/betoffer/event/${e.id}.json?${Q}&includeParticipants=true`).catch(err => (console.error(`hoppar över ${e.name}: ${err.message}`), null));
  if (!d) continue;
  ut.push({
    id: e.id, start: e.start, niva: e.path[1].englishName, turnering: e.path[2]?.englishName,
    hemma: e.homeName, borta: e.awayName,
    marknader: kambiMarknader(d.betOffers),
  });
  await paus(1500);
}

const stampel = new Date().toISOString().slice(0, 16).replace(':', '-');
await mkdir(new URL('./data/odds/', import.meta.url), { recursive: true });
await writeFile(new URL(`./data/odds/${stampel}.json`, import.meta.url), JSON.stringify({ hamtad: new Date().toISOString(), matcher: ut }, null, 1));
console.log(`${ut.length} matcher, ${ut.reduce((s, m) => s + m.marknader.length, 0)} marknader → data/odds/${stampel}.json`);
