// Experiment: prövar varje kandidat-feature ovanpå dagens modell (logistisk regression med modellens logit
// som en av variablerna). Tränas på 2016 – nov 2024, redovisas på dec 2024 – nu (orört).
// Jämförelsen görs mot dagens modell omkalibrerad på samma sätt, så att bara själva featuren mäts.
// Kör: node forskning/matchvinnare.mjs  (kräver forskning/ut/features.json)
import { readFileSync, writeFileSync } from 'node:fs';

const rader = JSON.parse(readFileSync(new URL('./ut/features.json', import.meta.url))).filter(r => !r.tunn);
const TEST = process.env.TEST ?? '20241201', SLUT = process.env.SLUT ?? '9';
import { lg, sig, atp, KAND, KOMBO } from './kandidater.mjs';

// Logistisk regression utan konstant (IRLS med litet L2)
function anpassa(X, y) {
  const k = X[0].length; let w = new Array(k).fill(0); w[0] = 1;
  for (let it = 0; it < 30; it++) {
    const g = new Array(k).fill(0), Hm = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < X.length; i++) {
      const x = X[i], p = sig(x.reduce((s, v, j) => s + v * w[j], 0)), v = p * (1 - p);
      for (let j = 0; j < k; j++) { g[j] += (p - y[i]) * x[j]; for (let l = 0; l <= j; l++) Hm[j][l] += v * x[j] * x[l]; }
    }
    for (let j = 0; j < k; j++) { g[j] += 1e-3 * w[j]; Hm[j][j] += 1e-3; for (let l = 0; l < j; l++) Hm[l][j] = Hm[j][l]; }
    const steg = los(Hm, g);
    w = w.map((v, j) => v - steg[j]);
    if (Math.max(...steg.map(Math.abs)) < 1e-7) break;
  }
  return w;
}
function los(A, b) { // Gauss
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let l = i; l <= n; l++) M[j][l] -= f * M[i][l]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
const ll = (p, y) => -Math.log(Math.max(1e-9, y ? p : 1 - p));

const trana = rader.filter(r => r.ds >= '2016' && r.ds < TEST), test = rader.filter(r => r.ds >= TEST && r.ds < SLUT);
console.log(`träning ${trana.length}, test ${test.length} matcher (${test.filter(atp).length} ATP-nivå)`);
const bas = r => [lg(r.base)];
const prob = (f, w) => r => sig([...bas(r), ...f(r)].reduce((s, v, j) => s + v * w[j], 0));
const wBas = anpassa(trana.map(bas), trana.map(r => r.y));
const pBas = r => sig(lg(r.base) * wBas[0]);

const urval = { alla: test, atp: test.filter(atp), challenger: test.filter(r => !atp(r)), kval: test.filter(r => r.kval) };
const rapport = { test: TEST, n: test.length, basVikt: +wBas[0].toFixed(3), bas: {}, kandidater: [] };
for (const [k, u] of Object.entries(urval)) rapport.bas[k] = { n: u.length, logloss: +(u.reduce((s, r) => s + ll(r.base, r.y), 0) / u.length).toFixed(4),
  omkalibrerad: +(u.reduce((s, r) => s + ll(pBas(r), r.y), 0) / u.length).toFixed(4) };
console.log('dagens modell', JSON.stringify(rapport.bas));

for (const [namn, f] of Object.entries(KAND)) {
  const w = anpassa(trana.map(r => [...bas(r), ...f(r)]), trana.map(r => r.y));
  const p = prob(f, w), rad = { namn, vikter: w.map(v => +v.toFixed(3)) };
  for (const [k, u] of Object.entries(urval)) {
    const diff = u.map(r => ll(p(r), r.y) - ll(pBas(r), r.y));
    const m = diff.reduce((s, v) => s + v, 0) / diff.length, sd = Math.sqrt(diff.reduce((s, v) => s + (v - m) ** 2, 0) / diff.length);
    rad[k] = { delta: +m.toFixed(5), se: +(sd / Math.sqrt(diff.length)).toFixed(5) };
  }
  rapport.kandidater.push(rad);
  if (namn.startsWith('Allt')) rapport.kombination = { variabler: ['modell', ...KOMBO], vikter: w };
  const fmt = x => `${(x.delta * 1000).toFixed(2).padStart(6)} ±${(x.se * 1000).toFixed(2)}`;
  console.log(`${namn.padEnd(48)} alla ${fmt(rad.alla)}  ATP ${fmt(rad.atp)}  Ch ${fmt(rad.challenger)}  kval ${fmt(rad.kval)}   (tusendelar logloss, minus = bättre)`);
}
if (!process.env.TEST) writeFileSync(new URL('./ut/matchvinnare.json', import.meta.url), JSON.stringify(rapport, null, 1));
