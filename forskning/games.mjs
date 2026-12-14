// Experiment: games- och setmarknader på historiska matcher. Prövar om banans fart (serve-poäng vunna vid
// tidigare upplagor av samma turnering minus underlagets snitt – fångar höjd, bollar, inomhus) ska flytta
// båda spelarnas servechans. Matchvinnarchansen hålls fast (justera), så bara games-/setfördelningen ändras.
// Kör: node forskning/games.mjs  (kräver forskning/ut/features.json)
import { readFileSync, writeFileSync } from 'node:fs';
import { marknaderForm, justera, over } from '../lib/modell.mjs';

const fil = p => new URL(p, import.meta.url);
const param = JSON.parse(readFileSync(fil('../data/parametrar.json')));
const TEST = '20241201', N = +(process.env.N ?? 6000);
const ll = (p, y) => -Math.log(Math.max(1e-9, y ? p : 1 - p));
const kl = p => Math.min(0.97, Math.max(0.25, p));

// Kompletta matcher (inga uppgivna), bäst av 3, var n:te för att hålla nere tiden
const alla = JSON.parse(readFileSync(fil('./ut/features.json'))).filter(r => !r.tunn).filter(r => r.ds >= TEST && !r.bo5 && r.set.length >= 2);
const steg = Math.max(1, Math.floor(alla.length / N));
const test = alla.filter((_, i) => i % steg === 0);

// Hur väl stämmer dagens modells snitt-games med utfallet, uppdelat på banans fart?
// Dagsformens spridning (sd) trimmas i dag bara på ATP-nivå; här prövas den även för Challenger
const VARIANTER = { dagens: [0, param.sd], 'fart × 0,5': [0.5, param.sd], 'fart × 1': [1, param.sd],
  'sd 0,045': [0, 0.045], 'sd 0,055': [0, 0.055], 'sd 0,065': [0, 0.065] };
const atp = r => ['atp', '1000', 'gs', 'og'].includes(r.niva);
const res = {};
for (const [namn, [beta, sd]] of Object.entries(VARIANTER)) for (const [del, urval] of [['ATP', test.filter(atp)], ['Challenger', test.filter(r => !atp(r))]]) {
  const o = { n: 0, games: 0, ou: 0, set3: 0, hcp: 0, medel: 0, utfall: 0, fack: {} };
  for (const r of urval) {
    const d = beta * r.fart;
    const [pA, pB] = justera(kl(r.pA + d), kl(r.pB + d), r.base, false, sd);
    const mk = marknaderForm(pA, pB, false, sd);
    const g = r.ga + r.gb, linje = 22.5;
    const sv = r.set.filter(s => s[0] > s[1]).length, sf = r.set.length - sv;
    o.n++;
    o.games += ll(mk.totalGames[g] ?? 1e-9, true);
    o.ou += ll(over(mk.totalGames, linje), g > linje);
    o.set3 += ll(mk.antalSet[3] ?? 1e-9, r.set.length === 3);
    o.hcp += ll(over(mk.gameDiff, 3.5), r.ga - r.gb > 3.5);
    const medel = Object.entries(mk.totalGames).reduce((s, [k, p]) => s + k * p, 0);
    o.medel += medel; o.utfall += g;
    const f = r.fart < -0.01 ? 'långsam' : r.fart > 0.01 ? 'snabb' : 'mellan';
    (o.fack[f] ??= { n: 0, modell: 0, utfall: 0 }); o.fack[f].n++; o.fack[f].modell += medel; o.fack[f].utfall += g;
  }
  res[`${namn} ${del}`] = {
    n: o.n, totalGames: +(o.games / o.n).toFixed(4), overUnder22_5: +(o.ou / o.n).toFixed(4), treSet: +(o.set3 / o.n).toFixed(4), gameHcp3_5: +(o.hcp / o.n).toFixed(4),
    medelGames: { modell: +(o.medel / o.n).toFixed(2), utfall: +(o.utfall / o.n).toFixed(2) },
    perFart: Object.fromEntries(Object.entries(o.fack).map(([k, v]) => [k, { n: v.n, modell: +(v.modell / v.n).toFixed(2), utfall: +(v.utfall / v.n).toFixed(2) }])),
  };
  console.log(namn, del, JSON.stringify(res[`${namn} ${del}`]));
}
writeFileSync(fil('./ut/games.json'), JSON.stringify(res, null, 1));
