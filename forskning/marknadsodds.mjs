// Experiment: dagens modell, räknad som den hade varit då (bara matcher före), mot historiska matchvinnarodds
// på ATP-touren från tennis-data.co.uk (Pinnacle, Bet365, Betfair; ungefär slutodds, ingen Challenger).
// Filerna laddas inte ner av skriptet och ska inte checkas in: villkoren säger privat bruk.
// Kör: TD=<mapp med ÅÅÅÅ.csv> node forskning/marknadsodds.mjs  (kräver forskning/ut/features.json)
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { lasCsv } from '../lib/csv.mjs';
import { lg, sig, KOMBO, KAND } from './kandidater.mjs';

const fil = p => new URL(p, import.meta.url);
const TD = process.env.TD;
const VARDE = 0.05;
const { kombination, test: testFran } = JSON.parse(readFileSync(fil('./ut/matchvinnare.json')));
const rader = JSON.parse(readFileSync(fil('./ut/features.json'))).filter(r => ['atp', '1000', 'gs', 'og'].includes(r.niva) && !r.kval);

// Namnnyckel: efternamn utan tecken + första initialen. Våra namn "Förnamn Efternamn" ger en nyckel per möjlig delning.
const ren = s => s.normalize('NFD').replace(/[^a-zA-Z]/g, '').toLowerCase();
const vaaraNycklar = namn => { const o = namn.trim().split(/\s+/); return o.slice(1).map((_, i) => ren(o.slice(i + 1).join('')) + ren(o[0])[0]); };
const tdNyckel = namn => { const m = namn.trim().match(/^(.*?)\s+((?:[A-Za-z]\.\s*-?)+)$/); return m ? ren(m[1]) + ren(m[2])[0] : null; };

// Spelarnamn per id ur matchdatan (raderna har bara id)
const namn = {};
for (const f of readdirSync(fil('../data/raw/')).filter(f => /^matches_20(1[2-9]|2)/.test(f)))
  for (const m of lasCsv(fil(`../data/raw/${f}`).pathname)) { namn[m.winner_code] = m.winner_name; namn[m.loser_code] = m.loser_name; }
const index = new Map();
for (const r of rader) for (const ka of vaaraNycklar(namn[r.a] ?? '')) for (const kb of vaaraNycklar(namn[r.b] ?? '')) {
  const k = [ka, kb].sort().join('|');
  if (!index.has(k)) index.set(k, []);
  index.get(k).push(r);
}

const tal = v => (v === '' || v == null || isNaN(+v) ? null : +v);
const par = (w, l) => (w > 1 && l > 1 ? [w, l] : null);
const ut = [];
let ejHittade = 0, utanOdds = 0;
for (const f of readdirSync(TD).filter(f => /^\d{4}\.csv$/.test(f)).sort()) {
  for (const m of lasCsv(`${TD}/${f}`)) {
    if (!/Completed/i.test(m.Comment)) continue;
    const dag = tal(m.Date) - 25569; // Excel-datum → dagar sedan 1970
    const kw = tdNyckel(m.Winner), kl = tdNyckel(m.Loser);
    if (!kw || !kl) { ejHittade++; continue; }
    const kand = (index.get([kw, kl].sort().join('|')) ?? []).filter(r => dag - r.d >= -1 && dag - r.d <= 20);
    if (kand.length !== 1) { ejHittade++; continue; }
    const r = kand[0];
    const odds = { pinnacle: par(tal(m.PSW), tal(m.PSL)), bet365: par(tal(m.B365W), tal(m.B365L)), betfair: par(tal(m.BFEW), tal(m.BFEL)), max: par(tal(m.MaxW), tal(m.MaxL)) };
    if (!odds.pinnacle && !odds.bet365) { utanOdds++; continue; }
    // radens A är vinnaren om y = 1; odds ges för vinnare/förlorare → vänd till radens A/B
    const ab = o => (o ? (r.y ? o : [o[1], o[0]]) : null);
    const nya = sig([lg(r.base), ...KOMBO.flatMap(k => KAND[k](r))].reduce((s, v, j) => s + v * kombination.vikter[j], 0));
    const rank = r.y ? [tal(m.WRank), tal(m.LRank)] : [tal(m.LRank), tal(m.WRank)];
    ut.push({ ds: r.ds, y: r.y, modell: r.base, nya, tunn: r.tunn, nStat: r.nStat, nYta: r.nYta, rank,
      odds: Object.fromEntries(Object.entries(odds).map(([k, o]) => [k, ab(o)])) });
  }
}
console.log(`${ut.length} matcher kopplade, ${ejHittade} utan säker koppling, ${utanOdds} utan odds`);

const ll = (p, y) => -Math.log(Math.max(1e-9, y ? p : 1 - p));
const fair = o => (1 / o[0]) / (1 / o[0] + 1 / o[1]); // marginalen borträknad proportionellt
const rankniva = ([a, b]) => (a == null || b == null ? 'okänd' : Math.max(a, b) <= 50 ? 'båda topp 50' : Math.max(a, b) > 300 ? 'någon över 300'
  : Math.max(a, b) <= 100 ? 'sämsta 51–100' : 'sämsta 101–300');
const datamangd = r => { const n = Math.min(...r.nStat); return n < 10 ? 'under 10' : n < 30 ? '10–29' : n < 80 ? '30–79' : n < 200 ? '80–199' : '200+'; };

function matt(u, bok, modellNyckel = 'modell') {
  const m = u.filter(r => r.odds[bok]);
  if (m.length < 30) return null;
  let lM = 0, lB = 0, spel = 0, vinst = 0, kv = 0;
  for (const r of m) {
    const p = r[modellNyckel], q = fair(r.odds[bok]);
    lM += ll(p, r.y); lB += ll(q, r.y);
    // Spela den sida där modellen ser minst 5 % värde mot bokens odds (högst en sida per match)
    for (const [sida, ps, o, vann] of [[0, p, r.odds[bok][0], r.y === 1], [1, 1 - p, r.odds[bok][1], r.y === 0]]) {
      if (ps * o - 1 >= VARDE) { spel++; const v = vann ? o - 1 : -1; vinst += v; kv += v * v; break; }
    }
  }
  const roi = spel ? vinst / spel : null;
  const se = spel > 1 ? Math.sqrt(kv / spel - roi * roi) / Math.sqrt(spel) : null;
  return { n: m.length, modell: +(lM / m.length).toFixed(4), bok: +(lB / m.length).toFixed(4), spel, roi: roi == null ? null : +(roi * 100).toFixed(1), roiSe: se == null ? null : +(se * 100).toFixed(1) };
}
const kalib = (u, bok) => {
  const fack = Array.from({ length: 10 }, () => ({ n: 0, m: 0, b: 0, y: 0 }));
  for (const r of u.filter(r => r.odds[bok])) {
    // slumpad sida finns redan i raderna; bin efter modellens chans
    const f = fack[Math.min(9, Math.floor(r.modell * 10))]; f.n++; f.m += r.modell; f.b += fair(r.odds[bok]); f.y += r.y;
  }
  return fack.filter(f => f.n >= 50).map(f => ({ n: f.n, modell: +(f.m / f.n).toFixed(3), bok: +(f.b / f.n).toFixed(3), utfall: +(f.y / f.n).toFixed(3) }));
};

const rapport = { kopplade: ut.length, perAr: {}, rank: {}, data: {}, kalibrering: {} };
for (const ar of [...new Set(ut.map(r => r.ds.slice(0, 4)))].sort()) rapport.perAr[ar] = { pinnacle: matt(ut.filter(r => r.ds.startsWith(ar)), 'pinnacle') };
const fran = '2016';
const period = ut.filter(r => r.ds >= fran);
rapport.alla = Object.fromEntries(['pinnacle', 'bet365', 'betfair', 'max'].map(b => [b, matt(period, b)]));
for (const niva of ['båda topp 50', 'sämsta 51–100', 'sämsta 101–300', 'någon över 300', 'okänd'])
  rapport.rank[niva] = Object.fromEntries(['pinnacle', 'bet365'].map(b => [b, matt(period.filter(r => rankniva(r.rank) === niva), b)]));
for (const dm of ['under 10', '10–29', '30–79', '80–199', '200+'])
  rapport.data[dm] = Object.fromEntries(['pinnacle', 'bet365'].map(b => [b, matt(period.filter(r => datamangd(r) === dm), b)]));
rapport.kalibrering.pinnacle = kalib(period, 'pinnacle');
// Med de nya features: bara orörd testperiod (kombinationen tränades före den)
const orord = ut.filter(r => r.ds >= testFran);
rapport.nyaFeatures = { fran: testFran, dagens: matt(orord, 'pinnacle'), nya: matt(orord, 'pinnacle', 'nya'), dagensB365: matt(orord, 'bet365'), nyaB365: matt(orord, 'bet365', 'nya') };

// Har modellen information som Pinnacle saknar? Vikt i logit-skala skattas 2016–2023 och prövas 2024–
const tranV = period.filter(r => r.odds.pinnacle && r.ds < '2024'), provV = period.filter(r => r.odds.pinnacle && r.ds >= '2024');
const blandP = (r, v) => sig(v * lg(r.modell) + (1 - v) * lg(fair(r.odds.pinnacle)));
const llV = (u, v) => u.reduce((s, r) => s + ll(blandP(r, v), r.y), 0) / u.length;
const vikter = Array.from({ length: 11 }, (_, i) => i / 10);
const bastV = vikter.reduce((a, b) => (llV(tranV, b) < llV(tranV, a) ? b : a));
rapport.blandning = { bastVikt: bastV, kurvaTrana: vikter.map(v => [v, +llV(tranV, v).toFixed(4)]), prov: { pinnacle: +llV(provV, 0).toFixed(4), blandad: +llV(provV, bastV).toFixed(4), n: provV.length } };
console.log('Modell vägd mot Pinnacle:', JSON.stringify(rapport.blandning));
console.log(`Från ${fran}:`); console.table(rapport.alla);
console.log('Per år, Pinnacle:'); console.table(Object.fromEntries(Object.entries(rapport.perAr).map(([k, v]) => [k, v.pinnacle])));
for (const b of ['pinnacle', 'bet365']) {
  console.log(`Rankingnivå, ${b}:`); console.table(Object.fromEntries(Object.entries(rapport.rank).map(([k, v]) => [k, v[b]])));
  console.log(`Matcher med statistik (den med minst), ${b}:`); console.table(Object.fromEntries(Object.entries(rapport.data).map(([k, v]) => [k, v[b]])));
}
console.log('Kalibrering mot Pinnacle:'); console.table(rapport.kalibrering.pinnacle);
console.log(`Nya features, orört från ${testFran}:`); console.table(rapport.nyaFeatures);
writeFileSync(fil('./ut/marknadsodds.json'), JSON.stringify(rapport, null, 1));
