// Logistisk regression utan konstant (IRLS med litet L2). Första variabeln börjar med vikt 1, resten 0.
const sig = x => 1 / (1 + Math.exp(-x));

export function anpassa(X, y) {
  const k = X[0].length;
  let w = new Array(k).fill(0); w[0] = 1;
  for (let it = 0; it < 30; it++) {
    const g = new Array(k).fill(0), H = Array.from({ length: k }, () => new Array(k).fill(0));
    for (let i = 0; i < X.length; i++) {
      const x = X[i], p = sig(x.reduce((s, v, j) => s + v * w[j], 0)), v = p * (1 - p);
      for (let j = 0; j < k; j++) { g[j] += (p - y[i]) * x[j]; for (let l = 0; l <= j; l++) H[j][l] += v * x[j] * x[l]; }
    }
    for (let j = 0; j < k; j++) { g[j] += 1e-3 * w[j]; H[j][j] += 1e-3; for (let l = 0; l < j; l++) H[l][j] = H[j][l]; }
    const steg = los(H, g);
    w = w.map((v, j) => v - steg[j]);
    if (Math.max(...steg.map(Math.abs)) < 1e-7) break;
  }
  return w;
}

// Gausselimination med pivotering
function los(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[p][i])) p = j;
    [M[i], M[p]] = [M[p], M[i]];
    for (let j = i + 1; j < n; j++) { const f = M[j][i] / M[i][i]; for (let l = i; l <= n; l++) M[j][l] -= f * M[i][l]; }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) { let s = M[i][n]; for (let j = i + 1; j < n; j++) s -= M[i][j] * x[j]; x[i] = s / M[i][i]; }
  return x;
}
