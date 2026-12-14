// Experiment utan vår modell: Pinnacles odds (marginalen borträknad) som sann chans. Spela hos Bet365 eller på
// bästa odds (Oddsportals max) när de ger minst 2/3/5 % värde mot Pinnacle. ATP-touren, tennis-data.co.uk.
// OBS: oddsen är ungefär slutodds, men inte nödvändigtvis tagna vid samma tidpunkt hos alla bolag.
// Kör: TD=<mapp med ÅÅÅÅ.csv> node forskning/avvikelse.mjs
import { readdirSync, writeFileSync } from 'node:fs';
import { lasCsv } from '../lib/csv.mjs';

const TD = process.env.TD, GRANSER = [0.02, 0.03, 0.05];
const tal = v => (v === '' || v == null || isNaN(+v) ? null : +v);
const rader = [];
for (const f of readdirSync(TD).filter(f => /^\d{4}\.csv$/.test(f)).sort()) for (const m of lasCsv(`${TD}/${f}`)) {
  if (!/Completed|Retired/i.test(m.Comment)) continue;
  const ps = [tal(m.PSW), tal(m.PSL)];
  if (!(ps[0] > 1 && ps[1] > 1)) continue;
  const wr = tal(m.WRank), lr = tal(m.LRank), samst = wr == null || lr == null ? null : Math.max(wr, lr);
  rader.push({ ar: f.slice(0, 4), ps, b365: [tal(m.B365W), tal(m.B365L)], max: [tal(m.MaxW), tal(m.MaxL)],
    niva: samst == null ? 'okänd' : samst <= 50 ? 'topp 50' : samst <= 100 ? '51–100' : samst <= 300 ? '101–300' : 'över 300' });
}

// Utfall 0 = vinnaren, 1 = förloraren (oddsen anges för vinnare/förlorare)
function spela(u, bok, grans) {
  let n = 0, vinst = 0, kv = 0, oddsSum = 0;
  for (const r of u) {
    const o = r[bok];
    if (!(o[0] > 1 && o[1] > 1)) continue;
    const q0 = (1 / r.ps[0]) / (1 / r.ps[0] + 1 / r.ps[1]);
    for (const [i, q] of [[0, q0], [1, 1 - q0]]) {
      if (q * o[i] - 1 >= grans) { n++; const v = i === 0 ? o[i] - 1 : -1; vinst += v; kv += v * v; oddsSum += o[i]; }
    }
  }
  if (!n) return { spel: 0 };
  const roi = vinst / n, se = Math.sqrt(Math.max(0, kv / n - roi * roi) / n);
  return { spel: n, roi: +(roi * 100).toFixed(1), se: +(se * 100).toFixed(1), snittOdds: +(oddsSum / n).toFixed(2) };
}
const rapport = { matcher: rader.length, totalt: {}, perAr: {}, perNiva: {} };
const fmt = x => (x.spel ? `${String(x.spel).padStart(5)} spel ${String(x.roi).padStart(6)} % ±${x.se}` : '    0 spel');
for (const bok of ['b365', 'max']) for (const g of GRANSER) {
  const k = `${bok} ≥${g * 100} %`;
  rapport.totalt[k] = spela(rader, bok, g);
  rapport.perAr[k] = Object.fromEntries([...new Set(rader.map(r => r.ar))].map(a => [a, spela(rader.filter(r => r.ar === a), bok, g)]));
  rapport.perNiva[k] = Object.fromEntries(['topp 50', '51–100', '101–300', 'över 300'].map(n => [n, spela(rader.filter(r => r.niva === n), bok, g)]));
  console.log(`${k.padEnd(11)} totalt ${fmt(rapport.totalt[k])}`);
  console.log('   per nivå: ' + Object.entries(rapport.perNiva[k]).map(([n, x]) => `${n}: ${fmt(x)}`).join(' | '));
  console.log('   per år:   ' + Object.entries(rapport.perAr[k]).map(([a, x]) => `${a} ${x.spel ? x.roi + '%(' + x.spel + ')' : '-'}`).join('  '));
}
console.log(`${rader.length} matcher med Pinnacle-odds`);
writeFileSync(new URL('./ut/avvikelse.json', import.meta.url), JSON.stringify(rapport, null, 1));
