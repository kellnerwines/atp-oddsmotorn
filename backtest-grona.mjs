// Backtest av definitionerna av gröna spel: spelar upp alla sparade prediktioner (data/prediktioner/ÅÅÅÅ-…json) i
// tidsordning och bokför spel som uppfoljning.mjs hade gjort med varje regel. Bara det som fanns i varje byggd fil
// används (modellens vägda chans och Kambis odds då), så ingen efterhandskunskap – utom själva valet av regel 3,
// som gjordes 14/12 på matcherna före. Spel efter bytet (BYTE, första bygget med regel 3) är därför de enda orörda för regel 3.
// Regel 1: alla utfall ≥ 5 % värde. Regel 2: bästa utfallet per match, odds ≤ 3,5. Regel 3: som 2 men bara set-marknaderna.
// Skriver data/grona-backtest.json (läses av bygg-dashboard.mjs). Påverkar inte data/spel.json.
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { lasAllaMatcher } from './lib/data.mjs';
import { avgor } from './lib/avgor.mjs';
import { GRON } from './lib/marknad.mjs';

const BYTE = '2026-12-14T20:45:00Z';
const fil = p => new URL(p, import.meta.url);
const mapp = fil('./data/prediktioner/');
const filer = readdirSync(mapp).filter(f => /^\d{4}-.*\.json$/.test(f)).sort();
const nyckel = (id, x) => `${id}|${x.marknad}|${x.utfall}|${x.linje ?? ''}`;

const basta = (marknader, tillat) => {
  let b = null;
  for (const x of marknader) if (tillat(x) && x.varde >= GRON.varde && x.odds <= GRON.maxOdds && (!b || x.varde > b.varde)) b = x;
  return b;
};
const REGLER = {
  1: { namn: 'Alla utfall ≥ 5 %', valj: m => m.marknader.filter(x => x.varde >= GRON.varde), perMatch: false },
  2: { namn: 'Ett per match, odds ≤ 3,5', valj: m => [basta(m.marknader, () => true)].filter(Boolean), perMatch: true },
  3: { namn: 'Bara set handicap och antal set', valj: m => [basta(m.marknader, x => GRON.marknader.includes(x.marknad))].filter(Boolean), perMatch: true },
};

const bok = Object.fromEntries(Object.keys(REGLER).map(r => [r, new Map()]));
const senast = new Map(); // nyckel → senast sedda odds före start
for (const f of filer) {
  const pred = JSON.parse(readFileSync(new URL(f, mapp)));
  const t = new Date(pred.oddsHamtade);
  for (const m of pred.matcher) {
    if (new Date(m.start) <= t) continue;
    for (const x of m.marknader) senast.set(nyckel(m.id, x), x.odds);
    if (m.varningar?.length) continue;
    // Utfall där Kambi bara hade ena sidan öppen (Kambis chans 100 %) räknas inte, se jamfor i lib/marknad.mjs
    const ok = { ...m, marknader: m.marknader.filter(x => x.marknadP > 0 && x.marknadP < 1) };
    for (const [r, R] of Object.entries(REGLER)) {
      const B = bok[r];
      if (R.perMatch && [...B.values()].some(s => s.matchId === m.id)) continue;
      for (const x of R.valj(ok)) {
        const k = nyckel(m.id, x);
        if (B.has(k)) continue;
        B.set(k, {
          matchId: m.id, start: m.start, niva: m.niva, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB,
          marknad: x.marknad, utfall: x.utfall, linje: x.linje, odds: x.odds, modellP: x.modellP, marknadP: x.marknadP,
          varde: x.varde, flaggad: pred.oddsHamtade, resultat: null,
        });
      }
    }
  }
}

// Avgör som uppfoljning.mjs (ManTennisData + ATP:s dagliga lottningar)
const matcher = lasAllaMatcher().filter(m => m.ds >= '2026');
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const slutodds = id => {
  const h = existsSync(fil(`./data/oddshistorik/${id}.json`)) && JSON.parse(readFileSync(fil(`./data/oddshistorik/${id}.json`)));
  return h?.slut ? new Map(h.slut.flatMap(mk => mk.utfall.map(u => [nyckel(id, { marknad: mk.marknad, utfall: u.namn, linje: u.linje }), u.odds]))) : null;
};
const ut = {};
for (const [r, B] of Object.entries(bok)) {
  for (const s of B.values()) {
    const k = nyckel(s.matchId, s);
    s.senasteOdds = senast.get(k) ?? s.odds;
    const so = slutodds(s.matchId)?.get(k);
    if (so) s.slutOdds = so;
    if (new Date(s.start) > Date.now() - 3 * 3600e3) continue;
    const d = dag(s.start);
    const mt = matcher.find(m => ((m.a === s.idA && m.b === s.idB) || (m.a === s.idB && m.b === s.idA)) && d - m.d >= -1 && d - m.d <= 16);
    if (mt) s.resultat = avgor(s, mt);
  }
  ut[r] = { namn: REGLER[r].namn, spel: [...B.values()].sort((a, b) => (a.start < b.start ? 1 : -1)) };
}

const sammanfatta = S => {
  const avg = S.filter(s => s.resultat === 'vinst' || s.resultat === 'forlust');
  const v = avg.map(s => (s.resultat === 'vinst' ? s.odds - 1 : -1)), n = v.length;
  const roi = n ? v.reduce((a, b) => a + b, 0) / n : null;
  const se = n > 1 ? Math.sqrt(v.reduce((a, b) => a + (b - roi) ** 2, 0) / (n - 1) / n) : null;
  const medel = f => (n ? avg.reduce((t, s) => t + f(s), 0) / n : null);
  // Oddsrörelse: oddset när spelet blev grönt mot slutoddset (slutodds.mjs), annars senast sedda odds före start
  const clv = S.map(s => s.odds / (s.slutOdds ?? s.senasteOdds) - 1);
  return {
    spel: S.length, avgjorda: n, vinster: avg.filter(s => s.resultat === 'vinst').length,
    netto: n ? +v.reduce((a, b) => a + b, 0).toFixed(2) : null, roi, se, snittOdds: medel(s => s.odds),
    modellVantade: medel(s => s.modellP), kambiVantade: medel(s => s.marknadP),
    oddsrorelse: clv.length ? clv.reduce((a, b) => a + b, 0) / clv.length : null,
  };
};
const perioder = [['alla', () => true], ['fore', s => s.flaggad < BYTE], ['efter', s => s.flaggad >= BYTE]];
for (const R of Object.values(ut)) R.sammanfattning = Object.fromEntries(perioder.map(([p, f]) => [p, sammanfatta(R.spel.filter(f))]));

const resultat = { byggd: new Date().toISOString(), byte: BYTE, forsta: filer[0]?.slice(0, 10), sista: filer.at(-1)?.slice(0, 10), filer: filer.length, regler: ut };
writeFileSync(fil('./data/grona-backtest.json'), JSON.stringify(resultat));
const pc = x => (x == null ? '–' : `${x >= 0 ? '+' : ''}${(x * 100).toFixed(1)} %`);
for (const [r, R] of Object.entries(ut)) {
  console.log(`Regel ${r} (${R.namn}):`);
  for (const [p] of perioder) {
    const s = R.sammanfattning[p];
    console.log(`  ${p.padEnd(7)} ${s.spel} spel, ${s.avgjorda} avgjorda, träff ${s.avgjorda ? (100 * s.vinster / s.avgjorda).toFixed(1) : '–'} % (modell ${pc(s.modellVantade)}, Kambi ${pc(s.kambiVantade)}), snittodds ${s.snittOdds?.toFixed(2) ?? '–'}, netto ${s.netto ?? '–'}, ROI ${pc(s.roi)} ± ${s.se == null ? '–' : (s.se * 100).toFixed(1)}, oddsrörelse ${pc(s.oddsrorelse)}`);
  }
}
