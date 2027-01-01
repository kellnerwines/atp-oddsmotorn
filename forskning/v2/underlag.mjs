// Modell v2, steg 1: en tidsriktig genomgång av alla matcher som sparar det varianterna behöver per match.
// Inget här påverkar produktionen. → data/experiments/v2-underlag.json
//
// Tidsriktighet:
//  - Resultat (Elo, efterkalibreringens vila/matcher/inbördes) finns direkt, som dagens lottnings-PDF:er.
//  - Serve-/returstatistik blir tillgänglig FORD dagar efter turneringens startdag (standard 7, ungefär som
//    ManTennisData). Det gäller ratingen, turneringshastigheten och spelarvariansen.
//  - Efterkalibreringens vikter skattas om vid varje årsskifte på de åtta åren före, som efterkalibrering.mjs.
//  - Ratingparametrarna (H, k, m, w) är dagens live-parametrar, trimmade på 2018–2026. De är gemensamma för alla
//    varianter, så jämförelsen mellan varianterna påverkas inte, men M0:s nivå kan vara något för optimistisk.
//
// Per match sparas: grundmodellens servechanser (pA, pB), egen matchchans efter efterkalibrering, summor för
// turneringshastigheten (tidigare upplagor och pågående upplaga), summor för spelarvariansen, hållna servegames mot
// förväntat (lib/v2/klutch.mjs), och utfallet.
// FORD=7 FRAN=2021 node forskning/v2/underlag.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { lasMatcher, lasTurneringar } from '../../lib/data.mjs';
import { Rating } from '../../lib/rating.mjs';
import { Efter, justeraChans, logit } from '../../lib/efter.mjs';
import { anpassa } from '../../lib/logistisk.mjs';
import { Klutch } from '../../lib/v2/klutch.mjs';
import { likelihood } from '../../lib/v2/live.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('../../data/parametrar.json')));
const FORD = +(process.env.FORD ?? 7), FRAN = +(process.env.FRAN ?? 2021), MIN_HISTORIK = 10;
const HALV = [180, 365, 730];
const ar = d => new Date(d * 864e5).getUTCFullYear();
const atpNiva = n => ['atp', '1000', 'gs', 'og'].includes(n);

const matcher = lasMatcher(), turn = lasTurneringar();
const r = new Rating(param), e = new Efter(), kl = new Klutch(+(process.env.KL_H ?? 365));

// Turneringshastighet: summor per upplaga (turneringens id) och per stabil nyckel (ATP:s turneringskod + underlag)
const upplagor = new Map(); // nyckel → Map(id → {res, pts, d})
const nyckel = mt => `${mt.t.split('-')[1]}|${mt.u}`;
const lagg = (mt, res, pts) => {
  let m = upplagor.get(nyckel(mt));
  if (!m) upplagor.set(nyckel(mt), m = new Map());
  const x = m.get(mt.t) ?? { res: 0, pts: 0, d: mt.d };
  x.res += res; x.pts += pts; m.set(mt.t, x);
};
// Pågående upplaga, om statistiken fanns direkt (hypotetiskt): nollställs inte, läses bara för samma id
const direkt = new Map();

// Spelarvarians: per spelare och halveringstid, decay-summor av (r² − slumpvarians) och vikt
const vari = new Map(); // id → {t, s: [..per H], w: [..per H]}
const tour = { t: 0, s: HALV.map(() => 0), w: HALV.map(() => 0) };
const decay = (acc, d) => { if (acc.t !== d) { HALV.forEach((H, i) => { const f = 0.5 ** ((d - acc.t) / H); acc.s[i] *= f; acc.w[i] *= f; }); acc.t = d; } return acc; };
const vacc = id => { let v = vari.get(id); if (!v) vari.set(id, v = { t: 0, s: HALV.map(() => 0), w: HALV.map(() => 0) }); return v; };
const vlagg = (id, d, res, svpt, pExp) => {
  const x = (res / svpt) ** 2 - pExp * (1 - pExp) / svpt;
  for (const acc of [decay(vacc(id), d), decay(tour, d)]) HALV.forEach((_, i) => { acc.s[i] += x; acc.w[i] += 1; });
};
const vlas = (id, d) => { const v = vari.get(id); if (!v) return null; decay(v, d); return { s: v.s.map(x => +x.toFixed(6)), w: v.w.map(x => +x.toFixed(3)) }; };

// Statistik som väntar på att publiceras
const ko = [];
const publicera = ({ mt, resA, resB, pAexp, pBexp }) => {
  // Ratingen: hela uppdateringen, men Elo och räknare återställs (de uppdaterades redan när resultatet kom)
  const spar = [mt.a, mt.b].map(id => { const s = r.spelare.get(id); return s && { id, elo: structuredClone(s.elo), matcher: s.matcher, senast: s.senast }; });
  r.uppdatera(mt);
  for (const x of spar) if (x) Object.assign(r.spelare.get(x.id), { elo: x.elo, matcher: x.matcher, senast: x.senast });
  lagg(mt, resA + resB, mt.sA.svpt + mt.sB.svpt);
  vlagg(mt.a, mt.d, resA, mt.sA.svpt, pAexp);
  vlagg(mt.b, mt.d, resB, mt.sB.svpt, pBexp);
  kl.lagg(mt);
};

// Efterkalibrering: rader för skattning, vikter per år
const efterRader = [];
let vikter = null, viktAr = null;

// Standardformat: varje set 6–0…6–4, 7–5 eller 7–6, och vinnaren har 2 (3) set
const standard = mt => {
  const mal = mt.bo5 ? 3 : 2;
  if (!mt.set.length || mt.set.some(([a, b]) => !((Math.max(a, b) === 6 && Math.abs(a - b) >= 2) || (Math.max(a, b) === 7 && Math.min(a, b) >= 5)))) return false;
  const sa = mt.set.filter(([a, b]) => a > b).length, sb = mt.set.length - sa;
  return sa === mal && sb < mal;
};

// Aktuell turneringshastighet ur setresultat (v3): log-likelihood över γ per färdigspelad match, per upplaga.
// En match får bara använda matcher från tidigare omgångar i samma upplaga (resultaten finns i lottnings-PDF:en).
const liveUpp = new Map(); // upplagans id → [{ r, L }]
const liveSumma = mt => {
  const u = (liveUpp.get(mt.t) ?? []).filter(x => x.r < mt.r);
  if (!u.length) return { n: 0, L: null };
  return { n: u.length, L: u[0].L.map((_, i) => +u.reduce((s, x) => s + x.L[i], 0).toFixed(3)) };
};

const ut = [];
let uteslutna = { ret: 0, format: 0, historik: 0 };
for (const mt of matcher) {
  while (ko.length && ko[0].mt.d + FORD <= mt.d) publicera(ko.shift());
  const Y = ar(mt.d);
  if (Y >= FRAN && viktAr !== Y) {
    const tr = efterRader.filter(x => ar(x.d) >= Y - 8 && ar(x.d) < Y);
    vikter = anpassa(tr.map(x => [logit(x.p), ...x.x]), tr.map(x => x.y)); viktAr = Y;
  }
  const A = r.spelare.get(mt.a), B = r.spelare.get(mt.b);
  const nog = A?.statMatcher >= MIN_HISTORIK && B?.statMatcher >= MIN_HISTORIK;
  const info = { d: mt.d, tid: mt.t, land: turn[mt.t]?.country_code };
  // A är alltid vinnaren i datan: slumpa sida för efterkalibreringens skattning, som efterkalibrering.mjs
  if (nog && !mt.ret) {
    const vand = (mt.d * 7 + mt.a.charCodeAt(1) + mt.b.charCodeAt(2)) % 2 === 1;
    const [a, b] = vand ? [mt.b, mt.a] : [mt.a, mt.b];
    efterRader.push({ d: mt.d, y: vand ? 0 : 1, p: r.forutsag(a, b, mt.u, mt.d, mt.bo5).blandad, x: e.varden(a, b, info) });
  }
  let rad = null;
  if (Y >= FRAN) {
    if (mt.ret) uteslutna.ret++;
    else if (!standard(mt)) uteslutna.format++;
    else if (!nog) uteslutna.historik++;
    else {
      const f = r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5);
      const chans = justeraChans(f.blandad, e.varden(mt.a, mt.b, info), vikter);
      const tidigare = [...(upplagor.get(nyckel(mt))?.entries() ?? [])].filter(([id]) => id !== mt.t).sort((x, y) => y[1].d - x[1].d).slice(0, 5)
        .map(([id, x]) => [id, +x.res.toFixed(2), x.pts]);
      const dir = direkt.get(mt.t) ?? { res: 0, pts: 0 };
      const tb = mt.set.some(([a, b]) => a + b === 13);
      ut.push(rad = {
        ar: Y, d: mt.d, t: mt.t, namn: turn[mt.t]?.name, u: mt.u, niva: mt.niva, atp: atpNiva(mt.niva), bo5: mt.bo5, runda: mt.r,
        a: mt.a, b: mt.b, pA: +f.pA.toFixed(5), pB: +f.pB.toFixed(5), blandad: +f.blandad.toFixed(5), chans: +chans.toFixed(5),
        snitt: +r.tourSnitt(mt.u, mt.d).toFixed(5),
        hast: { tidigare, direkt: [+dir.res.toFixed(2), dir.pts] },
        kl: kl.las(mt.a, mt.b, mt.d), live: liveSumma(mt),
        varA: vlas(mt.a, mt.d), varB: vlas(mt.b, mt.d), varTour: { s: tour.s.map(x => +x.toFixed(4)), w: tour.w.map(x => +x.toFixed(2)) },
        utfall: { set: mt.set, games: mt.ga + mt.gb, antalSet: mt.set.length, tb, setRes: `${mt.set.filter(([a, b]) => a > b).length}-${mt.set.filter(([a, b]) => a < b).length}` },
      });
    }
  }
  // Matchens egen setsekvens läggs till upplagan (med servechanserna före matchen) för senare omgångar
  if (Y >= FRAN && !mt.ret && standard(mt)) {
    const f = r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5);
    const L = likelihood(f.pA, f.pB, mt.set, atpNiva(mt.niva) ? 0.035 : 0.04);
    if (!liveUpp.has(mt.t)) liveUpp.set(mt.t, []);
    liveUpp.get(mt.t).push({ r: mt.r, L });
  }
  // Statistik: förväntan räknas nu, med ratingen före matchen, men läggs in först när den publiceras
  if (mt.sA && mt.sB) {
    const { pA, pB } = r.poangchanser(mt.a, mt.b, mt.u, mt.d);
    if (rad) rad.serveRes = +((mt.sA.svptW - pA * mt.sA.svpt + mt.sB.svptW - pB * mt.sB.svpt) / (mt.sA.svpt + mt.sB.svpt)).toFixed(5); // bara för diagnos
    const post = { mt, resA: mt.sA.svptW - pA * mt.sA.svpt, resB: mt.sB.svptW - pB * mt.sB.svpt, pAexp: pA, pBexp: pB };
    const dir = direkt.get(mt.t) ?? { res: 0, pts: 0 };
    dir.res += post.resA + post.resB; dir.pts += mt.sA.svpt + mt.sB.svpt; direkt.set(mt.t, dir);
    r.uppdatera({ ...mt, sA: null, sB: null }); // Elo direkt
    if (FORD === 0) publicera(post); else ko.push(post);
  } else r.uppdatera(mt);
  e.uppdatera(mt);
}
mkdirSync(fil('../../data/experiments/'), { recursive: true });
const meta = { skapad: new Date().toISOString(), ford: FORD, fran: FRAN, halv: HALV, param, matcher: ut.length, uteslutna,
  perAr: Object.fromEntries([...new Set(ut.map(x => x.ar))].map(y => [y, ut.filter(x => x.ar === y).length])) };
writeFileSync(fil(`../../data/experiments/v2-underlag${FORD === 7 ? '' : '-ford' + FORD}.json`), JSON.stringify({ meta, matcher: ut }));
console.log(JSON.stringify(meta));
