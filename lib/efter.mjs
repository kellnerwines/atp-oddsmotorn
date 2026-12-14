// Efterkalibrering av matchvinnaren: dagens modells chans justeras med sådant som serve-/returstyrka och Elo inte fångar.
// Backtest 2026-12-14 (forskning/RAPPORT.md): ålder, vila/uppehåll, matcher senaste 30 dagarna, hemmaplan och inbördes
// möten gav tillsammans ca 0,005 lägre logloss. Vikterna skattas av efterkalibrering.mjs → data/efterkalibrering.json.
// Allt räknas som A minus B, så att ingen konstant behövs. Matchens dag (d) är turneringens startdag, som i matchdatan.
import { readFileSync } from 'node:fs';
import { lasCsv } from './csv.mjs';

export const VARIABLER = ['modellens logit', 'ålder', 'ålder²', 'vila (log dagar)', 'uppehåll > 60 d', 'uppehåll > 180 d',
  'matcher senaste 30 d', 'hemmaplan', 'inbördes möten'];
const lg = p => { const q = Math.min(0.995, Math.max(0.005, p)); return Math.log(q / (1 - q)); };
const sig = x => 1 / (1 + Math.exp(-x));

export class Efter {
  constructor() {
    const info = lasCsv(new URL('../data/raw/players.csv', import.meta.url).pathname);
    const dag = b => Date.UTC(+b.slice(0, 4), +b.slice(4, 6) - 1, +b.slice(6, 8)) / 864e5;
    this.fodd = new Map(info.filter(p => /^\d{8}$/.test(p.birth_date)).map(p => [p.code, dag(p.birth_date)]));
    this.nation = new Map(info.filter(p => p.citizenship).map(p => [p.code, p.citizenship]));
    this.sp = new Map();
  }
  #h(id) { let h = this.sp.get(id); if (!h) this.sp.set(id, h = { turn: [], h2h: {} }); return h; }
  // tid: turneringens id, land: turneringens landskod. Saknas tid (live, turneringen ännu inte i registret) räknas en
  // turnering som startat de senaste 8 dagarna som den pågående, och d sätts till dess startdag.
  varden(a, b, { d, tid, land }) {
    const sida = id => {
      const h = this.#h(id), pagaende = tid ? h.turn.find(x => x.t === tid) : h.turn.find(x => x.d > d - 8 && x.d <= d);
      const dd = !tid && pagaende ? pagaende.d : d;
      const tidigare = h.turn.filter(x => x !== pagaende && x.d <= dd), forra = tidigare.at(-1);
      const vila = forra ? Math.min(365, dd - forra.d) : 365, fd = this.fodd.get(id), alder = fd ? (dd - fd) / 365.25 - 26 : 0;
      return [alder, alder ** 2 / 10, Math.log(1 + vila), +(vila > 60), +(vila > 180),
        tidigare.filter(x => dd - x.d <= 30).reduce((s, x) => s + x.m, 0), +(!!land && this.nation.get(id) === land)];
    };
    const A = sida(a), B = sida(b), h2h = (this.#h(a).h2h[b] ?? 0) - (this.#h(b).h2h[a] ?? 0);
    return [...A.map((v, i) => v - B[i]), Math.sign(h2h) * Math.log1p(Math.abs(h2h))];
  }
  uppdatera(mt) {
    for (const id of [mt.a, mt.b]) {
      const h = this.#h(id);
      let x = h.turn.at(-1);
      if (x?.t !== mt.t) h.turn.push(x = { t: mt.t, d: mt.d, m: 0 });
      x.m++;
      if (h.turn.length > 20) h.turn.shift();
    }
    const A = this.#h(mt.a);
    A.h2h[mt.b] = (A.h2h[mt.b] ?? 0) + 1;
  }
}

// Modellens chans (p) för A justerad med vikterna; utan vikter oförändrad
export function justeraChans(p, varden, vikter) {
  if (!vikter) return p;
  return sig([lg(p), ...varden].reduce((s, v, j) => s + v * vikter[j], 0));
}
export const logit = lg;
