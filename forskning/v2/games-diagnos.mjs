// Diagnos (ChatGPT, v3 punkt 1): var i fördelningen av games gör grundmodellen (M0) fel?
// Per matchtyp (2–0, 2–1, favorit/underdog) jämförs faktiska games med modellens fördelning givet det faktiska
// setresultatet, och hela fördelningen jämförs percentil för percentil. Plus games per set och kortaste/längsta set.
// Bara bäst av 3, teståren 2022–2026. node forskning/v2/games-diagnos.mjs → data/experiments/v2-games-diagnos.json
import { readFileSync, writeFileSync } from 'node:fs';
import { setFordelning } from '../../lib/modell.mjs';
import { punkter } from '../../lib/v2/fordelning.mjs';
import { prognos, SD0 } from '../../lib/v2/varianter.mjs';

const fil = p => new URL(p, import.meta.url);
const kl = p => Math.min(0.97, Math.max(0.25, p));
const { matcher } = JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag.json')));
const urval = matcher.filter(r => r.ar >= 2022 && !r.bo5);

// Gemensam fördelning: setresultat → Map(games → p), och per set: games och setpoäng
function gemensam(pA, pB) {
  const sets = { 1: setFordelning(pA, pB, true), 0: setFordelning(pA, pB, false) };
  let lager = new Map([['0,0,1', new Map([[0, 0.5]])], ['0,0,0', new Map([[0, 0.5]])]]);
  const ut = {}, set1 = new Map();
  for (const s of [...sets[1], ...sets[0]]) { const g = s.ga + s.gb; set1.set(g, (set1.get(g) ?? 0) + 0.5 * s.p); }
  while (lager.size) {
    const nasta = new Map();
    for (const [k, games] of lager) {
      const [a, b, f] = k.split(',').map(Number);
      for (const s of sets[f]) {
        const na = a + (s.ga > s.gb), nb = b + (s.gb > s.ga), slut = na === 2 || nb === 2;
        for (const [g, p] of games) {
          const pn = p * s.p, gn = g + s.ga + s.gb;
          if (slut) { const r = `${na}-${nb}`; (ut[r] ??= new Map()).set(gn, (ut[r].get(gn) ?? 0) + pn); }
          else { const kk = `${na},${nb},${+s.aForstNasta}`; let m = nasta.get(kk); if (!m) nasta.set(kk, m = new Map()); m.set(gn, (m.get(gn) ?? 0) + pn); }
        }
      }
    }
    lager = nasta;
  }
  return { perRes: ut, set1 };
}
function integrerad(pA, pB, sd) {
  const ut = {}, set1 = new Map();
  for (const [dA, dB, w] of punkter({ typ: 'V0', sd }, 5)) {
    const g = gemensam(kl(pA + dA), kl(pB + dB));
    for (const [r, m] of Object.entries(g.perRes)) for (const [x, p] of m) (ut[r] ??= new Map()).set(x, (ut[r].get(x) ?? 0) + w * p);
    for (const [x, p] of g.set1) set1.set(x, (set1.get(x) ?? 0) + w * p);
  }
  return { perRes: ut, set1 };
}

// Samlare för en fördelning (modell) och ett urval faktiska värden
const ny = () => ({ n: 0, modell: new Map(), faktisk: [] });
const lagg = (s, fordelning, y) => {
  const tot = [...fordelning.values()].reduce((a, b) => a + b, 0);
  for (const [x, p] of fordelning) s.modell.set(x, (s.modell.get(x) ?? 0) + p / tot);
  s.faktisk.push(y); s.n++;
};
const PCT = [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95];
function sammanfatta(s) {
  const m = [...s.modell].map(([x, w]) => [+x, w / s.n]).sort((a, b) => a[0] - b[0]);
  const mm = m.reduce((a, [x, w]) => a + x * w, 0), msd = Math.sqrt(m.reduce((a, [x, w]) => a + w * (x - mm) ** 2, 0));
  const mq = p => { let c = 0; for (const [x, w] of m) { c += w; if (c >= p - 1e-12) return x; } return m.at(-1)[0]; };
  const f = [...s.faktisk].sort((a, b) => a - b), fm = f.reduce((a, b) => a + b, 0) / f.length;
  const fsd = Math.sqrt(f.reduce((a, b) => a + (b - fm) ** 2, 0) / f.length), fq = p => f[Math.min(f.length - 1, Math.floor(p * f.length))];
  // Andelen i svansarna: faktisk mot modellens sannolikhet
  const svans = (t, under) => ({ faktisk: +(f.filter(x => (under ? x <= t : x >= t)).length / f.length * 100).toFixed(2), modell: +(m.filter(([x]) => (under ? x <= t : x >= t)).reduce((a, [, w]) => a + w, 0) * 100).toFixed(2) });
  return {
    matcher: s.n, faktiskSnitt: +fm.toFixed(3), modellSnitt: +mm.toFixed(3), avvikelse: +(mm - fm).toFixed(3),
    faktiskSd: +fsd.toFixed(3), modellSd: +msd.toFixed(3),
    percentiler: Object.fromEntries(PCT.map(p => [`${p * 100} %`, { faktisk: fq(p), modell: mq(p) }])),
    svansar: { kortaste: svans(fq(0.1), true), langsta: svans(fq(0.9), false) },
  };
}

const grupper = Object.fromEntries(['alla (ovillkorad)', 'alla givet setresultat', '2–0', '2–1', 'favoriten 2–0', 'favoriten 2–1', 'underdogen 2–0', 'underdogen 2–1', 'ATP', 'Challenger'].map(k => [k, ny()]));
const set1 = ny(), tre = { n: 0, modell: 0, faktisk: 0 };
const bin = { n: 0, modell: 0, faktisk: 0, tbM: 0, tbF: 0, kortM: 0, kortF: 0 };
for (const r of urval) {
  const f = prognos(r, {}), sd = r.atp ? SD0.atp : SD0.challenger;
  const j = integrerad(f.diag.pA, f.diag.pB, sd);
  const y = r.utfall.games, res = r.utfall.setRes; // A är vinnaren: 2-0 eller 2-1
  const fav = f.matchA >= 0.5; // A (vinnaren) var modellens favorit
  const ovill = new Map(); for (const m of Object.values(j.perRes)) for (const [x, p] of m) ovill.set(x, (ovill.get(x) ?? 0) + p);
  lagg(grupper['alla (ovillkorad)'], ovill, y);
  lagg(grupper[r.atp ? 'ATP' : 'Challenger'], ovill, y);
  const villkor = j.perRes[res]; if (!villkor) continue;
  lagg(grupper['alla givet setresultat'], villkor, y);
  // Modellens fördelning givet antal set (oavsett vem som vann), som ChatGPT föreslog
  const antal = new Map(); for (const k of res === '2-0' ? ['2-0', '0-2'] : ['2-1', '1-2']) for (const [x, p] of j.perRes[k]) antal.set(x, (antal.get(x) ?? 0) + p);
  lagg(grupper[res === '2-0' ? '2–0' : '2–1'], antal, y);
  lagg(grupper[`${fav ? 'favoriten' : 'underdogen'} ${res === '2-0' ? '2–0' : '2–1'}`], villkor, y);
  lagg(set1, j.set1, r.utfall.set[0][0] + r.utfall.set[0][1]);
  tre.n++; tre.modell += [...(j.perRes['2-1'] ?? new Map()).values(), ...(j.perRes['1-2'] ?? new Map()).values()].reduce((a, b) => a + b, 0); tre.faktisk += res === '2-1';
  // Första set: tiebreak och korta set (6–0, 6–1)
  bin.n++; bin.tbM += j.set1.get(13) ?? 0; bin.tbF += r.utfall.set[0][0] + r.utfall.set[0][1] === 13;
  bin.kortM += (j.set1.get(6) ?? 0) + (j.set1.get(7) ?? 0); bin.kortF += r.utfall.set[0][0] + r.utfall.set[0][1] <= 7;
}
const ut = {
  skapad: new Date().toISOString(), testar: '2022–2026, bäst av 3', modell: 'M0 (dagens, förankrad till egen matchchans)',
  grupper: Object.fromEntries(Object.entries(grupper).map(([k, s]) => [k, sammanfatta(s)])),
  forstaSet: { ...sammanfatta(set1), tiebreak: { modell: +(bin.tbM / bin.n * 100).toFixed(2), faktisk: +(bin.tbF / bin.n * 100).toFixed(2) }, sexNollEllerSexEtt: { modell: +(bin.kortM / bin.n * 100).toFixed(2), faktisk: +(bin.kortF / bin.n * 100).toFixed(2) } },
  treSet: { modell: +(tre.modell / tre.n * 100).toFixed(2), faktisk: +(tre.faktisk / tre.n * 100).toFixed(2) },
};
writeFileSync(fil('../../data/experiments/v2-games-diagnos.json'), JSON.stringify(ut, null, 1));
for (const [k, g] of Object.entries(ut.grupper)) console.log(k.padEnd(24), g.matcher, 'faktisk', g.faktiskSnitt, 'modell', g.modellSnitt, 'avv', g.avvikelse, 'sd', g.faktiskSd, '/', g.modellSd, 'svans kort', JSON.stringify(g.svansar.kortaste), 'lång', JSON.stringify(g.svansar.langsta));
console.log('percentiler alla:', JSON.stringify(ut.grupper['alla (ovillkorad)'].percentiler));
console.log('första set:', ut.forstaSet.faktiskSnitt, ut.forstaSet.modellSnitt, JSON.stringify(ut.forstaSet.tiebreak), JSON.stringify(ut.forstaSet.sexNollEllerSexEtt), 'tre set:', JSON.stringify(ut.treSet));
