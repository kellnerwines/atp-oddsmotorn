// v3 experiment 1: villkorad gamesfördelning för grundmodellen (M0) på teståren 2022–2026.
//  - games givet antal set och setresultat, favorit/underdog (favorit = modellens förhandsprognos)
//  - hela fördelningen antal för antal, intervall, percentiler, spridning, skevhet, RPS och över/under-kalibrering
//  - per set (villkorat på att setet spelas): games, tiebreak och setresultat 6–0 … 7–6
//  - uppdelning av felet: C0 modellen, C1 efterkalibrerad chans för tre set, C2 efterkalibrerad längd givet antal set,
//    C3 båda (skattade på åren före), och diagnostiskt "känt antal set" (ingen användbar prognos)
//  - nedbrytning efter nivå, underlag, favoritens chans, servenivå, turneringshastighet och omgång
// node forskning/v3/villkorade-games.mjs → reports/v3/01_*.json/.csv
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { setFordelning } from '../../lib/modell.mjs';
import { punkter } from '../../lib/v2/fordelning.mjs';
import { prognos, hastighet, SD0 } from '../../lib/v2/varianter.mjs';
import { rps, stod } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const kl = p => Math.min(0.97, Math.max(0.25, p));
const { matcher } = JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag.json')));
const LIMIT = +(process.env.LIMIT ?? 0);
let urval = matcher.filter(r => r.ar >= 2021);
if (LIMIT) urval = urval.filter((_, i) => i % Math.ceil(urval.length / LIMIT) === 0);

// Dynamisk programmering över matchens tillstånd: games givet setresultat, och per set (index) games och setpoäng
function gemensam(pA, pB, bo5) {
  const mal = bo5 ? 3 : 2, sets = { 1: setFordelning(pA, pB, true), 0: setFordelning(pA, pB, false) };
  let lager = new Map([['0,0,1', new Map([[0, 0.5]])], ['0,0,0', new Map([[0, 0.5]])]]);
  const perRes = {}, perSet = Array.from({ length: 2 * mal - 1 }, () => ({ nar: 0, games: new Map(), poang: new Map() }));
  while (lager.size) {
    const nasta = new Map();
    for (const [k, games] of lager) {
      const [a, b, f] = k.split(',').map(Number), pTill = [...games.values()].reduce((x, y) => x + y, 0), ps = perSet[a + b];
      ps.nar += pTill;
      for (const s of sets[f]) {
        const g = s.ga + s.gb, nyckel = `${Math.max(s.ga, s.gb)}-${Math.min(s.ga, s.gb)}`;
        ps.games.set(g, (ps.games.get(g) ?? 0) + pTill * s.p); ps.poang.set(nyckel, (ps.poang.get(nyckel) ?? 0) + pTill * s.p);
        const na = a + (s.ga > s.gb), nb = b + (s.gb > s.ga), slut = na === mal || nb === mal;
        for (const [x, p] of games) {
          const pn = p * s.p, gn = x + g;
          if (slut) { const r = `${na}-${nb}`; (perRes[r] ??= new Map()).set(gn, (perRes[r].get(gn) ?? 0) + pn); }
          else { const kk = `${na},${nb},${+s.aForstNasta}`; let m = nasta.get(kk); if (!m) nasta.set(kk, m = new Map()); m.set(gn, (m.get(gn) ?? 0) + pn); }
        }
      }
    }
    lager = nasta;
  }
  return { perRes, perSet };
}
function integrerad(pA, pB, bo5, sd) {
  const ut = { perRes: {}, perSet: null };
  for (const [dA, dB, w] of punkter({ typ: 'V0', sd }, 5)) {
    const g = gemensam(kl(pA + dA), kl(pB + dB), bo5);
    for (const [r, m] of Object.entries(g.perRes)) for (const [x, p] of m) (ut.perRes[r] ??= new Map()).set(x, (ut.perRes[r].get(x) ?? 0) + w * p);
    ut.perSet ??= g.perSet.map(() => ({ nar: 0, games: new Map(), poang: new Map() }));
    g.perSet.forEach((s, i) => { const t = ut.perSet[i]; t.nar += w * s.nar; for (const k of ['games', 'poang']) for (const [x, p] of s[k]) t[k].set(x, (t[k].get(x) ?? 0) + w * p); });
  }
  return ut;
}
const summa = m => [...m.values()].reduce((a, b) => a + b, 0);
const norm = m => { const s = summa(m); return new Map([...m].map(([k, v]) => [k, v / s])); };
const plus = (...ms) => { const u = new Map(); for (const m of ms) if (m) for (const [k, v] of m) u.set(k, (u.get(k) ?? 0) + v); return u; };
const medel = m => [...m].reduce((a, [k, v]) => a + +k * v, 0);
// Förskjut en fördelning ett icke-heltal steg (linjär interpolation mellan heltalsförskjutningar)
const forskjut = (m, d) => { const f = Math.floor(d), w = d - f, u = new Map(); for (const [k, v] of m) { u.set(+k + f, (u.get(+k + f) ?? 0) + v * (1 - w)); u.set(+k + f + 1, (u.get(+k + f + 1) ?? 0) + v * w); } return u; };
const toObj = m => Object.fromEntries(m);

// Steg 1: per match modellens delar (M0, förankrad till egen matchchans)
const rader = [];
for (const r of urval) {
  const f = prognos(r, {}), sd = r.atp ? SD0.atp : SD0.challenger, j = integrerad(f.diag.pA, f.diag.pB, r.bo5, sd);
  const mal = r.bo5 ? 3 : 2, res = r.utfall.setRes;
  const kort = Object.entries(j.perRes).filter(([k]) => Math.max(...k.split('-').map(Number)) === mal && Math.min(...k.split('-').map(Number)) === 0);
  const antal = {}; for (const [k, m] of Object.entries(j.perRes)) { const n = k.split('-').map(Number).reduce((a, b) => a + b, 0); antal[n] = plus(antal[n], m); }
  rader.push({ r, f, j, antal, fav: f.matchA >= 0.5, res, nSet: r.utfall.antalSet, y: r.utfall.games, kort });
}

// Steg 2: efterkalibrering på åren före (logistisk på logit(P(max antal set)) och förskjutning av längden per antal set)
const lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
function logistisk(x, y) { let a = 0, b = 1; for (let it = 0; it < 50; it++) { let ga = 0, gb = 0, haa = 0, hab = 0, hbb = 0; x.forEach((xi, i) => { const p = sig(a + b * xi), e = y[i] - p, w = p * (1 - p); ga += e; gb += e * xi; haa += w; hab += w * xi; hbb += w * xi * xi; }); const det = haa * hbb - hab * hab; a += (hbb * ga - hab * gb) / det; b += (haa * gb - hab * ga) / det; } return [a, b]; }
const kalib = {};
for (const Y of [2022, 2023, 2024, 2025, 2026]) for (const bo5 of [false, true]) {
  const tr = rader.filter(x => x.r.ar < Y && x.r.ar >= Y - 4 && x.r.bo5 === bo5), max = bo5 ? 5 : 3;
  const x = tr.map(t => lg(Math.min(0.999, Math.max(0.001, summa(t.antal[max]))))), y = tr.map(t => +(t.nSet === max));
  const forsk = {}; for (const n of Object.keys(tr[0]?.antal ?? {})) { const u = tr.filter(t => t.nSet === +n); forsk[n] = u.reduce((a, t) => a + t.y - medel(norm(t.antal[n])), 0) / Math.max(1, u.length); }
  kalib[`${Y}|${bo5}`] = { tre: logistisk(x, y), forsk, max };
}

// Steg 3: sammanställningar på teståren
const test = rader.filter(x => x.r.ar >= 2022);
const C = { C0: [], C1: [], C2: [], C3: [], kantAntalSet: [] };
const grupp = new Map(), per = k => { if (!grupp.has(k)) grupp.set(k, { n: 0, faktisk: 0, modell: 0, faktisk2: 0, rps: 0, modellDist: new Map(), y: [] }); return grupp.get(k); };
const lagg = (k, dist, y, rp) => { const g = per(k), m = norm(dist); g.n++; g.faktisk += y; g.modell += medel(m); g.faktisk2 += y * y; g.rps += rp; for (const [x, p] of m) g.modellDist.set(+x, (g.modellDist.get(+x) ?? 0) + p); g.y.push(y); };
const perSetAgg = {}, setPoang = {}, fordelningAlla = { bo3: new Map(), bo5: new Map() }, faktiskaAlla = { bo3: new Map(), bo5: new Map() };
const ouLinjer = [18.5, 19.5, 20.5, 21.5, 22.5, 23.5, 24.5, 25.5, 26.5], ou = Object.fromEntries(ouLinjer.map(l => [l, { n: 0, p: 0, y: 0 }]));
const bin = (x, grans) => grans.findIndex(g => x < g);
for (const t of test) {
  const { r, j, antal } = t, [min, maxG] = stod(r.bo5), k = kalib[`${r.ar}|${r.bo5}`], maxS = k.max, fmt = r.bo5 ? 'bo5' : 'bo3';
  const alla = plus(...Object.values(antal));
  // C0–C3 och diagnos med känt antal set
  const p3 = summa(antal[maxS]), p3k = sig(k.tre[0] + k.tre[1] * lg(Math.min(0.999, Math.max(0.001, p3))));
  const blanda = (pMax, skifta) => { const u = new Map(); for (const [n, m] of Object.entries(antal)) { const vikt = +n === maxS ? pMax : (1 - pMax) * summa(m) / (1 - p3); const d = skifta ? forskjut(norm(m), k.forsk[n] ?? 0) : norm(m); for (const [x, p] of d) u.set(x, (u.get(x) ?? 0) + vikt * p); } return u; };
  const rpsAv = d => rps(toObj(d), t.y, min, maxG);
  C.C0.push([r, rpsAv(alla)]); C.C1.push([r, rpsAv(blanda(p3k, false))]); C.C2.push([r, rpsAv(blanda(p3, true))]); C.C3.push([r, rpsAv(blanda(p3k, true))]);
  C.kantAntalSet.push([r, rpsAv(norm(antal[t.nSet]))]);
  // Matchtyper (favorit enligt förhandsprognosen; A är vinnaren i datan)
  const givenRes = j.perRes[t.res], givenAntal = antal[t.nSet];
  const typ = t.nSet === maxS ? (r.bo5 ? 'fem set' : 'tre set') : t.res.endsWith('-0') ? 'raka set' : 'fyra set';
  lagg(`${fmt}|alla`, alla, t.y, rpsAv(alla));
  lagg(`${fmt}|${typ} (givet antal set)`, givenAntal, t.y, rpsAv(norm(givenAntal)));
  lagg(`${fmt}|${t.fav ? 'favoriten' : 'underdogen'} vinner ${t.res} (givet setresultat)`, givenRes, t.y, rpsAv(norm(givenRes)));
  if (!r.bo5) {
    lagg(`nivå|${r.atp ? 'ATP' : 'Challenger'}|${typ}`, givenAntal, t.y, 0);
    lagg(`underlag|${r.u}|${typ}`, givenAntal, t.y, 0);
    const fp = Math.max(t.f.matchA, 1 - t.f.matchA); lagg(`favoritchans|${['50–60 %', '60–70 %', '70–80 %', '80–90 %', '90–100 %'][Math.max(0, bin(fp, [0.6, 0.7, 0.8, 0.9, 1.01]))]}|${typ}`, givenAntal, t.y, 0);
    const niva = (t.f.diag.pA + t.f.diag.pB) / 2; lagg(`servenivå|${['< 0,60', '0,60–0,63', '0,63–0,66', '0,66–0,69', '≥ 0,69'][Math.max(0, bin(niva, [0.6, 0.63, 0.66, 0.69, 2]))]}|${typ}`, givenAntal, t.y, 0);
    const hs = hastighet(r, { upplagor: 3, prior: 5000, faktor: 1, avtagande: 0.8 }).effektiv; lagg(`turneringshastighet|${['långsam (< −0,5 pe)', 'neutral', 'snabb (> +0,5 pe)'][hs < -0.005 ? 0 : hs > 0.005 ? 2 : 1]}|${typ}`, givenAntal, t.y, 0);
    lagg(`omgång|${r.runda <= 2 ? 'kval' : r.runda <= 6 ? 'tidiga' : r.runda <= 8 ? 'åttondel/kvart' : 'semi/final'}|${typ}`, givenAntal, t.y, 0);
    for (const l of ouLinjer) { ou[l].n++; ou[l].p += [...alla].filter(([x]) => +x > l).reduce((a, [, p]) => a + p, 0); ou[l].y += t.y > l; }
  }
  for (const [x, p] of alla) fordelningAlla[fmt].set(+x, (fordelningAlla[fmt].get(+x) ?? 0) + p);
  faktiskaAlla[fmt].set(t.y, (faktiskaAlla[fmt].get(t.y) ?? 0) + 1);
  // Per set, villkorat på att setet spelas; setpoäng från vinnarens håll
  r.utfall.set.forEach(([a, b], i) => {
    const ps = j.perSet[i]; if (!ps?.nar) return;
    const s = perSetAgg[`${fmt}|${i + 1}`] ??= { n: 0, faktiskGames: 0, modellGames: 0, faktiskTb: 0, modellTb: 0 };
    s.n++; s.faktiskGames += a + b; s.modellGames += medel(ps.games) / ps.nar; s.faktiskTb += a + b === 13; s.modellTb += (ps.games.get(13) ?? 0) / ps.nar;
    const sp = setPoang[`${fmt}|${i + 1}`] ??= { n: 0, modell: {}, faktisk: {} }, nyckel = `${Math.max(a, b)}-${Math.min(a, b)}`;
    sp.n++; sp.faktisk[nyckel] = (sp.faktisk[nyckel] ?? 0) + 1; for (const [k2, p] of ps.poang) sp.modell[k2] = (sp.modell[k2] ?? 0) + p / ps.nar;
  });
}
const avr = (x, d = 3) => +x.toFixed(d);
const beskriv = g => {
  const m = [...g.modellDist].map(([x, w]) => [x, w / g.n]).sort((a, b) => a[0] - b[0]), mm = m.reduce((a, [x, w]) => a + x * w, 0);
  const msd = Math.sqrt(m.reduce((a, [x, w]) => a + w * (x - mm) ** 2, 0)), msk = m.reduce((a, [x, w]) => a + w * (x - mm) ** 3, 0) / msd ** 3;
  const y = [...g.y].sort((a, b) => a - b), fm = g.faktisk / g.n, fsd = Math.sqrt(g.faktisk2 / g.n - fm * fm), fsk = y.reduce((a, x) => a + (x - fm) ** 3, 0) / y.length / fsd ** 3;
  const mq = p => { let c = 0; for (const [x, w] of m) { c += w; if (c >= p - 1e-12) return x; } return m.at(-1)[0]; }, fq = p => y[Math.min(y.length - 1, Math.floor(p * y.length))];
  return { matcher: g.n, faktiskSnitt: avr(fm), modellSnitt: avr(mm), avvikelse: avr(mm - fm), rps: g.rps ? avr(g.rps / g.n, 4) : null, faktiskSd: avr(fsd), modellSd: avr(msd), faktiskSkevhet: avr(fsk), modellSkevhet: avr(msk),
    percentiler: Object.fromEntries([0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95].map(p => [`p${p * 100}`, [fq(p), mq(p)]])) };
};
const sumRps = u => avr(u.reduce((a, [, x]) => a + x, 0) / u.length, 5);
const per5 = (u, fmt) => u.filter(([r]) => (fmt === 'bo5') === r.bo5);
const ut = {
  skapad: new Date().toISOString(), testar: '2022–2026', modell: 'M0', matcher: test.length,
  grupper: Object.fromEntries([...grupp].map(([k, g]) => [k, beskriv(g)])),
  uppdelning: Object.fromEntries(['bo3', 'bo5'].map(fmt => [fmt, Object.fromEntries(Object.entries(C).map(([k, u]) => [k, sumRps(per5(u, fmt))]))])),
  perSet: Object.fromEntries(Object.entries(perSetAgg).map(([k, s]) => [k, { matcher: s.n, faktiskGames: avr(s.faktiskGames / s.n), modellGames: avr(s.modellGames / s.n), avvikelse: avr((s.modellGames - s.faktiskGames) / s.n), faktiskTb: avr(s.faktiskTb / s.n * 100, 2), modellTb: avr(s.modellTb / s.n * 100, 2) }])),
  overUnder: Object.fromEntries(Object.entries(ou).map(([l, x]) => [l, { modell: avr(x.p / x.n * 100, 2), faktisk: avr(x.y / x.n * 100, 2) }])),
  kalibrering: kalib,
};
mkdirSync(fil('../../reports/v3/'), { recursive: true });
writeFileSync(fil('../../reports/v3/01_CONDITIONAL_GAMES.json'), JSON.stringify(ut, null, 1));
// CSV: hela fördelningen, intervall, setresultat per set, games per set, nedbrytningar
const csv = (namn, kol, rad) => writeFileSync(fil(`../../reports/v3/${namn}`), [kol.join(','), ...rad.map(r => r.join(','))].join('\n') + '\n');
const dist = [];
for (const fmt of ['bo3', 'bo5']) for (let g = fmt === 'bo3' ? 12 : 18; g <= (fmt === 'bo3' ? 39 : 65); g++) { const e = fordelningAlla[fmt].get(g) ?? 0, f = faktiskaAlla[fmt].get(g) ?? 0; dist.push([fmt, g, avr(e, 1), f, e ? avr(f / e, 3) : '']); }
csv('01_GAMES_DISTRIBUTION.csv', ['format', 'games', 'forvantade_matcher', 'faktiska_matcher', 'faktisk_genom_forvantad'], dist);
const interv = [[12, 15], [16, 18], [19, 21], [22, 24], [25, 27], [28, 30], [31, 33], [34, 36], [37, 39]].map(([a, b]) => {
  let e = 0, f = 0, n = 0; for (let g = a; g <= b; g++) { e += fordelningAlla.bo3.get(g) ?? 0; f += faktiskaAlla.bo3.get(g) ?? 0; } for (const v of faktiskaAlla.bo3.values()) n += v;
  return [`${a}–${b}`, avr(e / n * 100, 2), avr(f / n * 100, 2), avr((f - e) / n * 100, 2)];
});
csv('01_GAMES_INTERVALS.csv', ['intervall', 'forvantad_andel_pct', 'faktisk_andel_pct', 'avvikelse_pe'], interv);
const sp = []; for (const [k, s] of Object.entries(setPoang)) { const [fmt, set] = k.split('|'); for (const res of ['6-0', '6-1', '6-2', '6-3', '6-4', '7-5', '7-6']) sp.push([fmt, set, res, avr((s.modell[res] ?? 0) / s.n * 100, 2), avr((s.faktisk[res] ?? 0) / s.n * 100, 2), avr(((s.faktisk[res] ?? 0) - (s.modell[res] ?? 0)) / s.n * 100, 2)]); }
csv('01_SET_SCORE_CALIBRATION.csv', ['format', 'set', 'setresultat', 'forvantad_pct', 'faktisk_pct', 'avvikelse_pe'], sp);
csv('01_GAMES_BY_SET.csv', ['format', 'set', 'matcher', 'faktiska_games', 'forvantade_games', 'avvikelse', 'faktisk_tb_pct', 'forvantad_tb_pct'], Object.entries(ut.perSet).map(([k, s]) => [...k.split('|'), s.matcher, s.faktiskGames, s.modellGames, s.avvikelse, s.faktiskTb, s.modellTb]));
csv('01_GAMES_BREAKDOWN.csv', ['grupp', 'matcher', 'faktiskt_snitt', 'modellens_snitt', 'avvikelse', 'rps', 'faktisk_sd', 'modell_sd'], Object.entries(ut.grupper).map(([k, g]) => [`"${k}"`, g.matcher, g.faktiskSnitt, g.modellSnitt, g.avvikelse, g.rps ?? '', g.faktiskSd, g.modellSd]));
console.log(JSON.stringify({ uppdelning: ut.uppdelning, perSet: ut.perSet, overUnder: ut.overUnder }, null, 1));
for (const [k, g] of Object.entries(ut.grupper).filter(([k]) => !k.includes('|alla') || true).slice(0, 14)) console.log(k.padEnd(48), g.matcher, g.faktiskSnitt, g.modellSnitt, g.avvikelse, g.rps, 'sd', g.faktiskSd, g.modellSd);
