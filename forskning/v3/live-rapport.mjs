// v3 experiment 2: nedbrytning av live-hastigheten (T2B) ur walk-forward-filerna.
// Per antal tidigare matcher i upplagan, omgång, nivå och underlag; plus kontroll av om indexet mäter
// serveförhållanden: korrelation mellan skattat γ och matchens faktiska servestatistik (mot ratingen) i efterhand.
// node forskning/v3/live-rapport.mjs → reports/v3/02_LIVE_TOURNAMENT_SPEED.json + CSV
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { bootstrap } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const AR = [2022, 2023, 2024, 2025, 2026].filter(y => existsSync(fil(`../../data/experiments/v2-ar-${y}.json`)));
const rader = AR.flatMap(y => JSON.parse(readFileSync(fil(`../../data/experiments/v2-ar-${y}.json`))).rader.map(r => ({ ...r, ar: y }))).filter(r => !r.bo5 || true);
const vecka = r => Math.floor((r.d + 3) / 7);
const korg = n => (n === 0 ? '0' : n <= 3 ? '1–3' : n <= 7 ? '4–7' : n <= 15 ? '8–15' : n <= 31 ? '16–31' : '32+');
const omg = r => (r <= 2 ? 'kval' : r <= 5 ? 'första omgången (R128/R64)' : r === 6 ? 'R32' : r === 7 ? 'åttondel' : r === 8 ? 'kvart' : r === 9 ? 'semi' : 'final');
const jmf = (u, a, b, k) => { const d = u.map(r => r[a][k] - r[b][k]); return d.length > 20 ? bootstrap(d, u.map(vecka), 2000, 5) : null; };
const rad = (namn, u) => {
  if (!u.length) return null;
  const f = (a, b, k) => { const x = jmf(u, a, b, k); return x ? +x.medel.toFixed(5) : null; };
  const ki = (a, b, k) => { const x = jmf(u, a, b, k); return x ? x.ki95.map(y => +y.toFixed(4)) : null; };
  return { grupp: namn, matcher: u.length, rpsM0: +(u.reduce((s, r) => s + r.M0.rps, 0) / u.length).toFixed(4),
    T2B_M2A_rps: f('T2B_live', 'M2A', 'rps'), T2B_M2A_rps_ki95: ki('T2B_live', 'M2A', 'rps'), T2B_M2A_tb: f('T2B_live', 'M2A', 'tb'), T2B_M2A_avg: f('T2B_live', 'M2A', 'avg'),
    T2B_M0_rps: f('T2B_live', 'M0', 'rps'), T3_M2A_rps: f('M2B_hypotetisk', 'M2A', 'rps') };
};
const bo3 = rader.filter(r => !r.bo5);
const ut = {
  skapad: new Date().toISOString(), testar: AR,
  perTidigareMatcher: ['0', '1–3', '4–7', '8–15', '16–31', '32+'].map(k => rad(k, bo3.filter(r => korg(r.liveN) === k))),
  perOmgang: ['kval', 'första omgången (R128/R64)', 'R32', 'åttondel', 'kvart', 'semi', 'final'].map(k => rad(k, bo3.filter(r => omg(r.runda) === k))),
  perNiva: [rad('ATP', bo3.filter(r => r.atp)), rad('Challenger', bo3.filter(r => !r.atp)), rad('bäst av 5 (Grand Slam)', rader.filter(r => r.bo5))],
  perUnderlag: ['hard', 'inomhus', 'grus', 'gras'].map(k => rad(k, bo3.filter(r => r.u === k))),
  perAr: AR.map(y => rad(String(y), bo3.filter(r => r.ar === y))),
};
// Mäter indexet serveförhållanden? γ (T2B) och historisk hastighet (M2A) mot matchens faktiska serveresidual
const u = rader.filter(r => r.serveRes != null);
const korr = (x, y) => { const n = x.length, mx = x.reduce((a, b) => a + b, 0) / n, my = y.reduce((a, b) => a + b, 0) / n; let sxy = 0, sxx = 0, syy = 0; for (let i = 0; i < n; i++) { sxy += (x[i] - mx) * (y[i] - my); sxx += (x[i] - mx) ** 2; syy += (y[i] - my) ** 2; } return { n, korrelation: +(sxy / Math.sqrt(sxx * syy)).toFixed(4), lutning: +(sxy / sxx).toFixed(3) }; };
ut.matervServe = {
  not: 'serveRes = (vunna servepoäng − ratingens förväntan) / servepoäng i matchen, båda spelarna; finns först i efterhand',
  T2B_alla: korr(u.map(r => r.liveGamma), u.map(r => r.serveRes)), M2A_alla: korr(u.map(r => r.hastighet), u.map(r => r.serveRes)),
  T2B_minst8: korr(u.filter(r => r.liveN >= 8).map(r => r.liveGamma), u.filter(r => r.liveN >= 8).map(r => r.serveRes)),
  M2A_minst8: korr(u.filter(r => r.liveN >= 8).map(r => r.hastighet), u.filter(r => r.liveN >= 8).map(r => r.serveRes)),
};
writeFileSync(fil('../../reports/v3/02_LIVE_TOURNAMENT_SPEED.json'), JSON.stringify(ut, null, 1));
const csv = (namn, lista) => { const k = Object.keys(lista.find(Boolean)); writeFileSync(fil(`../../reports/v3/${namn}`), [k.join(','), ...lista.filter(Boolean).map(x => k.map(c => (Array.isArray(x[c]) ? `"${x[c].join(' ; ')}"` : x[c] ?? '')).join(','))].join('\n') + '\n'); };
csv('02_SPEED_BY_PRIOR_MATCHES.csv', ut.perTidigareMatcher); csv('02_SPEED_BY_ROUND.csv', ut.perOmgang); csv('02_SPEED_BY_LEVEL_SURFACE_YEAR.csv', [...ut.perNiva, ...ut.perUnderlag, ...ut.perAr]);
for (const [k, v] of Object.entries(ut).filter(([k, v]) => k !== 'testar' && Array.isArray(v))) { console.log('\n==', k); for (const x of v) if (x) console.log(x.grupp.padEnd(28), x.matcher, 'T2B−M2A rps', x.T2B_M2A_rps, JSON.stringify(x.T2B_M2A_rps_ki95), 'tb', x.T2B_M2A_tb, '| T2B−M0', x.T2B_M0_rps, '| T3−M2A', x.T3_M2A_rps); }
console.log(JSON.stringify(ut.matervServe, null, 1));
