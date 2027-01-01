// Mått för modell v2: logloss, Ranked Probability Score och parad bootstrap (match- och veckoblock).

export const ll = (p, y) => -Math.log(Math.min(1 - 1e-12, Math.max(1e-12, y ? p : 1 - p)));
export const llKat = (fordelning, utfall) => -Math.log(Math.max(1e-12, fordelning[utfall] ?? 0));

// RPS för ett ordnat utfall: summan av (F(k) − 1[y ≤ k])² över stödet [min, max]. Sannolikhet utanför stödet
// räknas in i närmaste ände, så att alla modeller jämförs på samma stöd.
export function rps(fordelning, y, min, max) {
  const p = new Array(max - min + 1).fill(0);
  for (const [k, v] of Object.entries(fordelning)) p[Math.min(max, Math.max(min, +k)) - min] += v;
  let F = 0, s = 0;
  for (let k = min; k < max; k++) { F += p[k - min]; s += (F - (y <= k ? 1 : 0)) ** 2; }
  return s;
}
export const stod = bo5 => (bo5 ? [18, 65] : [12, 39]);

export const over = (fordelning, linje) => Object.entries(fordelning).reduce((s, [k, p]) => s + (+k > linje ? p : 0), 0);
export const medel = f => Object.entries(f).reduce((s, [k, p]) => s + k * p, 0);

// Deterministisk slump (mulberry32)
export function slump(fro = 1) {
  let a = fro >>> 0;
  return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// Parad bootstrap av medelskillnaden. diff[i] = förlust(ny) − förlust(referens) för match i; grupp[i] = block
// (match-id eller vecka). Returnerar medel och 90/95 %-intervall.
export function bootstrap(diff, grupp = null, n = 10000, fro = 1) {
  const rnd = slump(fro);
  const block = new Map();
  diff.forEach((d, i) => { const g = grupp ? grupp[i] : i; const b = block.get(g) ?? [0, 0]; b[0] += d; b[1]++; block.set(g, b); });
  const B = [...block.values()], N = diff.length, m = B.length;
  const medelv = diff.reduce((a, b) => a + b, 0) / N;
  const res = new Float64Array(n);
  for (let j = 0; j < n; j++) {
    let s = 0, c = 0;
    for (let i = 0; i < m; i++) { const b = B[(rnd() * m) | 0]; s += b[0]; c += b[1]; }
    res[j] = s / c;
  }
  res.sort();
  const q = x => res[Math.min(n - 1, Math.floor(x * n))];
  return { medel: medelv, ki90: [q(0.05), q(0.95)], ki95: [q(0.025), q(0.975)], n: N, block: m };
}
