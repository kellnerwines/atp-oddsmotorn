// v3 fas 0: fullständiga marknader i alla sparade Kambi-hämtningar och i de prognoser som utvärderas,
// och vilka matcher i underlaget som har avvikande format. → reports/v3/00_DATA_AUDIT.json
// node forskning/v3/datakontroll.mjs
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { kontrolleraMarknad } from '../../lib/v2/marknadskontroll.mjs';

const fil = p => new URL(p, import.meta.url);
const typ = mk => (mk.startsWith('Total games won by') ? 'Spelarens games' : mk.endsWith('first Service Game') ? 'Första servegame'
  : / to win at least one set$/.test(mk) ? 'Vinner minst ett set' : mk);

// 1. Alla hämtningar (data/odds): marknader, utfall och orsaker till uteslutning
const hamt = { filer: 0, matcher: 0, marknader: 0, uteslutna: 0, perTyp: {}, orsaker: {} };
for (const f of readdirSync(fil('../../data/odds/')).filter(f => /^\d{4}-.*\.json$/.test(f))) {
  const d = JSON.parse(readFileSync(fil(`../../data/odds/${f}`))); hamt.filer++;
  for (const m of d.matcher) {
    hamt.matcher++;
    const bo5 = m.marknader.some(x => x.marknad === 'Set Betting' && x.utfall.some(o => o.namn.startsWith('3-')));
    for (const x of m.marknader) {
      const k = kontrolleraMarknad(x, m.hemma, m.borta, bo5), t = typ(x.marknad);
      hamt.marknader++;
      const s = hamt.perTyp[t] ??= { marknader: 0, uteslutna: 0 };
      s.marknader++;
      if (!k.ok) { hamt.uteslutna++; s.uteslutna++; hamt.orsaker[k.orsak] = (hamt.orsaker[k.orsak] ?? 0) + 1; }
    }
  }
}

// 2. Prognoserna som utvärderas (senaste före start per match): hur många jämförda utfall kom från ofullständiga marknader?
// Prognosfilerna sparar bara jämförda utfall, så varje (marknad, linje) grupperas om och kontrolleras mot sina syskon.
const sista = new Map();
for (const f of readdirSync(fil('../../data/prediktioner/')).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(fil(`../../data/prediktioner/${f}`)));
  for (const m of d.matcher) if (m.marknader?.length && m.modell && !m.baraMatchvinnare && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const prog = { matcher: sista.size, utfall: 0, franOfullstandiga: 0, perTyp: {} };
for (const m of sista.values()) {
  const grupper = new Map();
  for (const x of m.marknader) {
    // Handicap grupperas på hemmaspelarens linje (Kambi har både +1,5/−1,5 och −1,5/+1,5 i samma match)
    const nyckel = x.marknad === 'Set Betting' ? x.marknad : x.marknad.includes('Handicap') ? `${x.marknad}|${x.utfall === m.hemma ? x.linje : -x.linje}` : `${x.marknad}|${x.linje}`;
    if (!grupper.has(nyckel)) grupper.set(nyckel, { marknad: x.marknad, utfall: [] });
    grupper.get(nyckel).utfall.push({ namn: x.utfall, linje: x.linje, odds: x.odds });
  }
  for (const g of grupper.values()) {
    const k = kontrolleraMarknad(g, m.hemma, m.borta, m.bo5), t = typ(g.marknad);
    const s = prog.perTyp[t] ??= { utfall: 0, franOfullstandiga: 0 };
    prog.utfall += g.utfall.length; s.utfall += g.utfall.length;
    if (!k.ok) { prog.franOfullstandiga += g.utfall.length; s.franOfullstandiga += g.utfall.length; }
  }
}

// 3. Format i underlaget
const { meta } = JSON.parse(readFileSync(fil('../../data/experiments/v2-underlag.json')));

const ut = { skapad: new Date().toISOString(), hamtningar: hamt, prognoser: prog, underlag: { matcher: meta.matcher, uteslutna: meta.uteslutna } };
mkdirSync(fil('../../reports/v3/'), { recursive: true });
writeFileSync(fil('../../reports/v3/00_DATA_AUDIT.json'), JSON.stringify(ut, null, 1));
console.log(JSON.stringify(ut, null, 1));
