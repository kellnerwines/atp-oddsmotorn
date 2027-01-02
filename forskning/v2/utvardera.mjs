// Modell v2, steg 2: walk-forward-utvärdering för ett testår. Parametrarna för turneringshastighet och dagsform
// väljs på året före (validering, delurval), och varianterna körs sedan på hela teståret.
// → data/experiments/v2-ar-ÅÅÅÅ.json (mått per match och variant, för rapport.mjs)
// AR=2026 [LIMIT=500] [UNDERLAG=v2-underlag.json] node forskning/v2/utvardera.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { prognos } from '../../lib/v2/varianter.mjs';
import { ll, llKat, rps, stod, over, medel } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const AR = +process.env.AR, LIMIT = +(process.env.LIMIT ?? 0), VAL_N = +(process.env.VAL_N ?? 1500);
const { meta, matcher } = JSON.parse(readFileSync(fil(`../../data/experiments/${process.env.UNDERLAG ?? 'v2-underlag.json'}`)));
const delurval = (u, n) => { const k = Math.max(1, Math.floor(u.length / n)); return u.filter((_, i) => i % k === 0).slice(0, n); };

// Mått för en match
function matt(rec, f) {
  const y = rec.utfall, [min, max] = stod(rec.bo5), avg = rec.bo5 ? 5 : 3;
  const m = {
    rps: rps(f.totalGames, y.games, min, max),
    avg: ll(f.antalSet[avg] ?? 0, y.antalSet === avg),
    tb: ll(f.tiebreak, y.tb),
    setRes: llKat(f.setResultat, y.setRes),
    match: ll(f.matchA, true), // A är vinnaren i datan
    eg: medel(f.totalGames),
  };
  if (!rec.bo5) for (const l of [20.5, 21.5, 22.5, 23.5, 24.5]) m['o' + l] = ll(over(f.totalGames, l), y.games > l);
  return m;
}
const snitt = (u, k) => u.reduce((s, x) => s + x[k], 0) / u.length;

function kor(recs, konfig) { return recs.map(r => matt(r, prognos(r, konfig))); }
// Mål för parameterval: relativ RPS för games + relativ logloss för avgörande set, mot M0 på samma urval
function mal(recs, konfig, bas) {
  const m = kor(recs, konfig);
  return snitt(m, 'rps') / bas.rps + snitt(m, 'avg') / bas.avg;
}

const val = matcher.filter(r => r.ar === AR - 1), test = matcher.filter(r => r.ar === AR);
const valer = {}, logg = [];
const t0 = Date.now();
for (const grupp of ['atp', 'challenger']) {
  const vu = delurval(val.filter(r => r.atp === (grupp === 'atp') && !r.bo5), VAL_N);
  const b = kor(vu, {}), bas = { rps: snitt(b, 'rps'), avg: snitt(b, 'avg') };
  const prova = (namn, kand, bygg) => {
    let bast = null;
    for (const x of kand) { const v = mal(vu, bygg(x), bas); logg.push({ grupp, namn, x, v: +v.toFixed(5) }); if (!bast || v < bast.v) bast = { x, v }; }
    return bast.x;
  };
  // Turneringshastighet, sekventiellt: antal upplagor → prior → styrka
  const h = { upplagor: 3, prior: 5000, faktor: 1, avtagande: 0.8 };
  h.upplagor = prova('hastighet.upplagor', [1, 2, 3, 5], x => ({ hastighet: { ...h, upplagor: x } }));
  h.prior = prova('hastighet.prior', [2000, 5000, 10000, 20000], x => ({ hastighet: { ...h, prior: x } }));
  h.faktor = prova('hastighet.faktor', [0.25, 0.5, 0.75, 1], x => ({ hastighet: { ...h, faktor: x } }));
  // Direkt statistik från pågående upplaga (hypotetiskt, finns inte live)
  const hd = { ...h, direkt: { prior: prova('hastighet.direkt.prior', [1000, 2500, 5000, 10000], x => ({ hastighet: { ...h, direkt: { prior: x } } })) } };
  // Dagsform V1 (oberoende per spelare)
  const v1 = { typ: 'V1', sd: prova('V1.sd', [0.025, 0.035, 0.045, 0.055, 0.065, 0.075, 0.085], x => ({ varians: { typ: 'V1', sd: x } })) };
  // V2: + gemensamma förhållanden, sedan sd en gång till
  const v2 = { typ: 'V2', sd: v1.sd, gem: 0 };
  v2.gem = prova('V2.gem', [0, 0.005, 0.01, 0.015, 0.02, 0.03], x => ({ varians: { ...v2, gem: x } }));
  v2.sd = prova('V2.sd', [v1.sd - 0.01, v1.sd, v1.sd + 0.01].filter(x => x > 0), x => ({ varians: { ...v2, sd: x } }));
  // V3: spelarspecifik, med gemensam term från V2
  const v3 = { typ: 'V3', h: 1, K: 30, kappa: 1, gem: v2.gem };
  v3.h = prova('V3.halveringstid', [0, 1, 2], x => ({ varians: { ...v3, h: x } }));
  v3.K = prova('V3.K', [10, 30, 100], x => ({ varians: { ...v3, K: x } }));
  v3.kappa = prova('V3.kappa', [0.75, 1, 1.25, 1.5, 2], x => ({ varians: { ...v3, kappa: x } }));
  // Håll mot förväntat: krympning, sedan styrka
  const kl = { K: 200, faktor: 1 };
  kl.K = prova('klutch.K', [50, 200, 500, 1500], x => ({ klutch: { ...kl, K: x } }));
  kl.faktor = prova('klutch.faktor', [0.25, 0.5, 1, 1.5, 2], x => ({ klutch: { ...kl, faktor: x } }));
  // v3: aktuell turneringshastighet ur setresultat (prior = historisk hastighet ovan), och dynamisk servestyrka
  const live = { tau: prova('live.tau', [0.005, 0.01, 0.015, 0.02, 0.03], x => ({ hastighet: h, live: { tau: x } })) };
  const dyn = { decay: prova('dynamik.decay', [-0.005, 0, 0.0025, 0.005, 0.0075, 0.01, 0.015], x => ({ dynamik: { decay: x, centrerad: false } })), centrerad: false };
  const dynC = { decay: prova('dynamik.centrerad.decay', [-0.005, 0, 0.0025, 0.005, 0.0075, 0.01, 0.015], x => ({ dynamik: { decay: x, centrerad: true } })), centrerad: true };
  const bastV = [v1, v2, v3].map(v => [v, mal(vu, { varians: v }, bas)]).reduce((a, b) => (b[1] < a[1] ? b : a))[0];
  valer[grupp] = { h, hd, v1, v2, v3, kl, live, dyn, dynC, bastV, valMatcher: vu.length };
}

const VARIANTER = {
  M0: () => ({}),
  M2A: g => ({ hastighet: valer[g].h }),
  M2B_hypotetisk: g => ({ hastighet: valer[g].hd }),
  M3A_V1: g => ({ varians: valer[g].v1 }),
  M3B_V2: g => ({ varians: valer[g].v2 }),
  M3C_V3: g => ({ varians: valer[g].v3 }),
  M3: g => ({ varians: valer[g].bastV }),
  M6: g => ({ hastighet: valer[g].h, varians: valer[g].bastV }),
  M7_hall: g => ({ klutch: valer[g].kl }),
  T2B_live: g => ({ hastighet: valer[g].h, live: valer[g].live }),
  D1_dynamik: g => ({ dynamik: valer[g].dyn }),
  D1c_dynamik_centrerad: g => ({ dynamik: valer[g].dynC }),
  E_hast_dynC: g => ({ hastighet: valer[g].h, dynamik: valer[g].dynC }),
  E_live_dynC: g => ({ hastighet: valer[g].h, live: valer[g].live, dynamik: valer[g].dynC }),
  M8_hall_hast: g => ({ klutch: valer[g].kl, hastighet: valer[g].h }),
};
const urval = LIMIT ? delurval(test, LIMIT) : test;
const rader = urval.map(r => {
  const g = r.atp ? 'atp' : 'challenger';
  const ut = { d: r.d, t: r.t, u: r.u, atp: r.atp, bo5: r.bo5, runda: r.runda, y: r.utfall.games, antalSet: r.utfall.antalSet, tb: r.utfall.tb };
  for (const [namn, k] of Object.entries(VARIANTER)) {
    const f = prognos(r, k(g));
    ut[namn] = Object.fromEntries(Object.entries(matt(r, f)).map(([a, b]) => [a, +b.toFixed(5)]));
    if (namn === 'M2A') ut.hastighet = +f.diag.hastighet.toFixed(4);
    if (namn === 'T2B_live') { ut.liveGamma = +f.diag.hastighet.toFixed(4); ut.liveN = r.live?.n ?? 0; ut.serveRes = r.serveRes ?? null; }
  }
  return ut;
});
writeFileSync(fil(`../../data/experiments/v2-ar-${AR}${LIMIT ? '-test' : ''}${process.env.UNDERLAG ? '-' + process.env.UNDERLAG.replace('.json', '') : ''}.json`),
  JSON.stringify({ ar: AR, underlag: meta, valer, logg, sekunder: (Date.now() - t0) / 1000, rader }));
console.log(`${AR}: ${rader.length} testmatcher, ${((Date.now() - t0) / 1000).toFixed(0)} s`, JSON.stringify(valer));
