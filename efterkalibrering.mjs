// Skattar vikterna för efterkalibreringen av matchvinnaren (lib/efter.mjs) med samma fönster som backtest.mjs:
// redovisar på det senaste året med vikter från de åtta åren före, och sparar vikter från de senaste åtta åren.
// Körs på måndagar efter backtest.mjs (behöver data/parametrar.json). → data/efterkalibrering.json
import { readFileSync, writeFileSync } from 'node:fs';
import { lasMatcher, lasTurneringar } from './lib/data.mjs';
import { Rating } from './lib/rating.mjs';
import { Efter, VARIABLER, justeraChans, logit } from './lib/efter.mjs';
import { anpassa } from './lib/logistisk.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('./data/parametrar.json')));
const MIN_HISTORIK = 10, AR = 365;
const atpNiva = n => ['atp', '1000', 'gs', 'og'].includes(n);
const matcher = lasMatcher(), turn = lasTurneringar();
const slut = matcher.at(-1).d + 1;
const TEST = [slut - AR, slut], TRIM = [slut - 9 * AR, slut - AR], LIVE = [slut - 8 * AR, slut];

const r = new Rating(param), e = new Efter(), rader = [];
for (const mt of matcher) {
  if (mt.d >= TRIM[0] && !mt.ret && r.spelare.get(mt.a)?.statMatcher >= MIN_HISTORIK && r.spelare.get(mt.b)?.statMatcher >= MIN_HISTORIK) {
    // A är alltid vinnaren i datan: slumpa sida
    const vand = (mt.d * 7 + mt.a.charCodeAt(1) + mt.b.charCodeAt(2)) % 2 === 1;
    const [a, b] = vand ? [mt.b, mt.a] : [mt.a, mt.b];
    const p = r.forutsag(a, b, mt.u, mt.d, mt.bo5).blandad;
    rader.push({ d: mt.d, atp: atpNiva(mt.niva), y: vand ? 0 : 1, p, x: e.varden(a, b, { d: mt.d, tid: mt.t, land: turn[mt.t]?.country_code }) });
  }
  r.uppdatera(mt); e.uppdatera(mt);
}

const i = (x, [a, b]) => x.d >= a && x.d < b;
const X = u => u.map(x => [logit(x.p), ...x.x]), Y = u => u.map(x => x.y);
const ll = (p, y) => -Math.log(Math.max(1e-9, y ? p : 1 - p));
const snitt = (u, f) => +(u.reduce((s, x) => s + ll(f(x), x.y), 0) / u.length).toFixed(4);

const trim = rader.filter(x => i(x, TRIM)), test = rader.filter(x => i(x, TEST));
const wTrim = anpassa(X(trim), Y(trim)), wBas = anpassa(trim.map(x => [logit(x.p)]), Y(trim));
const omkal = x => 1 / (1 + Math.exp(-wBas[0] * logit(x.p)));
const rapport = {};
for (const [namn, u] of [['alla', test], ['atp', test.filter(x => x.atp)], ['challenger', test.filter(x => !x.atp)]])
  rapport[namn] = { n: u.length, fore: snitt(u, x => x.p), omkalibrerad: snitt(u, omkal), efter: snitt(u, x => justeraChans(x.p, x.x, wTrim)) };

const live = rader.filter(x => i(x, LIVE));
const vikter = anpassa(X(live), Y(live));
const datum = d => new Date(d * 864e5).toISOString().slice(0, 10);
const ut = { skattad: new Date().toISOString(), variabler: VARIABLER, vikter: vikter.map(v => +v.toFixed(5)),
  test: { period: [datum(TEST[0]), datum(TEST[1] - 1)], ...rapport }, trimperiod: [datum(LIVE[0]), datum(LIVE[1] - 1)], n: live.length };
writeFileSync(fil('./data/efterkalibrering.json'), JSON.stringify(ut, null, 1));
console.log(`efterkalibrering: testår ${ut.test.period.join(' – ')} logloss ${rapport.alla.fore} → ${rapport.alla.efter} (ATP ${rapport.atp.fore} → ${rapport.atp.efter}, Challenger ${rapport.challenger.fore} → ${rapport.challenger.efter})`);
console.log('vikter:', VARIABLER.map((v, j) => `${v} ${ut.vikter[j]}`).join(', '));
