// Modell v2 (forskning): håller spelaren serve oftare eller mer sällan än poängen säger?
// Poängmodellen antar att alla poäng är lika, så hållchansen följer av andelen vunna servepoäng. Här jämförs
// faktiskt hållna servegames med vad matchens egen poängandel ger, per spelare och på retur (motståndarnas håll).
// Överskottet krymps mot noll och läggs på hållchansen, som sedan översätts tillbaka till en servechans.
import { hall } from '../modell.mjs';

// Per match: [{ srv, ret, res, g }] för båda sidor, eller null om statistiken inte går ihop med setsiffrorna
export function klutchMatch(mt) {
  const a = mt.sA, b = mt.sB;
  if (!a?.svGms || !b?.svGms || a.bpF == null || a.bpS == null || b.bpF == null || b.bpS == null || !a.svpt || !b.svpt) return null;
  const tbA = mt.set.filter(([x, y]) => x === 7 && y === 6).length, tbB = mt.set.filter(([x, y]) => x === 6 && y === 7).length;
  const holdA = a.svGms - (a.bpF - a.bpS), holdB = b.svGms - (b.bpF - b.bpS);
  if (holdA < 0 || holdB < 0 || holdA + (b.svGms - holdB) + tbA !== mt.ga || holdB + (a.svGms - holdA) + tbB !== mt.gb) return null;
  return [
    { srv: mt.a, ret: mt.b, res: holdA - a.svGms * hall(a.svptW / a.svpt), g: a.svGms },
    { srv: mt.b, ret: mt.a, res: holdB - b.svGms * hall(b.svptW / b.svpt), g: b.svGms },
  ];
}

// Decay-summor per spelare: rS/wS som server, rR/wR som returnerare (motståndarens överskott), plus touren
export class Klutch {
  constructor(H = 365) { this.H = H; this.sp = new Map(); this.tour = { t: 0, r: 0, w: 0 }; }
  #dec(x, d) {
    if (x.t === d) return x;
    const f = 0.5 ** ((d - x.t) / this.H);
    for (const k of ['r', 'w', 'rS', 'wS', 'rR', 'wR']) if (k in x) x[k] *= f;
    x.t = d; return x;
  }
  #acc(id, d) { let x = this.sp.get(id); if (!x) this.sp.set(id, x = { t: d, rS: 0, wS: 0, rR: 0, wR: 0 }); return this.#dec(x, d); }
  lagg(mt) {
    const sidor = klutchMatch(mt);
    if (!sidor) return false;
    for (const { srv, ret, res, g } of sidor) {
      const s = this.#acc(srv, mt.d), r = this.#acc(ret, mt.d), t = this.#dec(this.tour, mt.d);
      s.rS += res; s.wS += g; r.rR += res; r.wR += g; t.r += res; t.w += g;
    }
    return true;
  }
  las(a, b, d) {
    const x = id => { const v = this.sp.get(id); if (!v) return null; this.#dec(v, d); return [v.rS, v.wS, v.rR, v.wR].map(y => +y.toFixed(3)); };
    this.#dec(this.tour, d);
    return { A: x(a), B: x(b), tour: [+this.tour.r.toFixed(2), +this.tour.w.toFixed(1)] };
  }
}

// Servechans vars hållchans är h (hall är växande på [0,25; 0,97])
export function hallInv(h) {
  let lo = 0.25, hi = 0.97;
  if (h <= hall(lo)) return lo;
  if (h >= hall(hi)) return hi;
  for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (hall(m) < h) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

// Justerade servechanser. k = { K, faktor }: K = krympning i servegames, faktor = styrka
export function klutchJustera(pA, pB, kl, k) {
  if (!k || !kl) return { pA, pB, hA: 0, hB: 0 };
  const m = kl.tour[0] / Math.max(1, kl.tour[1]);
  const srv = x => (x ? (x[0] - m * x[1]) / (x[1] + k.K) : 0), ret = x => (x ? (x[2] - m * x[3]) / (x[3] + k.K) : 0);
  const hA = k.faktor * (srv(kl.A) + ret(kl.B)), hB = k.faktor * (srv(kl.B) + ret(kl.A));
  return { pA: hallInv(hall(pA) + hA), pB: hallInv(hall(pB) + hB), hA, hB };
}
