// v3 (forskning): korrigering för multipla jämförelser.
// holm: Holm–Bonferroni på färdiga p-värden. maxT: gemensam bootstrap där samma block dras för alla jämförelser,
// så att starkt korrelerade modeller (M1A och M1C gör nästan samma prognoser) inte straffas som om de vore oberoende.
import { slump } from './matt.mjs';

export function holm(res, alfa = 0.05) {
  const s = [...res].sort((a, b) => a.p - b.p), m = s.length;
  let fore = 0;
  return s.map((r, i) => { const j = Math.min(1, Math.max(fore, r.p * (m - i))); fore = j; return { ...r, holm: j, signifikantHolm: j < alfa }; });
}

// enheter: [{ block, d: { jämförelse: skillnad | undefined } }]. Statistik per jämförelse: medel över enheter som har den.
// Tvåsidigt p-värde per jämförelse (centrerad bootstrap) och max-T-justerat p-värde.
export function bootstrapTest(enheter, jamforelser, n = 10000, fro = 17) {
  for (const k of jamforelser) if (!enheter.some(e => e.d[k] != null)) throw new Error(`jämförelsen ${k} saknar data`);
  const block = [...new Set(enheter.map(e => e.block))], perBlock = new Map(block.map(b => [b, []]));
  for (const e of enheter) perBlock.get(e.block).push(e);
  const stat = urval => Object.fromEntries(jamforelser.map(k => { let s = 0, c = 0; for (const e of urval) if (e.d[k] != null) { s += e.d[k]; c++; } return [k, c ? s / c : NaN]; }));
  const T0 = stat(enheter), rnd = slump(fro), dragn = [];
  for (let i = 0; i < n; i++) { const u = []; for (let j = 0; j < block.length; j++) u.push(...perBlock.get(block[Math.floor(rnd() * block.length)])); dragn.push(stat(u)); }
  const se = Object.fromEntries(jamforelser.map(k => { const v = dragn.map(x => x[k]), m = v.reduce((a, b) => a + b, 0) / n; return [k, Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / (n - 1))]; }));
  const maxT = dragn.map(x => Math.max(...jamforelser.map(k => Math.abs((x[k] - T0[k]) / se[k]))));
  return jamforelser.map(k => {
    const t = T0[k] / se[k], v = dragn.map(x => x[k] - T0[k]);
    return { jamforelse: k, medel: T0[k], se: se[k], t, enheter: enheter.filter(e => e.d[k] != null).length, block: block.length,
      p: (v.filter(x => Math.abs(x) >= Math.abs(T0[k])).length + 1) / (n + 1), maxT: (maxT.filter(x => x >= Math.abs(t)).length + 1) / (n + 1) };
  });
}
