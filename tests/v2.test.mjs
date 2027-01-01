// node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { vag, jamfor } from '../lib/marknad.mjs';
import { marknaderForm, justera } from '../lib/modell.mjs';
import { fordelning, integrera, forankra, punkter, kovarians } from '../lib/v2/fordelning.mjs';
import { rps, bootstrap, over } from '../lib/v2/matt.mjs';
import { hall } from '../lib/modell.mjs';
import { klutchMatch, hallInv, klutchJustera } from '../lib/v2/klutch.mjs';

const nara = (a, b, tol, txt) => assert.ok(Math.abs(a - b) <= tol, `${txt}: ${a} ≠ ${b}`);
const summa = d => Object.values(d).reduce((a, b) => a + b, 0);

test('vägningen mot Kambi: vikt 0 ger Kambi, vikt 1 ger modellen', () => {
  for (const [p, k] of [[0.3, 0.55], [0.81, 0.62], [0.05, 0.11]]) {
    nara(vag(p, k, 0), k, 1e-10, 'vikt 0');
    nara(vag(p, k, 1), p, 1e-10, 'vikt 1');
  }
});

test('marknader med bara ett öppet utfall jämförs inte', () => {
  const f = { matchA: 0.6, setDiff: { 2: 0.4, 1: 0.2, '-1': 0.15, '-2': 0.25 }, antalSet: { 2: 0.65, 3: 0.35 } };
  const ut = jamfor(f, 'A', 'B', [
    { marknad: 'Set Handicap', utfall: [{ namn: 'A', linje: -1.5, odds: 18 }] },
    { marknad: 'Match Odds', utfall: [{ namn: 'A', odds: 1.6 }, { namn: 'B', odds: 2.3 }] },
  ], 0.2);
  assert.deepEqual(ut.map(x => x.marknad), ['Match Odds', 'Match Odds']);
  for (const x of ut) assert.ok(x.marknadP > 0 && x.marknadP < 1);
});

test('fördelningen summerar till ett och hänger ihop', () => {
  for (const bo5 of [false, true]) {
    const f = fordelning(0.66, 0.6, bo5);
    nara(summa(f.totalGames), 1, 1e-9, 'games');
    nara(summa(f.antalSet), 1, 1e-9, 'antal set');
    nara(summa(f.setResultat), 1, 1e-9, 'setresultat');
    const mal = bo5 ? 3 : 2;
    nara(f.matchA, Object.entries(f.setResultat).filter(([k]) => +k.split('-')[0] === mal).reduce((s, [, p]) => s + p, 0), 1e-9, 'matchA = P(A vinner på set)');
    assert.ok(f.tiebreak > 0 && f.tiebreak < 1);
  }
});

test('V0 i v2 stämmer med produktionens poängmodell', () => {
  const [pA, pB] = justera(0.63, 0.61, 0.58, false, 0.035);
  const prod = marknaderForm(pA, pB, false, 0.035), v2 = integrera(pA, pB, false, { typ: 'V0', sd: 0.035 });
  nara(v2.matchA, prod.matchA, 1e-4, 'matchA');
  nara(v2.antalSet[3], prod.antalSet[3], 1e-4, 'tre set');
  nara(over(v2.totalGames, 22.5), Object.entries(prod.totalGames).reduce((s, [k, p]) => s + (+k > 22.5 ? p : 0), 0), 1e-4, 'över 22,5');
});

test('kvadraturen återger kovariansen', () => {
  for (const v of [{ typ: 'V0', sd: 0.035 }, { typ: 'V1', sdA: 0.05, sdB: 0.03 }, { typ: 'V2', sdA: 0.04, sdB: 0.04, sdGem: 0.02 }]) {
    const P = punkter(v, 5), [a, b, c] = kovarians(v);
    nara(P.reduce((s, [, , w]) => s + w, 0), 1, 1e-12, 'vikter');
    nara(P.reduce((s, [x, , w]) => s + w * x * x, 0), a, 1e-10, 'var A');
    nara(P.reduce((s, [, y, w]) => s + w * y * y, 0), b, 1e-10, 'var B');
    nara(P.reduce((s, [x, y, w]) => s + w * x * y, 0), c, 1e-10, 'kov');
  }
});

test('marknadsförankringen träffar målet, behåller servenivån och är symmetrisk', () => {
  const v = { typ: 'V2', sdA: 0.05, sdB: 0.05, sdGem: 0.01 };
  for (const mal of [0.15, 0.5, 0.72, 0.9]) {
    const r = forankra({ pA: 0.64, pB: 0.6, mal, bo5: false, varians: v });
    assert.ok(r.konvergerade, `mål ${mal}`);
    nara(r.match, mal, 1e-6, 'matchchans');
    nara((r.pA + r.pB) / 2, 0.62, 1e-12, 'servenivå');
    const s = forankra({ pA: 0.6, pB: 0.64, mal: 1 - mal, bo5: false, varians: v });
    nara(s.pA, r.pB, 1e-6, 'symmetri A'); nara(s.pB, r.pA, 1e-6, 'symmetri B');
  }
  const omojlig = forankra({ pA: 0.9, pB: 0.9, mal: 0.999, bo5: false, varians: v });
  assert.equal(omojlig.konvergerade, false);
  assert.ok(omojlig.reserv);
});

test('RPS och bootstrap', () => {
  assert.equal(rps({ 20: 1 }, 20, 12, 39), 0);
  assert.ok(rps({ 20: 1 }, 30, 12, 39) > rps({ 29: 1 }, 30, 12, 39));
  const a = bootstrap([0.1, -0.2, 0.05, 0.3], null, 2000, 3), b = bootstrap([0.1, -0.2, 0.05, 0.3], null, 2000, 3);
  assert.deepEqual(a, b);
  nara(a.medel, 0.0625, 1e-12, 'medel');
});

test('håll mot förväntat: statistiken måste gå ihop med setsiffrorna, och hallInv inverterar hall', () => {
  // 6–4 6–3: A håller 9 av 10, bryter 3 av B:s 9 (B håller 6)
  const mt = { a: 'A', b: 'B', ga: 12, gb: 7, set: [[6, 4], [6, 3]],
    sA: { svpt: 60, svptW: 42, svGms: 10, bpF: 3, bpS: 2 }, sB: { svpt: 58, svptW: 33, svGms: 9, bpF: 6, bpS: 3 } };
  const x = klutchMatch(mt);
  assert.ok(x);
  nara(x[0].res, 9 - 10 * hall(0.7), 1e-12, 'A:s överskott');
  assert.equal(klutchMatch({ ...mt, ga: 11 }), null);
  for (const p of [0.5, 0.62, 0.75]) nara(hallInv(hall(p)), p, 1e-9, 'hallInv');
  const j = klutchJustera(0.64, 0.6, { A: [5, 500, 0, 500], B: [0, 500, 0, 500], tour: [0, 1e5] }, { K: 500, faktor: 1 });
  nara(hall(j.pA) - hall(0.64), 0.005, 1e-9, 'A håller 0,5 %-enheter oftare');
  nara(j.pB, 0.6, 1e-9, 'B oförändrad');
});

test('v3: dynamisk serve med decay 0 är oförändrad, och fördelningen summerar till ett', async () => {
  const { posterior, likelihood, GAMMA } = await import('../lib/v2/live.mjs');
  const a = fordelning(0.65, 0.61, false), b = fordelning(0.65, 0.61, false, { decay: 0, centrerad: true });
  nara(a.matchA, b.matchA, 1e-12, 'decay 0');
  const c = fordelning(0.65, 0.61, true, { decay: 0.01, centrerad: true });
  nara(summa(c.totalGames), 1, 1e-9, 'games med decay');
  nara(summa(c.setResultat), 1, 1e-9, 'setresultat med decay');
  // Utan data är posteriorn priorn; med data dras den mot det γ som gör sekvensen troligast
  nara(posterior(null, 0.01, 0.01).medel, 0.01, 2e-4, 'prior');
  const L = likelihood(0.62, 0.6, [[7, 6], [7, 6]], 0.035), L2 = likelihood(0.62, 0.6, [[6, 1], [6, 0]], 0.035);
  assert.equal(L.length, GAMMA.length);
  assert.ok(posterior(L, 0, 0.02).medel > posterior(L2, 0, 0.02).medel, 'två tiebreak ⇒ snabbare än 6–1 6–0');
});

test('v3: Holm–Bonferroni', async () => {
  const { holm } = await import('../lib/v2/multipel.mjs');
  const r = holm([{ k: 'a', p: 0.01 }, { k: 'b', p: 0.04 }, { k: 'c', p: 0.03 }]);
  assert.deepEqual(r.map(x => [x.k, +x.holm.toFixed(4)]), [['a', 0.03], ['c', 0.06], ['b', 0.06]]);
});
