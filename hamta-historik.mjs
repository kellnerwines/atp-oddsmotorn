// Laddar ner ManTennisData (ATP + Challenger, 1999–nu) till data/raw/.
// Avslutade år hämtas bara om filen saknas; innevarande och förra året samt spelare/turneringar hämtas alltid.
import { mkdir, writeFile, access } from 'node:fs/promises';

const UA = 'AtpOddsBot/0.1 (privat analys)';
const BAS = 'https://raw.githubusercontent.com/msolonskyi/ManTennisData/master/atp';
const MAPP = new URL('./data/raw/', import.meta.url);
const ar = new Date().getFullYear();
const paus = ms => new Promise(r => setTimeout(r, ms));
const finns = f => access(new URL(f, MAPP)).then(() => true, () => false);

await mkdir(MAPP, { recursive: true });
const filer = ['players.csv', 'tournaments.csv'];
for (let y = 1999; y <= ar; y++) filer.push(`matches_${y}.csv`);

for (const f of filer) {
  const y = Number(f.match(/\d{4}/)?.[0]);
  if (y && y < ar - 1 && await finns(f)) continue;
  const svar = await fetch(`${BAS}/${f}`, { headers: { 'User-Agent': UA } });
  if (svar.status === 404) { console.log(`${f}: finns inte`); continue; }
  if (!svar.ok) throw new Error(`${svar.status} ${f}`);
  const text = await svar.text();
  await writeFile(new URL(f, MAPP), text);
  console.log(`${f}: ${text.split('\n').length - 2} rader`);
  await paus(500);
}
