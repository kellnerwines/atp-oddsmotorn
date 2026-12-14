// Herrar som brutit en match eller lämnat walkover (Tennis Explorers lista, robots.txt tillåter den): ett anrop per
// körning, bara ATP/Challenger (länkar till "atp-men"), senaste 21 dagarna. Visas som varning i "Kolla match".
// → data/skador.json
import { writeFileSync } from 'node:fs';
import { UA } from './lib/kambi.mjs';

const svar = await fetch('https://www.tennisexplorer.com/list-players/injured/', { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
if (!svar.ok) { console.log(`skador: Tennis Explorer svarade ${svar.status}`); process.exit(0); }
const html = await svar.text();
const text = s => s.replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
const grans = Date.now() - 21 * 864e5;
const rader = [...html.matchAll(/<tr class="(?:one|two)">([\s\S]*?)<\/tr>/g)].map(([, tr]) => {
  // Tiebreak-siffror står som <sup> inne i title-attributet och skulle annars bryta tolkningen
  const td = [...tr.replace(/<sup>(\d+)<\/sup>/g, '($1)').matchAll(/<td([^>]*)>([\s\S]*?)<\/td>/g)];
  if (td.length < 4 || !/atp-men/.test(td[2][2])) return null;
  const [d, m, a] = text(td[0][2]).split('.');
  return { datum: `${a}-${m}-${d}`, namn: text(td[1][2]), turnering: text(td[2][2]), orsak: text(td[3][2]), stallning: text(td[3][1].match(/title="([^"]*)"/)?.[1] ?? '') };
}).filter(r => r && new Date(r.datum) >= grans);
writeFileSync(new URL('./data/skador.json', import.meta.url), JSON.stringify({ hamtad: new Date().toISOString(), rader }, null, 1));
console.log(`skador: ${rader.length} brutna matcher/walkovers (herrar, 21 dagar)`);
