// Modell v2, steg 3: samlar walk-forward-åren och räknar parad bootstrap mot M0 (10 000 dragningar, match- och
// veckoblock). Plus M0 med och utan fördröjd statistik. → data/experiments/v2-rapport.json
// node forskning/v2/rapport.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { bootstrap } from '../../lib/v2/matt.mjs';
import { prognos } from '../../lib/v2/varianter.mjs';
import { rps, stod, ll } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const AR = [2022, 2023, 2024, 2025, 2026].filter(y => existsSync(fil(`../../data/experiments/v2-ar-${y}.json`)));
const ar = AR.map(y => JSON.parse(readFileSync(fil(`../../data/experiments/v2-ar-${y}.json`))));
const rader = ar.flatMap(a => a.rader.map(r => ({ ...r, ar: a.ar })));
const MODELLER = Object.keys(rader[0]).filter(k => /^(M\d|T\d|D\d|E_)/.test(k));
const MATT = ['rps', 'avg', 'tb', 'setRes', 'match', 'o20.5', 'o21.5', 'o22.5', 'o23.5', 'o24.5'];
const vecka = r => Math.floor((r.d + 3) / 7);

function jamfor(u, etikett) {
  const ut = { etikett, matcher: u.length, modeller: {} };
  for (const m of MODELLER) {
    ut.modeller[m] = {};
    for (const k of MATT) {
      const v = u.filter(r => r[m][k] != null);
      if (!v.length) continue;
      const medel = v.reduce((s, r) => s + r[m][k], 0) / v.length;
      const x = { medel: +medel.toFixed(5), n: v.length };
      if (m !== 'M0') {
        const diff = v.map(r => r[m][k] - r.M0[k]);
        // Veckoblock (strängast, och snabbt) för allt; matchnivå bara för huvudmåtten på hela urvalet
        const bv = bootstrap(diff, v.map(vecka), 10000, 13);
        const bm = etikett === 'alla' && (k === 'rps' || k === 'avg') ? bootstrap(diff, null, 10000, 11) : bv;
        x.diff = +bm.medel.toFixed(5); x.relativ = +(bm.medel / (v.reduce((s, r) => s + r.M0[k], 0) / v.length) * 100).toFixed(3);
        x.ki95 = bm.ki95.map(y => +y.toFixed(5)); x.ki90 = bv.ki90.map(y => +y.toFixed(5)); x.ki95vecka = bv.ki95.map(y => +y.toFixed(5));
        x.stod = bv.ki95[1] < 0 ? 'bättre' : bv.ki95[0] > 0 ? 'sämre' : 'osäkert';
        x.arBattre = AR.filter(y => { const w = v.filter(r => r.ar === y); return w.length && w.reduce((s, r) => s + r[m][k] - r.M0[k], 0) < 0; }).length;
      }
      ut.modeller[m][k] = x;
    }
  }
  return ut;
}

const grupper = {
  alla: rader.filter(r => !r.bo5),
  bo5: rader.filter(r => r.bo5),
  atp: rader.filter(r => r.atp && !r.bo5), challenger: rader.filter(r => !r.atp && !r.bo5),
  hard: rader.filter(r => r.u === 'hard' && !r.bo5), inomhus: rader.filter(r => r.u === 'inomhus' && !r.bo5),
  grus: rader.filter(r => r.u === 'grus' && !r.bo5), gras: rader.filter(r => r.u === 'gras' && !r.bo5),
  tidigaOmgangar: rader.filter(r => r.runda <= 5 && !r.bo5), senareOmgangar: rader.filter(r => r.runda > 5 && !r.bo5),
  snabba: rader.filter(r => r.hastighet > 0.005 && !r.bo5), langsamma: rader.filter(r => r.hastighet < -0.005 && !r.bo5),
};
const resultat = Object.fromEntries(Object.entries(grupper).map(([k, u]) => [k, jamfor(u, k)]));
const perAr = Object.fromEntries(AR.map(y => [y, jamfor(rader.filter(r => r.ar === y && !r.bo5), String(y))]));

// M0 med statistiken direkt (som dagens backtest) mot fördröjd 7 dagar (som live), samma matcher
let fordrojning = null;
if (existsSync(fil('../../data/experiments/v2-underlag-ford0.json'))) {
  const u7 = JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag.json'))).matcher.filter(r => r.ar >= 2022 && !r.bo5);
  const u0 = new Map(JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag-ford0.json'))).matcher.map(r => [`${r.t}|${r.a}|${r.b}`, r]));
  const gem = u7.filter(r => u0.has(`${r.t}|${r.a}|${r.b}`));
  const m = rec => { const f = prognos(rec, {}); const [a, b] = stod(rec.bo5); return { rps: rps(f.totalGames, rec.utfall.games, a, b), avg: ll(f.antalSet[3] ?? 0, rec.utfall.antalSet === 3), match: ll(f.matchA, true) }; };
  const x7 = gem.map(m), x0 = gem.map(r => m(u0.get(`${r.t}|${r.a}|${r.b}`)));
  const s = (x, k) => +(x.reduce((a, b) => a + b[k], 0) / x.length).toFixed(5);
  fordrojning = { matcher: gem.length, direkt: { rps: s(x0, 'rps'), avg: s(x0, 'avg'), match: s(x0, 'match') }, fordrojd7: { rps: s(x7, 'rps'), avg: s(x7, 'avg'), match: s(x7, 'match') } };
}

const ut = {
  skapad: new Date().toISOString(), testar: AR, modeller: MODELLER,
  valdaParametrar: Object.fromEntries(ar.map(a => [a.ar, a.valer])), sekunderPerAr: Object.fromEntries(ar.map(a => [a.ar, Math.round(a.sekunder)])),
  grupper: resultat, perAr, fordrojning,
};
writeFileSync(fil('../../data/experiments/v2-rapport.json'), JSON.stringify(ut, null, 1));
const f = x => (x >= 0 ? '+' : '') + x.toFixed(4);
for (const g of ['alla', 'atp', 'challenger', 'bo5']) {
  console.log(`\n== ${g} (${resultat[g].matcher} matcher)`);
  for (const m of MODELLER) {
    const r = resultat[g].modeller[m];
    console.log(m.padEnd(15), ['rps', 'avg', 'tb', 'o22.5', 'setRes', 'match'].filter(k => r[k]).map(k => `${k} ${r[k].medel.toFixed(4)}${r[k].diff != null ? ` (${f(r[k].diff)} [${f(r[k].ki95vecka[0])},${f(r[k].ki95vecka[1])}] ${r[k].arBattre}/${AR.length})` : ''}`).join(' | '));
  }
}
console.log('\nfördröjning:', JSON.stringify(fordrojning));
