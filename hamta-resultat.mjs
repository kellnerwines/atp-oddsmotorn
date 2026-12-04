// Dagliga resultat: läser ATP:s officiella lottnings-PDF:er (protennislive.com, huvudlottning och kval) för
// pågående turneringar och sparar avgjorda matcher i data/dagliga.json. ManTennisData kommer bara en gång i
// veckan; det här gör att Elo och uppföljningen uppdateras dagen efter. Serve-/returstatistik finns inte i
// PDF:erna – den kommer med veckodatan, som då ersätter dessa matcher.
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { lasTurneringar } from './lib/data.mjs';
import { normalisera } from './lib/namn.mjs';

const UA = 'AtpOddsBot/0.1 (privat analys)';
const fil = p => new URL(p, import.meta.url).pathname;
const PDFTEXT = fil('./pdftext');
const paus = ms => new Promise(r => setTimeout(r, ms));
const dagnr = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 864e5;
const idag = Math.floor(Date.now() / 864e5);

const SCORE = /^(\d{2,3}|RET|DEF|W\/O|\(\d+\))$/i;
const arScore = t => SCORE.test(t);

// "763" → [7, 6]; "06" → [0, 6]
const setPar = t => (/^\d{2,3}$/.test(t) ? [+t[0], +t[1]] : null);

export function tolkaLottning(rader) {
  // Lottningsrader: "1 1 HENNING, Philip RSA" / "7 LL LOPEZ MORILLO, Imanol ESP" / "2 Bye"
  const drawX = Math.min(...rader.filter(r => /^\d+\s/.test(r.t)).map(r => r.x));
  const lott = [];
  for (const r of rader) {
    if (Math.abs(r.x - drawX) > 3) continue;
    const m = r.t.match(/^(\d+)\s+(?:(?:\d+|WC|Q|LL|PR|Alt|SE|ITF|JR)\s+)?(?:(Bye)|([^,]+),\s*(.+?))(?:\s+[A-Z]{3})?$/);
    if (!m) continue;
    lott[+m[1]] = m[2] ? { bye: true, y: r.y } : { efternamn: m[3].trim(), fornamn: m[4].replace(/…$/, '').trim(), y: r.y };
  }
  const N = lott.length - 1;
  if (N < 4) return [];
  const ymin = Math.min(...lott.slice(1).map(p => p.y)) - 20;

  // Resultatposter: "P. Henning 1" (namn, ev. seedning) med resultatraden under. Sammanslagna rader
  // ("64 63 G. Ghetu") delas: inledande siffror hör till posten ovanför, namnet är en ny post längre åt höger.
  const poster = [], scoreRader = [];
  for (const r of rader) {
    if (r.x <= drawX + 3 || r.y < ymin) continue;
    const tok = r.t.split(/\s+/);
    let i = 0;
    while (i < tok.length && arScore(tok[i])) i++;
    if (i > 0) scoreRader.push({ x: r.x, y: r.y, tok: tok.slice(0, i) });
    const rest = tok.slice(i).join(' ');
    const n = rest.match(/^([A-Z])\.\s+(?:\d+\s+)?(.+?)(?:\s+\d+)?$/);
    if (n) poster.push({ initial: n[1], efternamn: n[2], x: r.x, y: r.y, sammanslagen: i > 0 });
  }
  const scoreFor = p => {
    const kand = scoreRader.filter(s => p.y - s.y > 4 && p.y - s.y < 18 && (p.sammanslagen ? s.x > p.x + 20 : Math.abs(s.x - p.x) < 3));
    kand.sort((a, b) => a.x - b.x || b.y - a.y);
    return kand[0] ?? null;
  };
  // Resultatradens kolumn är postens riktiga kolumn (en sammanslagen rad börjar i en tidigare kolumn)
  for (const p of poster) { p.score = scoreFor(p); if (p.score) p.x = p.score.x; }

  // Koppla post → lottningsposition (samma efternamn och initial, inom positionens block)
  const sammaSpelare = (p, l) => {
    if (!l || l.bye) return false;
    const a = normalisera(p.efternamn), b = normalisera(l.efternamn);
    return (b === a || b.startsWith(a) || a.startsWith(b)) && normalisera(l.fornamn)[0] === p.initial.toLowerCase();
  };
  const vinster = Array.from({ length: N + 1 }, () => []);
  for (const p of poster) {
    // Flera med samma efternamn och initial (t.ex. två Tsitsipas): ta den närmast i höjdled
    let pos = -1;
    lott.forEach((l, i) => { if (i > 0 && sammaSpelare(p, l) && (pos < 0 || Math.abs(l.y - p.y) < Math.abs(lott[pos].y - p.y))) pos = i; });
    if (pos > 0) vinster[pos].push(p);
  }
  vinster.forEach(v => v.sort((a, b) => a.x - b.x));

  // Vinst nr k för spelaren på position pos = match i omgång k mot den i syskonblocket som vunnit k−1 gånger
  const matcher = [];
  for (let pos = 1; pos <= N; pos++) {
    vinster[pos].forEach((post, idx) => {
      const k = idx + 1, storlek = 2 ** (k - 1);
      const blockStart = Math.floor((pos - 1) / (2 * storlek)) * 2 * storlek + 1;
      const syskon = (pos - blockStart) < storlek ? blockStart + storlek : blockStart;
      const mot = [];
      for (let q = syskon; q < syskon + storlek; q++) if (lott[q] && !lott[q].bye && vinster[q].length >= k - 1) mot.push(q);
      if (mot.length !== 1) return; // bye eller oklart – hoppa över
      const tok = post.score?.tok;
      if (!tok || tok.some(t => /W\/O/i.test(t))) return;
      const set = tok.map(setPar).filter(Boolean);
      if (!set.length) return;
      const namn = l => `${l.fornamn} ${l.efternamn.toLowerCase().replace(/(^|[\s-])\p{L}/gu, s => s.toUpperCase())}`;
      matcher.push({ runda: k, vinnare: namn(lott[pos]), forlorare: namn(lott[mot[0]]), set, ret: tok.some(t => /RET|DEF/i.test(t)) });
    });
  }
  return matcher;
}

// Hämtar en gång per dygn (första körningen efter kl 07 får gårdagens resultat) med åtta sekunders paus mellan filerna
// (sajten svarade 429 efter tio filer med tre sekunders paus). Kvallottningen hämtas bara de första dagarna, eller om den
// saknas lokalt – kvalet är klart när huvudlottningen börjat. Svarar sajten 429 (för många anrop)
// avbryts hämtningen och nästa försök görs tidigast om sex timmar. Spärren kringgås aldrig.
// --lokal <mapp>: läs redan nedladdade PDF:er (<turnerings-id>-<mds|qs>.pdf) i stället, för test.
async function main() {
  const lokal = process.argv.includes('--lokal') ? process.argv[process.argv.indexOf('--lokal') + 1] : null;
  const bok = existsSync(fil('./data/dagliga.json')) ? JSON.parse(readFileSync(fil('./data/dagliga.json'))) : { matcher: {} };
  const nu = Date.now();
  if (!lokal && bok.vantaTill && nu < Date.parse(bok.vantaTill)) return console.log(`dagliga resultat: väntar till ${bok.vantaTill} (sajten bad oss sakta ner)`);
  const dag = d => new Date(d).toLocaleDateString('sv-SE', { timeZone: 'Europe/Stockholm' });
  if (!lokal && bok.senastHamtat && dag(bok.senastHamtat) === dag(nu)) return console.log('dagliga resultat: redan hämtade i dag');
  const turneringar = Object.values(lasTurneringar()).filter(t => t.sgl_pdf_url && t.start_dtm
    && idag - dagnr(t.start_dtm) <= 9 && dagnr(t.start_dtm) <= idag && dagnr(t.finish_dtm || t.start_dtm) >= idag - 2);
  mkdirSync(fil('./data/lottning/'), { recursive: true });
  let nya = 0, filer = 0, stopp = false;
  const lista = lokal
    ? readdirSync(lokal).filter(f => /^\d{4}-\d+-(mds|qs)\.pdf$/.test(f)).map(f => ({ id: f.split('-').slice(0, 2).join('-'), typ: f.split('-')[2].slice(0, -4), pdf: `${lokal}/${f}` }))
    : turneringar.flatMap(t => ['mds', 'qs'].filter(typ => typ === 'mds' || idag - dagnr(t.start_dtm) <= 2 || !existsSync(fil(`./data/lottning/${t.id}-qs.pdf`)))
      .map(typ => ({ id: t.id, typ, url: t.sgl_pdf_url.replace(/mds\.pdf$/, `${typ}.pdf`).replace(/^http:/, 'https:') })));
  for (const f of lista) {
    let pdf = f.pdf;
    if (!pdf) {
      if (stopp) break;
      const svar = await fetch(f.url, { headers: { 'User-Agent': UA } }).catch(() => null);
      await paus(8000);
      if (svar?.status === 429) { bok.vantaTill = new Date(nu + 6 * 3600e3).toISOString(); stopp = true; continue; }
      if (!svar?.ok || !(svar.headers.get('content-type') || '').includes('pdf')) continue;
      pdf = fil(`./data/lottning/${f.id}-${f.typ}.pdf`);
      writeFileSync(pdf, Buffer.from(await svar.arrayBuffer()));
    }
    filer++;
    let rader;
    try { rader = JSON.parse(execFileSync(PDFTEXT, [pdf], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { continue; }
    for (const m of tolkaLottning(rader.filter(r => r.s === 0))) {
      const nyckel = `${f.id}|${f.typ}|${m.runda}|${normalisera(m.vinnare)}|${normalisera(m.forlorare)}`;
      if (bok.matcher[nyckel]) continue;
      bok.matcher[nyckel] = { tid: f.id, typ: f.typ, ...m, sedd: new Date().toISOString() };
      nya++;
    }
  }
  if (!lokal && !stopp) { bok.senastHamtat = new Date().toISOString(); delete bok.vantaTill; }
  bok.uppdaterad = new Date().toISOString();
  writeFileSync(fil('./data/dagliga.json'), JSON.stringify(bok, null, 1));
  console.log(`dagliga resultat: ${filer} lottningar lästa, ${nya} nya resultat (totalt ${Object.keys(bok.matcher).length})${stopp ? ', avbrutet: sajten svarade 429, nytt försök om 6 h' : ''}`);
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
