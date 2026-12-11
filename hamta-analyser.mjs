// Förhandsanalyser och nyheter per kommande match ur Bing Nyheters RSS (robots.txt tillåter /news/search för alla
// botar). Två anrop per match (båda namnen; efternamnen + "prediction"), 1,5 s paus. Sparar bara rubrik, källa, datum, Bings korta utdrag och länk –
// texterna själva hämtas aldrig (Tennis Tonic m.fl. tillåter länkar och utdrag men inte AI-läsning).
// Prediktionsmarknader (bara priser) sorteras bort. → data/analyser.json
import { readFileSync, writeFileSync } from 'node:fs';
import { UA, paus } from './lib/kambi.mjs';

const MAX = 4, DAGAR = 10;
const BORT = /robinhood|coinbase|kalshi|polymarket|crypto/i;
const TIPS = /prediction|preview|pick|tips|betting|odds/i;
const fil = p => new URL(p, import.meta.url);
const pred = JSON.parse(readFileSync(fil('./data/prediktioner/latest.json')));
const nu = Date.now();
const ent = t => t.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(n)).replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
const tagg = (s, t) => ent(s.match(new RegExp(`<${t}>([\\s\\S]*?)</${t}>`))?.[1] ?? '');

const ut = {};
let fel = 0;
for (const m of pred.matcher.filter(m => new Date(m.start) > nu)) {
  const efter = n => n.split(' ').at(-1);
  const fragor = [`"${m.hemma}" "${m.borta}"`, `"${efter(m.hemma)}" "${efter(m.borta)}" prediction`];
  try {
    let xml = '';
    for (const q of fragor) {
      const svar = await fetch(`https://www.bing.com/news/search?q=${encodeURIComponent(q)}&format=rss`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!svar.ok) throw new Error(svar.status);
      xml += await svar.text();
      await paus(1500);
    }
    // Analys av just den här matchen = båda efternamnen i rubriken
    const bada = t => [m.hemma, m.borta].every(n => t.toLowerCase().includes(efter(n).toLowerCase()));
    const sett = new Set();
    ut[m.id] = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(([, it]) => {
      const bing = tagg(it, 'link');
      let lank = bing;
      try { lank = new URL(bing).searchParams.get('url') || bing; } catch {}
      return { titel: tagg(it, 'title'), kalla: tagg(it, 'News:Source'), datum: new Date(tagg(it, 'pubDate')).toISOString(), utdrag: tagg(it, 'description').slice(0, 240), lank };
    }).filter(a => a.titel && /^https?:\/\//.test(a.lank) && !BORT.test(a.kalla + a.lank) && nu - new Date(a.datum) < DAGAR * 864e5 && !sett.has(a.lank) && sett.add(a.lank))
      .map(a => ({ ...a, tips: TIPS.test(a.titel + a.utdrag), match: bada(a.titel) }))
      // Först matchens egen analys ("A vs B"), sedan lottningsanalyser som nämner båda, sedan övriga nyheter
      .map(a => ({ ...a, poang: (a.tips && a.match && / vs\.? /i.test(a.titel) && !/draw/i.test(a.titel)) * 4 + a.match * 2 + a.tips }))
      .sort((a, b) => b.poang - a.poang || (a.datum < b.datum ? 1 : -1)).slice(0, MAX).map(({ poang, ...a }) => a);
  } catch { fel++; }
}
writeFileSync(fil('./data/analyser.json'), JSON.stringify({ hamtad: new Date().toISOString(), matcher: ut }, null, 1));
const n = Object.values(ut);
console.log(`analyser: ${n.filter(a => a.length).length} av ${n.length} matcher har träffar, ${n.flat().filter(a => a.tips).length} förhandsanalyser${fel ? `, ${fel} misslyckade` : ''}`);
