// Poängmodell: givet A:s och B:s chans att vinna en poäng på egen serve (pA, pB) räknas exakta
// sannolikheter för game, tiebreak, set och match fram – och därmed alla vanliga tennismarknader.
// Antagande: poängen är oberoende och lika fördelade (standardmodellen, Barnett–Clarke / Klaassen–Magnus).

export function hall(p) {
  const q = 1 - p;
  return p ** 4 * (1 + 4 * q + 10 * q * q) + 20 * p ** 3 * q ** 3 * (p * p) / (p * p + q * q);
}

// Chans att S vinner en tiebreak till 7 där S servar första poängen.
export function tiebreak(pS, pR) {
  const vinnS = i => (i === 0 || Math.floor((i - 1) / 2) % 2 === 1 ? pS : 1 - pR);
  // från 6-6: varje poängpar har en serve var
  const a = pS * (1 - pR), b = (1 - pS) * pR, fran66 = a / (a + b);
  const P = Array.from({ length: 8 }, () => new Array(8).fill(0));
  P[0][0] = 1;
  let summa = 0;
  for (let n = 0; n <= 12; n++) for (let s = 0; s <= Math.min(n, 6); s++) {
    const r = n - s, p = P[s][r];
    if (r > 6 || !p) continue;
    if (s === 6 && r === 6) { summa += p * fran66; continue; }
    const w = vinnS(n);
    if (s === 6) summa += p * w; else P[s + 1][r] += p * w;
    if (r < 6) P[s][r + 1] += p * (1 - w);
  }
  return summa;
}

// Fördelning över setresultat. aForst = A servar första gamet.
// Returnerar [{ga, gb, p, aForstNasta}] där aForstNasta anger vem som servar först i nästa set.
export function setFordelning(pA, pB, aForst) {
  const hA = hall(pA), hB = hall(pB);
  const ut = [];
  const P = new Map([['0,0', 1]]);
  for (let n = 0; n <= 12; n++) {
    for (let ga = 0; ga <= n; ga++) {
      const gb = n - ga, nyckel = `${ga},${gb}`, p = P.get(nyckel);
      if (!p) continue;
      const slut = (ga >= 6 || gb >= 6) && Math.abs(ga - gb) >= 2;
      if (slut) { ut.push({ ga, gb, p, aForstNasta: n % 2 === 0 ? aForst : !aForst }); continue; }
      if (ga === 6 && gb === 6) {
        const t = aForst ? tiebreak(pA, pB) : 1 - tiebreak(pB, pA);
        ut.push({ ga: 7, gb: 6, p: p * t, aForstNasta: !aForst });
        ut.push({ ga: 6, gb: 7, p: p * (1 - t), aForstNasta: !aForst });
        continue;
      }
      const aServar = (n % 2 === 0) === aForst;
      const aVinner = aServar ? hA : 1 - hB;
      P.set(`${ga + 1},${gb}`, (P.get(`${ga + 1},${gb}`) ?? 0) + p * aVinner);
      P.set(`${ga},${gb + 1}`, (P.get(`${ga},${gb + 1}`) ?? 0) + p * (1 - aVinner));
    }
  }
  return ut;
}

// Snabb väg: bara chansen att A vinner matchen (används i backtestets parametersökning).
export function matchVinst(pA, pB, bo5) {
  const mal = bo5 ? 3 : 2;
  const sv = {};
  for (const f of [true, false]) {
    sv[f] = { vA: 0, vANasta: 0, fANasta: 0 };
    for (const s of setFordelning(pA, pB, f)) {
      if (s.ga > s.gb) { sv[f].vA += s.p; if (s.aForstNasta) sv[f].vANasta += s.p; }
      else if (s.aForstNasta) sv[f].fANasta += s.p;
    }
  }
  const memo = new Map();
  const rek = (a, b, f) => {
    if (a === mal) return 1;
    if (b === mal) return 0;
    const k = `${a}${b}${f}`;
    if (memo.has(k)) return memo.get(k);
    const s = sv[f];
    const r = s.vANasta * rek(a + 1, b, true) + (s.vA - s.vANasta) * rek(a + 1, b, false)
      + s.fANasta * rek(a, b + 1, true) + (1 - s.vA - s.fANasta) * rek(a, b + 1, false);
    memo.set(k, r);
    return r;
  };
  return 0.5 * rek(0, 0, true) + 0.5 * rek(0, 0, false);
}

// Full fördelning över hela matchen → alla marknader.
export function marknader(pA, pB, bo5) {
  const mal = bo5 ? 3 : 2;
  const setCache = new Map();
  const sets = f => setCache.get(f) ?? (setCache.set(f, setFordelning(pA, pB, f)), setCache.get(f));
  // tillstånd: "setA,setB,aForst" → Map("gamesA,gamesB" → p)
  let lager = new Map([['0,0,true', new Map([['0,0', 0.5]])], ['0,0,false', new Map([['0,0', 0.5]])]]);
  const slut = [];
  while (lager.size) {
    const nasta = new Map();
    for (const [tillstand, games] of lager) {
      const [sa, sb, fs] = tillstand.split(','), a = +sa, b = +sb, f = fs === 'true';
      for (const s of sets(f)) {
        const na = a + (s.ga > s.gb), nb = b + (s.gb > s.ga);
        const mal2 = na === mal || nb === mal;
        for (const [g, p] of games) {
          const [x, y] = g.split(',').map(Number);
          const gNy = `${x + s.ga},${y + s.gb}`, pNy = p * s.p;
          if (mal2) slut.push({ sa: na, sb: nb, ga: x + s.ga, gb: y + s.gb, p: pNy });
          else {
            const k = `${na},${nb},${s.aForstNasta}`;
            if (!nasta.has(k)) nasta.set(k, new Map());
            const m = nasta.get(k);
            m.set(gNy, (m.get(gNy) ?? 0) + pNy);
          }
        }
      }
    }
    lager = nasta;
  }
  const fordelning = (f) => { const d = {}; for (const s of slut) { const k = f(s); d[k] = (d[k] ?? 0) + s.p; } return d; };
  // set 1 och set 2
  const set1 = { vinstA: 0, games: {} }, set2 = { vinstA: 0 };
  for (const f of [true, false]) for (const s of sets(f)) {
    const p = 0.5 * s.p;
    if (s.ga > s.gb) set1.vinstA += p;
    set1.games[s.ga + s.gb] = (set1.games[s.ga + s.gb] ?? 0) + p;
    for (const t of sets(s.aForstNasta)) if (t.ga > t.gb) set2.vinstA += p * t.p;
  }
  return {
    matchA: slut.filter(s => s.sa === mal).reduce((x, s) => x + s.p, 0),
    setResultat: fordelning(s => `${s.sa}-${s.sb}`),
    antalSet: fordelning(s => s.sa + s.sb),
    totalGames: fordelning(s => s.ga + s.gb),
    gameDiff: fordelning(s => s.ga - s.gb),
    gamesA: fordelning(s => s.ga),
    gamesB: fordelning(s => s.gb),
    set1, set2,
    forstaServegameA: hall(pA), forstaServegameB: hall(pB),
  };
}

// P(X > linje) ur en fördelning {värde: p}
export const over = (d, linje) => Object.entries(d).reduce((s, [k, p]) => s + (+k > linje ? p : 0), 0);

// Dagsform: spelarnas nivå varierar från match till match. Modelleras som en gemensam förskjutning δ ~ N(0, sd²)
// där A:s servechans ökar med δ och B:s minskar lika mycket. Integreras med Gauss–Hermite (5 punkter).
const GH = [[-2.0202, 0.01995], [-0.9586, 0.39362], [0, 0.94531], [0.9586, 0.39362], [2.0202, 0.01995]]
  .map(([x, w]) => [x * Math.SQRT2, w / Math.sqrt(Math.PI)]);
const kl = p => Math.min(0.97, Math.max(0.25, p));

export function matchVinstForm(pA, pB, bo5, sd) {
  if (!sd) return matchVinst(pA, pB, bo5);
  return GH.reduce((s, [x, w]) => s + w * matchVinst(kl(pA + sd * x), kl(pB - sd * x), bo5), 0);
}

export function marknaderForm(pA, pB, bo5, sd) {
  if (!sd) return marknader(pA, pB, bo5);
  const delar = GH.map(([x, w]) => [w, marknader(kl(pA + sd * x), kl(pB - sd * x), bo5)]);
  const blanda = f => { const d = {}; for (const [w, m] of delar) for (const [k, p] of Object.entries(f(m))) d[k] = (d[k] ?? 0) + w * p; return d; };
  const tal = f => delar.reduce((s, [w, m]) => s + w * f(m), 0);
  return {
    matchA: tal(m => m.matchA),
    setResultat: blanda(m => m.setResultat), antalSet: blanda(m => m.antalSet), totalGames: blanda(m => m.totalGames),
    gameDiff: blanda(m => m.gameDiff), gamesA: blanda(m => m.gamesA), gamesB: blanda(m => m.gamesB),
    set1: { vinstA: tal(m => m.set1.vinstA), games: blanda(m => m.set1.games) }, set2: { vinstA: tal(m => m.set2.vinstA) },
    forstaServegameA: tal(m => m.forstaServegameA), forstaServegameB: tal(m => m.forstaServegameB),
  };
}

// Förskjut pA upp och pB ned lika mycket tills matchchansen = mal (så att alla marknader följer den blandade matchchansen)
export function justera(pA, pB, mal, bo5, sd) {
  let lo = -0.2, hi = 0.2;
  for (let j = 0; j < 18; j++) {
    const mid = (lo + hi) / 2;
    if (matchVinstForm(kl(pA + mid), kl(pB - mid), bo5, sd) < mal) lo = mid; else hi = mid;
  }
  const mid = (lo + hi) / 2;
  return [kl(pA + mid), kl(pB - mid)];
}
