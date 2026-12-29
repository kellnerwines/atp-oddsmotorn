// Herrar som brutit en match eller lämnat walkover senaste 21 dagarna, ur data vi redan har: ATP:s dagliga
// lottnings-PDF:er (data/dagliga.json, brutna matcher dagen efter) och veckodatan (data/raw/matches_ÅÅÅÅ.csv,
// även walkovers). Inga externa anrop – Tennis Explorers skadelista, som användes förut, finns inte längre.
// Veckodatan saknar matchdatum, så där används turneringens startdag. Visas som varning i "Kolla match".
// → data/skador.json
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { lasCsv } from './lib/csv.mjs';
import { lasTurneringar } from './lib/data.mjs';
import { normalisera } from './lib/namn.mjs';

const fil = p => new URL(p, import.meta.url).pathname;
const grans = Date.now() - 21 * 864e5;
const turneringar = lasTurneringar();
const datum = s => s && `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
// "62 10 RET" → "6-2 1-0"; "76(3) 62" → "7-6 6-2"
const stallning = s => s.split(' ').map(t => t.replace(/\(.*\)/, '')).filter(t => /^\d{2}$/.test(t)).map(t => `${t[0]}-${t[1]}`).join(' ');

const rader = [];
const sett = new Set();
const lagg = (r, tid) => {
  const nyckel = `${tid}|${normalisera(r.namn)}`;
  if (!r.datum || sett.has(nyckel) || new Date(r.datum) < grans) return;
  sett.add(nyckel);
  rader.push(r);
};

// Dagliga först: deras datum ligger närmast matchen
if (existsSync(fil('./data/dagliga.json'))) {
  for (const x of Object.values(JSON.parse(readFileSync(fil('./data/dagliga.json'), 'utf8')).matcher).flat()) {
    if (!x.ret) continue;
    lagg({ datum: x.sedd.slice(0, 10), namn: x.forlorare, turnering: turneringar[x.tid]?.name ?? '', orsak: 'bröt', stallning: x.set.map(([a, b]) => `${a}-${b}`).join(' ') }, x.tid);
  }
}
const ar = new Date().getFullYear();
for (const a of [ar - 1, ar]) {
  const f = fil(`./data/raw/matches_${a}.csv`);
  if (!existsSync(f)) continue;
  for (const m of lasCsv(f)) {
    const wo = m.match_ret === '(W/O)' || m.match_score.includes('W/O');
    if (!wo && !(m.match_ret === '(RET)' || /RET|DEF/i.test(m.match_score))) continue;
    const t = turneringar[m.tournament_id];
    lagg({ datum: datum(t?.start_dtm), namn: m.loser_name, turnering: t?.name ?? '', orsak: wo ? 'walkover' : 'bröt', stallning: wo ? '' : stallning(m.match_score) }, m.tournament_id);
  }
}
rader.sort((a, b) => b.datum.localeCompare(a.datum));
writeFileSync(fil('./data/skador.json'), JSON.stringify({ hamtad: new Date().toISOString(), rader }, null, 1));
console.log(`skador: ${rader.length} brutna matcher/walkovers (herrar, 21 dagar)`);
