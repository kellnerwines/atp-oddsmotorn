// v3 experiment 3: omvänd marknadsmodell på de sparade Kambi-prognoserna.
// Servechanserna sätts så att poängmodellen återger Kambis matchchans och en andra Kambi-marknad; övriga marknader
// räknas sedan ur fördelningen och jämförs med Kambi och utfallen. Ankarmarknadens familj räknas inte som oberoende.
// Bara fullständiga marknader (lib/v2/marknadskontroll.mjs). Senaste prognosen före start per match.
// Varje match väger lika: per match och familj tas medel över marknaderna (flerutfallsmarknader som en observation).
// node forskning/v3/omvand-marknad.mjs → reports/v3/03_REVERSE_MARKET.json, 03_IMPLIED_SERVE_PROBABILITIES.csv
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { lasAllaMatcher, lasMatcher } from '../../lib/data.mjs';
import { avgor } from '../../lib/avgor.mjs';
import { modellP } from '../../lib/marknad.mjs';
import { marknaderForm, justera } from '../../lib/modell.mjs';
import { kontrolleraMarknad, grupperaPrognos, utanMarginal } from '../../lib/v2/marknadskontroll.mjs';
import { inferera, fordelningFran } from '../../lib/v2/omvand.mjs';
import { SD0 } from '../../lib/v2/varianter.mjs';
import { bootstrap } from '../../lib/v2/matt.mjs';

const fil = p => new URL(p, import.meta.url);
const lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
const dag = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10)) / 864e5;
const FAM = mk => (mk.startsWith('Total games won by') ? 'Spelarens games' : mk);
const FAMILJER = ['Total Sets', 'Set Handicap', 'Set Betting', 'Total Games', 'Game Handicap', 'Total Games - Set 1', 'Spelarens games'];
const SETFAM = ['Total Sets', 'Set Handicap', 'Set Betting'], GAMESFAM = ['Total Games', 'Game Handicap', 'Total Games - Set 1', 'Spelarens games'];

const sista = new Map();
for (const f of readdirSync(fil('../../data/prediktioner/')).filter(f => /^\d{4}-.*\.json$/.test(f)).sort()) {
  const d = JSON.parse(readFileSync(fil(`../../data/prediktioner/${f}`)));
  for (const m of d.matcher) if (m.marknader?.length && m.modell && !m.baraMatchvinnare && new Date(d.oddsHamtade) < new Date(m.start)) sista.set(m.id, m);
}
const resultat = lasAllaMatcher().filter(m => m.ds >= '2026');
const statistik = lasMatcher().filter(m => m.ds >= '2026' && m.sA && m.sB);
const hitta = (lista, m) => { const d = dag(m.start); return lista.find(x => ((x.a === m.idA && x.b === m.idB) || (x.a === m.idB && x.b === m.idA)) && d - x.d >= -1 && d - x.d <= 16); };

// Varianter: hur servechanserna sätts. Ankare: [familj, marginalmetod, lambda]
const VARIANTER = {
  M0: { typ: 'egen' }, M1A: { typ: 'ankare', vikt: 1 }, M1B: { typ: 'ankare', vikt: 0.9 }, M1C: { typ: 'ankare', vikt: 0.8 }, M1D: { typ: 'ankare', vikt: 0.5 },
  R1: { typ: 'omvand', fam: 'Total Games' }, R2: { typ: 'omvand', fam: 'Total Games - Set 1' },
  R3: { typ: 'omvand', fam: 'Total Sets' }, R4: { typ: 'omvand', fam: 'Game Handicap' },
  R5_l0_25: { typ: 'omvand', fam: 'Total Games', lambda: 0.25 }, R5_l1: { typ: 'omvand', fam: 'Total Games', lambda: 1 }, R5_l4: { typ: 'omvand', fam: 'Total Games', lambda: 4 },
  R1_additiv: { typ: 'omvand', fam: 'Total Games', metod: 'additiv' }, R1_potens: { typ: 'omvand', fam: 'Total Games', metod: 'potens' },
};
const ANKARFAM = { 'Total Games': GAMESFAM, 'Total Games - Set 1': GAMESFAM, 'Game Handicap': GAMESFAM, 'Total Sets': SETFAM };

const obs = [], serve = [], diag = { matcher: 0, utanResultat: 0, utanMatchodds: 0, ofullstandiga: 0, losningar: {} };
for (const m of [...sista.values()].sort((a, b) => a.start.localeCompare(b.start))) {
  const r = hitta(resultat, m);
  if (!r || r.ret || !r.set?.length) { diag.utanResultat++; continue; }
  const grupper = grupperaPrognos(m).filter(g => { const k = kontrolleraMarknad(g, m.hemma, m.borta, m.bo5); if (!k.ok) diag.ofullstandiga++; return k.ok; });
  const kambiP = (g, metod = 'proportionell') => { const p = utanMarginal(g.utfall.map(o => o.odds), metod); return g.utfall.map((o, i) => ({ ...o, p: p[i] })); };
  const mo = grupper.find(g => g.marknad === 'Match Odds');
  if (!mo) { diag.utanMatchodds++; continue; }
  diag.matcher++;
  const sd = m.niva === 'Challenger' ? SD0.challenger : SD0.atp, S0 = (m.modell.pA + m.modell.pB) / 2;
  const pmFor = metod => kambiP(mo, metod).find(o => o.namn === m.hemma).p;
  const egen = m.modell.efter ?? m.modell.blandad;
  // Ankarmarknaden: linjen närmast 50 % i familjen, sett från hemmaspelaren (handicap) eller Over
  const ankareFor = (fam, metod) => {
    const kand = grupper.filter(g => g.marknad === fam).map(g => {
      const u = kambiP(g, metod), o = u.find(x => x.namn === 'Over' || x.namn === m.hemma);
      return o && { marknad: fam, utfall: o.namn, linje: o.linje, p: o.p };
    }).filter(Boolean);
    return kand.length ? kand.reduce((a, x) => (Math.abs(x.p - 0.5) < Math.abs(a.p - 0.5) ? x : a)) : null;
  };
  const sett = {};
  for (const [namn, v] of Object.entries(VARIANTER)) {
    if (v.typ === 'egen') { const [pA, pB] = justera(m.modell.pA, m.modell.pB, egen, m.bo5, sd); sett[namn] = { pA, pB }; }
    else if (v.typ === 'ankare') { const [pA, pB] = justera(m.modell.pA, m.modell.pB, sig(v.vikt * lg(pmFor()) + (1 - v.vikt) * lg(egen)), m.bo5, sd); sett[namn] = { pA, pB }; }
    else {
      const ank = ankareFor(v.fam, v.metod);
      if (!ank) continue;
      const x = inferera({ pm: pmFor(v.metod), ankare: ank, bo5: m.bo5, sd, S0, hemma: m.hemma, borta: m.borta, lambda: v.lambda ?? 0 });
      sett[namn] = { pA: x.pA, pB: x.pB, f: x.f, inf: x, ankare: ank };
      const d = diag.losningar[namn] ??= { forsok: 0, konvergerade: 0, unika: 0, flera: 0, kant: 0, ejMonoton: 0 };
      d.forsok++; d.konvergerade += x.konvergerade; d.unika += x.unik; d.flera += x.antalLosningar > 1; d.kant += x.kant; d.ejMonoton += !x.monoton;
    }
  }
  // Utvärdering per familj: medel över marknader i matchen
  const hemmaVann = r.a === m.idA;
  for (const [namn, s] of Object.entries(sett)) {
    const f = s.f ?? fordelningFran(marknaderForm(s.pA, s.pB, m.bo5, sd));
    for (const fam of FAMILJER) {
      const mk = grupper.filter(g => FAM(g.marknad) === fam);
      const v = [];
      for (const g of mk) {
        const u = kambiP(g);
        const vinnare = u.filter(o => avgor({ marknad: g.marknad, utfall: o.namn, linje: o.linje, hemma: m.hemma, borta: m.borta, idA: m.idA, idB: m.idB }, r) === 'vinst');
        if (vinnare.length !== 1) continue; // push eller kan inte avgöras
        const o = vinnare[0], p = modellP(f, m.hemma, m.borta, g.marknad, o.namn, o.linje);
        if (p == null) continue;
        v.push([-Math.log(Math.min(1 - 1e-6, Math.max(1e-6, p))), -Math.log(o.p)]);
      }
      if (!v.length) continue;
      const mod = v.reduce((a, x) => a + x[0], 0) / v.length, kam = v.reduce((a, x) => a + x[1], 0) / v.length;
      obs.push({ id: m.id, d: dag(m.start), modell: namn, fam, oberoende: !(VARIANTER[namn].fam && ANKARFAM[VARIANTER[namn].fam].includes(fam)), ll: mod, kambi: kam, diff: mod - kam, n: v.length });
    }
  }
  // Servenivå: egen, omvänd (R1) och faktisk (poolad andel vunna servepoäng i matchen, när statistiken finns)
  const st = hitta(statistik, m);
  const rad = { id: m.id, start: m.start, niva: m.niva, hemma: m.hemma, borta: m.borta, egenS: +S0.toFixed(4), egenPA: +m.modell.pA.toFixed(4), egenPB: +m.modell.pB.toFixed(4), kambiMatch: +pmFor().toFixed(4) };
  for (const k of ['R1', 'R2', 'R3', 'R4']) if (sett[k]) Object.assign(rad, { [`${k}_S`]: +sett[k].inf.S.toFixed(4), [`${k}_pA`]: +sett[k].pA.toFixed(4), [`${k}_pB`]: +sett[k].pB.toFixed(4), [`${k}_unik`]: sett[k].inf.unik, [`${k}_kant`]: sett[k].inf.kant });
  if (st) {
    const [sH, sB] = st.a === m.idA ? [st.sA, st.sB] : [st.sB, st.sA];
    Object.assign(rad, { faktiskS: +((sH.svptW + sB.svptW) / (sH.svpt + sB.svpt)).toFixed(4), faktiskPA: +(sH.svptW / sH.svpt).toFixed(4), faktiskPB: +(sB.svptW / sB.svpt).toFixed(4), poang: sH.svpt + sB.svpt });
  }
  serve.push(rad);
}

// Sammanställning: mot Kambi, och mot M1A på samma matcher
const sammanfatta = (u, fran) => ({ matcher: u.length, diff: bootstrap(u.map(x => x.d), null, 10000, fran) });
const ut = { skapad: new Date().toISOString(), diag, familjer: FAMILJER, varianter: VARIANTER, resultat: {} };
for (const namn of Object.keys(VARIANTER)) {
  ut.resultat[namn] = {};
  for (const fam of FAMILJER) {
    const u = obs.filter(o => o.modell === namn && o.fam === fam);
    if (!u.length) continue;
    const bas = new Map(obs.filter(o => o.modell === 'M1A' && o.fam === fam).map(o => [o.id, o]));
    const par = u.filter(o => bas.has(o.id));
    ut.resultat[namn][fam] = {
      oberoende: u[0].oberoende, kambiLL: +(u.reduce((a, o) => a + o.kambi, 0) / u.length).toFixed(5), modellLL: +(u.reduce((a, o) => a + o.ll, 0) / u.length).toFixed(5),
      motKambi: sammanfatta(u.map(o => ({ d: o.diff })), 7), motM1A: sammanfatta(par.map(o => ({ d: o.ll - bas.get(o.id).ll })), 9),
    };
  }
}
// Servenivå mot faktisk: bias och medelabsolutfel, viktat lika per match (en match är en brusig observation)
const medS = serve.filter(x => x.faktiskS != null && x.R1_S != null);
const fel = k => { const e = medS.map(x => x[k] - x.faktiskS); return { bias: +(e.reduce((a, b) => a + b, 0) / e.length).toFixed(4), mae: +(e.reduce((a, b) => a + Math.abs(b), 0) / e.length).toFixed(4) }; };
ut.servenivaMotFaktisk = { matcher: medS.length, egen: fel('egenS'), R1: fel('R1_S'), ...(medS.every(x => x.R3_S != null) ? {} : {}), R3: (() => { const u = medS.filter(x => x.R3_S != null); const e = u.map(x => x.R3_S - x.faktiskS); return { matcher: u.length, bias: +(e.reduce((a, b) => a + b, 0) / e.length).toFixed(4), mae: +(e.reduce((a, b) => a + Math.abs(b), 0) / e.length).toFixed(4) }; })() };
ut.skillnadEgenMotR1 = (() => { const u = serve.filter(x => x.R1_S != null), e = u.map(x => x.R1_S - x.egenS); return { matcher: u.length, medel: +(e.reduce((a, b) => a + b, 0) / e.length).toFixed(4), absMedel: +(e.reduce((a, b) => a + Math.abs(b), 0) / e.length).toFixed(4) }; })();

mkdirSync(fil('../../reports/v3/'), { recursive: true });
writeFileSync(fil('../../reports/v3/03_REVERSE_MARKET.json'), JSON.stringify(ut, null, 1));
writeFileSync(fil('../../data/experiments/v3-omvand-obs.json'), JSON.stringify(obs)); // per match och familj, för multipel.mjs
const kol = [...new Set(serve.flatMap(Object.keys))];
writeFileSync(fil('../../reports/v3/03_IMPLIED_SERVE_PROBABILITIES.csv'), [kol.join(','), ...serve.map(x => kol.map(k => (x[k] == null ? '' : String(x[k]).replace(/,/g, ' '))).join(','))].join('\n') + '\n');
const f4 = x => (x >= 0 ? '+' : '') + x.toFixed(4);
console.log(JSON.stringify(diag));
for (const [namn, v] of Object.entries(ut.resultat)) console.log(namn.padEnd(11), Object.entries(v).map(([fam, x]) => `${fam}${x.oberoende ? '' : '*'} ${f4(x.motKambi.diff.medel)} [${f4(x.motKambi.diff.ki95[0])},${f4(x.motKambi.diff.ki95[1])}] vsM1A ${f4(x.motM1A.diff.medel)}`).join(' | '));
console.log('servenivå mot faktisk:', JSON.stringify(ut.servenivaMotFaktisk), 'R1 − egen:', JSON.stringify(ut.skillnadEgenMotR1));
