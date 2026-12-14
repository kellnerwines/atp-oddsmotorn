// Experiment (påverkar inte modellen): går igenom alla matcher i datumordning och sparar för varje match
// dagens modells prediktion och ett antal kandidat-features, allt räknat på det som var känt före matchen.
// → forskning/ut/features.json (en rad per match från 2014, A/B slumpade så att A inte alltid är vinnaren)
// Kör: node forskning/features.mjs
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { lasAllaMatcher, lasTurneringar } from '../lib/data.mjs';
import { lasCsv } from '../lib/csv.mjs';
import { Rating } from '../lib/rating.mjs';
import { REGION } from './region.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('../data/parametrar.json')));
const FRAN = '20140101', MIN_HISTORIK = 10;

const matcher = lasAllaMatcher();
const turn = lasTurneringar();
const spelarinfo = Object.fromEntries(lasCsv(fil('../data/raw/players.csv').pathname).map(p => [p.code, p]));
const fodd = id => { const b = spelarinfo[id]?.birth_date; return b ? Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8)) / 864e5 : null; };
const vanster = id => { const h = spelarinfo[id]?.handedness; return h === 'Left-Handed' ? 1 : h === 'Right-Handed' ? 0 : null; };
const langd = id => { const h = +spelarinfo[id]?.height; return h > 150 && h < 230 ? h : null; };
const nation = id => spelarinfo[id]?.citizenship || null;

// --- Elo-varianter (egna instanser, oberoende av Rating)
// typ: 'std' (som i dag), 'niva' (K efter turneringsnivå), 'mov' (K skalas med gamemarginal)
class Elo {
  constructor({ c = 250, o = 5, s = 0.4, typ = 'std', start = () => 1500 }) { Object.assign(this, { c, o, s, typ, start }); this.r = new Map(); }
  get(id, k) { return this.r.get(id)?.[k] ?? null; }
  p(a, b, k) { const ra = this.get(a, k)?.r ?? 1500, rb = this.get(b, k)?.r ?? 1500; return 1 / (1 + 10 ** ((rb - ra) / 400)); }
  upd(mt, nycklar) {
    for (const k of nycklar) {
      const sp = id => { let x = this.r.get(id); if (!x) this.r.set(id, x = {}); return (x[k] ??= { r: this.start(mt), n: 0 }); };
      const ea = sp(mt.a), eb = sp(mt.b);
      const e = 1 / (1 + 10 ** ((eb.r - ea.r) / 400));
      let skala = mt.ret ? 0.5 : 1;
      if (this.typ === 'niva') skala *= mt.r <= 2 ? 0.8 : mt.niva === 'ch' ? 0.9 : mt.niva === 'gs' ? 1.1 : 1;
      if (this.typ === 'mov' && !mt.ret && mt.ga != null) {
        const andel = mt.ga / (mt.ga + mt.gb); // vinnarens andel av games, typiskt 0,52–0,75
        skala *= Math.max(0.4, Math.min(1.8, (andel - 0.5) / 0.13));
      }
      ea.r += skala * this.c / (ea.n + this.o) ** this.s * (1 - e);
      eb.r -= skala * this.c / (eb.n + this.o) ** this.s * (1 - e);
      ea.n++; eb.n++;
    }
  }
}
// Startnivå efter var spelaren dyker upp första gången: kval till Challenger lägre än ATP-huvudlottning
const startNiva = mt => (mt.niva === 'ch' ? (mt.r <= 2 ? 1380 : 1420) : mt.r <= 2 ? 1450 : 1500);
const eloStd = new Elo({}), eloNiva = new Elo({ typ: 'niva' }), eloMov = new Elo({ typ: 'mov' }), eloStart = new Elo({ start: startNiva });
const eloSnabb = new Elo({ c: 300, s: 0.35 });

// --- Spelarhistorik för schema, form m.m.
const hist = new Map();
const H = id => { let h = hist.get(id); if (!h) hist.set(id, h = { turneringar: [], senast: null, matcher: 0, resid: [], ret: null, h2h: {} }); return h; };

// --- Bana: serve-poäng och ess per servegame per turnering (ort), över tidigare upplagor
const bana = new Map(); // nyckel: ort|underlag → {w, n, t}
const banaNyckel = t => `${(t.location || t.name || '').toLowerCase()}|${t.surface}|${t.indoor_outdoor}`;
const ytsnitt = {};

const r = new Rating(param);
const ut = [];
const dagAv = ds => Date.UTC(+ds.slice(0, 4), +ds.slice(4, 6) - 1, +ds.slice(6, 8)) / 864e5;

for (const mt of matcher) {
  const t = turn[mt.t] ?? {};
  const A = r.spelare.get(mt.a), B = r.spelare.get(mt.b);
  // Matcher på ATP-nivå (huvudlottning) sparas även med tunt underlag, för jämförelsen mot historiska odds (tunn: 1)
  const tunn = !(A?.statMatcher >= MIN_HISTORIK && B?.statMatcher >= MIN_HISTORIK);
  if (mt.ds >= FRAN && !mt.ret && (!tunn || (A && B && ['atp', '1000', 'gs', 'og'].includes(mt.niva) && mt.r > 2))) {
    const f = r.forutsag(mt.a, mt.b, mt.u, mt.d, mt.bo5);
    const vand = (mt.d * 7 + mt.a.charCodeAt(1) + mt.b.charCodeAt(2)) % 2 === 1;
    const [a, b] = vand ? [mt.b, mt.a] : [mt.a, mt.b];
    const ha = H(a), hb = H(b);
    const land = t.country_code;
    const sida = id => {
      const h = H(id), sen = h.turneringar.at(-1), samma = sen?.t === mt.t ? sen : null;
      const tidigare = h.turneringar.filter(x => x.t !== mt.t);
      const forra = tidigare.at(-1);
      const fd = fodd(id);
      return {
        vila: forra ? Math.min(365, mt.d - forra.d) : 365,             // dagar sedan förra turneringens start
        matcher30: h.turneringar.filter(x => mt.d - x.d <= 30 && x.t !== mt.t).reduce((s, x) => s + x.m, 0),
        iTurn: samma?.m ?? 0, minTurn: samma?.min ?? 0, minForra: samma?.minForra ?? 0, setForra: samma?.setForra ?? 0,
        kval: samma?.kval && mt.r > 2 ? 1 : 0,
        resa: forra && mt.d - forra.d <= 10 && REGION[forra.land] && REGION[land] && REGION[forra.land] !== REGION[land] ? 1 : 0,
        alder: fd ? (mt.d - fd) / 365.25 : null, erf: Math.log1p(h.matcher), hemma: nation(id) && nation(id) === land ? 1 : 0,
        vanster: vanster(id), langd: langd(id),
        form: h.resid.length ? h.resid.slice(-10).reduce((s, x) => s + x, 0) / 10 : 0,
        retNyss: h.ret != null && mt.d - h.ret <= 30 ? 1 : 0,
        eloStd: eloStd.get(id, 'alla')?.r ?? 1500, eloYta: eloStd.get(id, mt.u)?.r ?? 1500, nYta: eloStd.get(id, mt.u)?.n ?? 0,
        sv: r.rel(id, 'sv', mt.u, mt.d), rt: r.rel(id, 'rt', mt.u, mt.d),
      };
    };
    const sa = sida(a), sb = sida(b);
    const bk = bana.get(banaNyckel(t)), ys = ytsnitt[mt.u];
    const fart = bk && bk.n > 2000 && ys ? bk.w / bk.n - ys.w / ys.n : 0;
    const h2h = (ha.h2h[b] ?? 0) - (hb.h2h[a] ?? 0);
    const pp = x => (vand ? 1 - x : x);
    ut.push({
      ds: mt.ds, d: mt.d, niva: mt.niva, kval: mt.r <= 2 ? 1 : 0, u: mt.u, bo5: mt.bo5, t: mt.t, a, b, y: vand ? 0 : 1,
      daglig: mt.daglig ? 1 : 0, tunn: tunn ? 1 : 0, nStat: [r.spelare.get(a)?.statMatcher ?? 0, r.spelare.get(b)?.statMatcher ?? 0],
      nYta: [eloStd.get(a, mt.u)?.n ?? 0, eloStd.get(b, mt.u)?.n ?? 0],
      base: pp(f.blandad), poang: pp(f.poang), elo: pp(f.elo), pA: vand ? f.pB : f.pA, pB: vand ? f.pA : f.pB,
      eloNiva: eloNiva.p(a, b, 'alla'), eloMov: eloMov.p(a, b, 'alla'), eloStart: eloStart.p(a, b, 'alla'), eloSnabb: eloSnabb.p(a, b, 'alla'),
      eloMovYta: eloMov.p(a, b, mt.u), eloStartYta: eloStart.p(a, b, mt.u),
      fart, h2h, A: sa, B: sb,
      set: vand ? mt.set.map(([x, y]) => [y, x]) : mt.set, ga: vand ? mt.gb : mt.ga, gb: vand ? mt.ga : mt.gb, min: mt.min,
    });
  }
  // --- uppdatera allt efter matchen
  const e0 = eloStd.p(mt.a, mt.b, 'alla');
  eloStd.upd(mt, ['alla', mt.u]); eloNiva.upd(mt, ['alla']); eloMov.upd(mt, ['alla', mt.u]); eloStart.upd(mt, ['alla', mt.u]); eloSnabb.upd(mt, ['alla']);
  for (const [id, vann] of [[mt.a, 1], [mt.b, 0]]) {
    const h = H(id);
    let x = h.turneringar.at(-1);
    if (x?.t !== mt.t) h.turneringar.push(x = { t: mt.t, d: mt.d, land: t.country_code, m: 0, min: 0, kval: false });
    x.m++; x.min += mt.min ?? 0; x.minForra = mt.min ?? 0; x.setForra = mt.set.length; if (mt.r <= 2) x.kval = true;
    if (h.turneringar.length > 60) h.turneringar.shift();
    h.matcher++;
    h.resid.push(vann - (vann ? e0 : 1 - e0)); if (h.resid.length > 10) h.resid.shift();
    if (!vann && mt.ret) h.ret = mt.d;
  }
  H(mt.a).h2h[mt.b] = (H(mt.a).h2h[mt.b] ?? 0) + 1;
  if (mt.sA && mt.sB) {
    const k = banaNyckel(t), d = mt.d;
    const bk = bana.get(k) ?? { w: 0, n: 0, t: d };
    const f = 0.5 ** ((d - bk.t) / 1095); bk.w *= f; bk.n *= f; bk.t = d;
    bk.w += mt.sA.svptW + mt.sB.svptW; bk.n += mt.sA.svpt + mt.sB.svpt; bana.set(k, bk);
    const ys = (ytsnitt[mt.u] ??= { w: 0, n: 0, t: d });
    const g = 0.5 ** ((d - ys.t) / 730); ys.w *= g; ys.n *= g; ys.t = d;
    ys.w += mt.sA.svptW + mt.sB.svptW; ys.n += mt.sA.svpt + mt.sB.svpt;
  }
  r.uppdatera(mt);
}
mkdirSync(fil('./ut/'), { recursive: true });
writeFileSync(fil('./ut/features.json'), JSON.stringify(ut));
console.log(`${ut.length} matcher med features (${ut.filter(x => x.daglig).length} dagliga)`);
