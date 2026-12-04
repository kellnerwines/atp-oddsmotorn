// Officiell ATP-singelranking: ATP:s PDF på protennislive.com (samma sajt som lottningarna), hämtad högst en gång i
// veckan (listan kommer på måndagar). Sparas som data/ranking/ÅÅÅÅ-MM-DD.json och data/ranking/latest.json, så att
// en historik byggs upp framåt. Samma spärr som lottningarna (data/dagliga.json → vantaTill): har sajten svarat 429
// väntar vi, och svarar den 429 här sätts spärren för båda. Spärren kringgås aldrig.
// --lokal <pdf>: läs en redan nedladdad PDF i stället, för test.
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const UA = 'AtpOddsBot/0.1 (privat analys)';
const URL_PDF = 'https://www.protennislive.com/posting/ramr/singles_entry_numerical.pdf';
const fil = p => new URL(p, import.meta.url).pathname;
const MANAD = { Jan: 1, Feb: 2, Mar: 3, Apr: 4, May: 5, Jun: 6, Jul: 7, Aug: 8, Sep: 9, Oct: 10, Nov: 11, Dec: 12 };

// pdftext-rader → [{ rank, namn, land, poang }]. Raderna grupperas per sida och höjd (rank och namn kan vara
// separata textbitar) och läses som "511 Zahraj, Patrick (GER) 1234 …"; delad placering skrivs "929T".
export function tolkaRanking(rader) {
  const datumRad = rader.find(r => /^[A-Z][a-z]{2} \d{1,2}, \d{4}/.test(r.t));
  const dm = datumRad?.t.match(/^([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/);
  const datum = dm ? `${dm[3]}-${String(MANAD[dm[1]]).padStart(2, '0')}-${dm[2].padStart(2, '0')}` : null;
  const grupper = new Map();
  for (const r of rader) {
    const k = `${r.s}|${Math.round(r.y)}`;
    if (!grupper.has(k)) grupper.set(k, []);
    grupper.get(k).push(r);
  }
  const spelare = [];
  for (const g of grupper.values()) {
    const t = g.sort((a, b) => a.x - b.x).map(r => r.t).join(' ');
    const m = t.match(/^(\d+)T?\s+([^,()]+?),\s*([^()]+?)\s+(?:\(([A-Z]{3})\)\s+)?(\d+)\b/);
    if (m) spelare.push({ rank: +m[1], namn: `${m[3].trim()} ${m[2].trim()}`, land: m[4] ?? null, poang: +m[5] });
  }
  return { datum, spelare: spelare.sort((a, b) => a.rank - b.rank) };
}

async function main() {
  const lokal = process.argv.includes('--lokal') ? process.argv[process.argv.indexOf('--lokal') + 1] : null;
  mkdirSync(fil('./data/ranking/'), { recursive: true });
  const senaste = existsSync(fil('./data/ranking/latest.json')) ? JSON.parse(readFileSync(fil('./data/ranking/latest.json'))) : null;
  if (!lokal && senaste?.hamtad && Date.now() - Date.parse(senaste.hamtad) < 6 * 864e5) return console.log(`ranking: redan hämtad ${senaste.hamtad.slice(0, 10)} (lista ${senaste.datum})`);
  const dfil = fil('./data/dagliga.json');
  const bok = existsSync(dfil) ? JSON.parse(readFileSync(dfil)) : null;
  if (!lokal && bok?.vantaTill && Date.now() < Date.parse(bok.vantaTill)) return console.log(`ranking: väntar till ${bok.vantaTill} (sajten bad oss sakta ner)`);
  let pdf = lokal;
  if (!pdf) {
    const svar = await fetch(URL_PDF, { headers: { 'User-Agent': UA } }).catch(() => null);
    if (svar?.status === 429 && bok) {
      bok.vantaTill = new Date(Date.now() + 6 * 3600e3).toISOString();
      writeFileSync(dfil, JSON.stringify(bok, null, 1));
      return console.log('ranking: sajten svarade 429, nytt försök om 6 h');
    }
    if (!svar?.ok || !(svar.headers.get('content-type') || '').includes('pdf')) return console.log(`ranking: kunde inte hämta (${svar?.status ?? 'nätverksfel'})`);
    pdf = fil('./data/ranking/senaste.pdf');
    writeFileSync(pdf, Buffer.from(await svar.arrayBuffer()));
  }
  const rader = JSON.parse(execFileSync(fil('./pdftext'), [pdf], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 64e6 }));
  const r = tolkaRanking(rader);
  if (!r.datum || r.spelare.length < 500) return console.log(`ranking: PDF:en kunde inte läsas (${r.spelare.length} spelare)`);
  const ut = { ...r, hamtad: new Date().toISOString() };
  writeFileSync(fil(`./data/ranking/${r.datum}.json`), JSON.stringify(ut));
  writeFileSync(fil('./data/ranking/latest.json'), JSON.stringify(ut));
  console.log(`ranking: lista ${r.datum}, ${r.spelare.length} spelare, etta ${r.spelare[0]?.namn}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
