// Rullande spelarstyrka som uppdateras match för match, så att varje prediktion bara bygger på det
// som var känt före matchen.
//  - Serve-/returstyrka: poäng vunna över förväntan givet motståndaren, viktade efter färskhet
//    (halveringstid H dagar), krympta mot snittet (k poäng totalt, m poäng per underlag).
//  - Elo totalt och per underlag (FiveThirtyEight: K = 250 / (n + 5)^0.4).
//  - Matchvinst = blandning av poängmodell och Elo i logit-skala (vikt w).
import { matchVinst } from './modell.mjs';

export const STANDARD = { H: 365, k: 500, m: 1000, w: 0.5, eloUnderlag: 0.5 };
const logit = p => Math.log(p / (1 - p));
const sig = x => 1 / (1 + Math.exp(-x));
const klamp = (p, a = 0.3, b = 0.92) => Math.min(b, Math.max(a, p));

export class Rating {
  constructor(param = {}) {
    this.p = { ...STANDARD, ...param };
    this.spelare = new Map();
    this.snitt = {}; // per underlag: decayade serve-poäng {w, n, t}
  }
  #decay(acc, d, H) {
    if (acc.t !== d) { const f = 0.5 ** ((d - acc.t) / H); acc.w *= f; acc.n *= f; acc.t = d; }
    return acc;
  }
  #sp(id) {
    let s = this.spelare.get(id);
    if (!s) this.spelare.set(id, s = { sv: {}, rt: {}, elo: {}, statMatcher: 0, matcher: 0, senast: null });
    return s;
  }
  tourSnitt(u, d) {
    const a = this.snitt[u];
    if (!a || a.n < 1000) return 0.63;
    this.#decay(a, d, 730);
    return a.w / a.n;
  }
  // relativ styrka (poäng per poäng över snittet) för typ 'sv' eller 'rt'
  rel(id, typ, u, d) {
    const s = this.spelare.get(id);
    if (!s) return 0;
    const { H, k, m } = this.p;
    const alla = s[typ].alla ? this.#decay(s[typ].alla, d, H) : { w: 0, n: 0 };
    const relAlla = alla.w / (alla.n + k);
    const yta = s[typ][u] ? this.#decay(s[typ][u], d, H) : { w: 0, n: 0 };
    return (yta.w + m * relAlla) / (yta.n + m);
  }
  elo(id, u) {
    const e = this.spelare.get(id)?.elo;
    const g = k => e?.[k]?.r ?? 1500;
    return (1 - this.p.eloUnderlag) * g('alla') + this.p.eloUnderlag * g(u);
  }
  // Poängchanser för A och B på egen serve
  poangchanser(a, b, u, d) {
    const snitt = this.tourSnitt(u, d);
    return {
      pA: klamp(snitt + this.rel(a, 'sv', u, d) - this.rel(b, 'rt', u, d)),
      pB: klamp(snitt + this.rel(b, 'sv', u, d) - this.rel(a, 'rt', u, d)),
      snitt,
    };
  }
  forutsag(a, b, u, d, bo5) {
    const { pA, pB } = this.poangchanser(a, b, u, d);
    const poang = matchVinst(pA, pB, bo5);
    const eloP = 1 / (1 + 10 ** ((this.elo(b, u) - this.elo(a, u)) / 400));
    const blandad = sig(this.p.w * logit(klamp(poang, 0.01, 0.99)) + (1 - this.p.w) * logit(klamp(eloP, 0.01, 0.99)));
    return { pA, pB, poang, elo: eloP, blandad };
  }
  uppdatera(mt) {
    const { a, b, u, d } = mt;
    const A = this.#sp(a), B = this.#sp(b);
    // Elo
    for (const nyckel of ['alla', u]) {
      const ea = (A.elo[nyckel] ??= { r: 1500, n: 0 }), eb = (B.elo[nyckel] ??= { r: 1500, n: 0 });
      const e = 1 / (1 + 10 ** ((eb.r - ea.r) / 400));
      const skala = mt.ret ? 0.5 : 1;
      const da = skala * 250 / (ea.n + 5) ** 0.4 * (1 - e), db = skala * 250 / (eb.n + 5) ** 0.4 * (1 - e);
      ea.r += da; eb.r -= db; ea.n++; eb.n++;
    }
    A.matcher++; B.matcher++; A.senast = B.senast = mt.ds;
    if (!mt.sA || !mt.sB) return;
    // Serve/retur: poäng över förväntan, där förväntan bara bygger på motståndarens styrka före matchen
    // (inte spelarens egen – annars dras skattningen hela tiden tillbaka mot noll)
    const snitt = this.tourSnitt(u, d);
    const svA = this.rel(a, 'sv', u, d), rtA = this.rel(a, 'rt', u, d);
    const svB = this.rel(b, 'sv', u, d), rtB = this.rel(b, 'rt', u, d);
    const H = this.p.H;
    const lagg = (s, typ, w, n) => {
      for (const nyckel of ['alla', u]) {
        const acc = this.#decay((s[typ][nyckel] ??= { w: 0, n: 0, t: d }), d, H);
        acc.w += w; acc.n += n;
      }
    };
    lagg(A, 'sv', mt.sA.svptW - mt.sA.svpt * (snitt - rtB), mt.sA.svpt);
    lagg(B, 'rt', (mt.sA.svpt - mt.sA.svptW) - mt.sA.svpt * (1 - snitt - svA), mt.sA.svpt);
    lagg(B, 'sv', mt.sB.svptW - mt.sB.svpt * (snitt - rtA), mt.sB.svpt);
    lagg(A, 'rt', (mt.sB.svpt - mt.sB.svptW) - mt.sB.svpt * (1 - snitt - svB), mt.sB.svpt);
    A.statMatcher++; B.statMatcher++;
    const sn = (this.snitt[u] ??= { w: 0, n: 0, t: d });
    this.#decay(sn, d, 730);
    sn.w += mt.sA.svptW + mt.sB.svptW; sn.n += mt.sA.svpt + mt.sB.svpt;
  }
}
