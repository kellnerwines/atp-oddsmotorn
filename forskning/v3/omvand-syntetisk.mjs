// v3 experiment 3, numerisk kontroll: kända servechanser → poängmodellens matchchans och över/under games →
// inverteringen ska hitta tillbaka. Både med exakta sannolikheter och med avrundade odds (6 % marginal, två decimaler).
// N=2000 SEED=1 node forskning/v3/omvand-syntetisk.mjs → data/experiments/v3-omvand-syntetisk-<SEED>.json
// SAMMANSTALL=1 node forskning/v3/omvand-syntetisk.mjs → reports/v3/03_NUMERICAL_VALIDATION.json
import { writeFileSync, readdirSync, readFileSync, mkdirSync } from 'node:fs';
import { marknaderForm } from '../../lib/modell.mjs';
import { inferera, fordelningFran } from '../../lib/v2/omvand.mjs';
import { utanMarginal } from '../../lib/v2/marknadskontroll.mjs';
import { overP } from '../../lib/marknad.mjs';
import { slump } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
if (process.env.SAMMANSTALL) {
  const delar = readdirSync(fil('../../data/experiments/')).filter(f => f.startsWith('v3-omvand-syntetisk-')).flatMap(f => JSON.parse(readFileSync(fil(`../../data/experiments/${f}`))));
  const sam = k => {
    const u = delar.map(x => x[k]);
    const e = u.map(x => Math.max(Math.abs(x.felA), Math.abs(x.felB)));
    return { fall: u.length, konvergerade: u.filter(x => x.konv).length, flera: u.filter(x => x.flera).length, kant: u.filter(x => x.kant).length, ejMonoton: u.filter(x => !x.monoton).length,
      medelAbsFelServe: +(u.reduce((a, x) => a + (Math.abs(x.felA) + Math.abs(x.felB)) / 2, 0) / u.length).toFixed(5), maxFel: +Math.max(...e).toFixed(4),
      andelFelOver001: +(e.filter(x => x > 0.01).length / u.length).toFixed(4), medelAbsFelNiva: +(u.reduce((a, x) => a + Math.abs(x.felS), 0) / u.length).toFixed(5) };
  };
  const ut = { exakt: sam('exakt'), avrundat: sam('avrundat') };
  mkdirSync(fil('../../reports/v3/'), { recursive: true });
  writeFileSync(fil('../../reports/v3/03_NUMERICAL_VALIDATION.json'), JSON.stringify(ut, null, 1));
  console.log(JSON.stringify(ut, null, 1));
  process.exit(0);
}
const N = +(process.env.N ?? 2000), SEED = +(process.env.SEED ?? 1), rnd = slump(SEED);
const rader = [];
for (let i = 0; i < N; i++) {
  const bo5 = rnd() < 0.1, sd = rnd() < 0.5 ? 0.035 : 0.04;
  const pA = 0.52 + rnd() * 0.26, pB = 0.52 + rnd() * 0.26;
  const f = fordelningFran(marknaderForm(pA, pB, bo5, sd));
  // Linjen närmast medianen av total games
  let c = 0, linje = 0; for (const [g, p] of Object.entries(f.totalGames).sort((a, b) => a[0] - b[0])) { c += p; if (c >= 0.5) { linje = +g - 0.5; break; } }
  const over = overP(f.totalGames, linje);
  const kor = (pm, po) => {
    const x = inferera({ pm, ankare: { marknad: 'Total Games', utfall: 'Over', linje, p: po }, bo5, sd, S0: 0.63, hemma: 'A', borta: 'B' });
    return { felA: x.pA - pA, felB: x.pB - pB, felS: x.S - (pA + pB) / 2, konv: x.konvergerade, flera: x.antalLosningar > 1, kant: x.kant, monoton: x.monoton };
  };
  const odds = p => Math.max(1.01, Math.round(100 / (p * 1.03)) / 100); // 6 % marginal fördelad lika, två decimaler
  const [pmR] = utanMarginal([odds(f.matchA), odds(1 - f.matchA)]), [poR] = utanMarginal([odds(over), odds(1 - over)]);
  rader.push({ pA, pB, bo5, linje, exakt: kor(f.matchA, over), avrundat: kor(pmR, poR) });
}
writeFileSync(fil(`../../data/experiments/v3-omvand-syntetisk-${SEED}.json`), JSON.stringify(rader));
console.log(`${N} fall klara (seed ${SEED})`);
