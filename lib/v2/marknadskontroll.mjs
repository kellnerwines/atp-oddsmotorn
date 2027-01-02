// v3 (forskning): är en Kambi-marknad fullständig? Bara fullständiga marknader får marginaljusteras och jämföras.
// Produktionens jamfor() kräver bara minst två öppna utfall; det räcker inte för setresultat (fyra eller sex utfall).
// marknad = { marknad, utfall: [{ namn, linje, odds }] }, hemma/borta = spelarnamn, bo5 = bäst av 5
// → { ok, orsak }

const SETRES = { false: ['2-0', '2-1', '1-2', '0-2'], true: ['3-0', '3-1', '3-2', '2-3', '1-3', '0-3'] };

export function kontrolleraMarknad(m, hemma, borta, bo5) {
  const u = m.utfall ?? [];
  if (!u.length) return { ok: false, orsak: 'inga utfall' };
  if (u.some(o => !(o.odds > 1) || !Number.isFinite(o.odds))) return { ok: false, orsak: 'ogiltiga odds' };
  const namn = u.map(o => `${o.namn}|${o.linje}`);
  if (new Set(namn).size !== namn.length) return { ok: false, orsak: 'dubbla utfall' };
  const spelare = new Set([hemma, borta]);
  const mk = m.marknad;
  if (mk === 'Set Betting') {
    const mal = SETRES[!!bo5], har = new Set(u.map(o => o.namn));
    if (u.some(o => !mal.includes(o.namn))) return { ok: false, orsak: 'okänt setresultat (fel format?)' };
    return har.size === mal.length ? { ok: true } : { ok: false, orsak: `setresultat: ${har.size} av ${mal.length} utfall öppna` };
  }
  if (mk === 'Most Games') return u.length === 3 ? { ok: true } : { ok: false, orsak: 'Most Games: saknar utfall' };
  if (u.length !== 2) return { ok: false, orsak: u.length === 1 ? 'bara ett öppet utfall' : 'fel antal utfall' };
  const [a, b] = u;
  // Över/under: Over + Under på samma linje
  if (new Set(u.map(o => o.namn)).has('Over') || new Set(u.map(o => o.namn)).has('Under')) {
    if (!(new Set(u.map(o => o.namn)).size === 2 && u.every(o => o.namn === 'Over' || o.namn === 'Under'))) return { ok: false, orsak: 'över/under: saknar sida' };
    return a.linje === b.linje && a.linje != null ? { ok: true } : { ok: false, orsak: 'över/under: olika linjer' };
  }
  if (new Set(u.map(o => o.namn)).has('Yes') || new Set(u.map(o => o.namn)).has('No')) return u.every(o => o.namn === 'Yes' || o.namn === 'No') && a.namn !== b.namn ? { ok: true } : { ok: false, orsak: 'ja/nej: saknar sida' };
  // Tvåvägs mellan spelarna: matchvinnare, set 1/2/3 och handicap
  if (!(spelare.has(a.namn) && spelare.has(b.namn) && a.namn !== b.namn)) return { ok: false, orsak: 'spelarnamnen stämmer inte med matchen' };
  if (mk.includes('Handicap')) return a.linje != null && b.linje != null && Math.abs(a.linje + b.linje) < 1e-9 ? { ok: true } : { ok: false, orsak: 'handicap: linjerna är inte motsatta' };
  return { ok: true };
}

// Marginaljustering: proportionell (produktionen), additiv eller potens (Shin-liknande, p_i = (1/o_i)^k med Σ = 1)
export function utanMarginal(odds, metod = 'proportionell') {
  const q = odds.map(o => 1 / o), M = q.reduce((a, b) => a + b, 0);
  if (metod === 'proportionell') return q.map(x => x / M);
  if (metod === 'additiv') return q.map(x => x - (M - 1) / q.length);
  if (metod === 'potens') {
    let lo = 1, hi = 3;
    for (let i = 0; i < 60; i++) { const k = (lo + hi) / 2; if (q.reduce((a, x) => a + x ** k, 0) > 1) lo = k; else hi = k; }
    const k = (lo + hi) / 2; return q.map(x => x ** k);
  }
  throw new Error(`okänd marginalmetod ${metod}`);
}

// Prognosfilerna sparar jämförda utfall som en platt lista. Gruppera tillbaka till marknader: handicap på
// hemmaspelarens linje (Kambi har både +1,5/−1,5 och −1,5/+1,5), setresultat som en marknad, övriga per linje.
export function grupperaPrognos(m) {
  const g = new Map();
  for (const x of m.marknader) {
    const hl = x.marknad.includes('Handicap') ? (x.utfall === m.hemma ? x.linje : -x.linje) : x.linje;
    const k = x.marknad === 'Set Betting' ? x.marknad : `${x.marknad}|${hl}`;
    if (!g.has(k)) g.set(k, { marknad: x.marknad, hemmaLinje: hl, utfall: [] });
    g.get(k).utfall.push({ namn: x.utfall, linje: x.linje, odds: x.odds });
  }
  return [...g.values()];
}
