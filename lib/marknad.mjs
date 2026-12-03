// Modellens sannolikhet för ett utfall i en Kambi-marknad, räknad ur matchens fördelningar (f).
// Används av prediktera.mjs och kopieras in i dashboarden (bygg-dashboard.mjs), så att knappen för
// färska odds kan räkna om värdet i webbläsaren – även när Kambi har flyttat en linje.
// Får därför inte importera något.

export function overP(d, l) {
  let s = 0;
  for (const k in d) if (+k > l) s += d[k];
  return s;
}

// f: { matchA, set1A, set2A, setResultat, setDiff, antalSet, totalGames, gameDiff, gamesA, gamesB, set1Games, hallA, hallB }
// Returnerar null för marknader modellen inte kan räkna på.
export function modellP(f, hemma, borta, marknad, utfall, linje) {
  const arA = utfall === hemma;
  const ou = d => (utfall === 'Over' ? overP(d, linje) : 1 - overP(d, linje));
  const vem = marknad.includes(hemma) ? 'A' : marknad.includes(borta) ? 'B' : null;
  switch (marknad) {
    case 'Match Odds': return arA ? f.matchA : 1 - f.matchA;
    case 'Set 1': return arA ? f.set1A : 1 - f.set1A;
    case 'Set 2': return arA ? f.set2A : 1 - f.set2A;
    case 'Set Betting': return f.setResultat[utfall] ?? null;
    case 'Total Sets': return ou(f.antalSet);
    case 'Total Games': return ou(f.totalGames);
    case 'Total Games - Set 1': return ou(f.set1Games);
    case 'Game Handicap': return arA ? overP(f.gameDiff, -linje) : 1 - overP(f.gameDiff, linje);
    case 'Set Handicap': return arA ? overP(f.setDiff, -linje) : 1 - overP(f.setDiff, linje);
  }
  if (marknad.startsWith('Total games won by') && vem) return ou(vem === 'A' ? f.gamesA : f.gamesB);
  if (marknad.endsWith('to win their first Service Game') && vem) {
    const h = vem === 'A' ? f.hallA : f.hallB;
    return utfall === 'Yes' ? h : utfall === 'No' ? 1 - h : null;
  }
  return null;
}

// Kambis betoffer-svar → marknader i projektets format
export function kambiMarknader(betOffers) {
  return betOffers.map(b => ({
    marknad: b.criterion.englishLabel, typ: b.betOfferType.englishName,
    utfall: b.outcomes.filter(o => o.status === undefined || o.status === 'OPEN')
      .map(o => ({ namn: o.englishLabel, linje: o.line != null ? o.line / 1000 : null, odds: o.odds / 1000 })),
  })).filter(m => m.utfall.length);
}

// Jämför modell och marknad för alla utfall i en match
export function jamfor(f, hemma, borta, marknader) {
  const ut = [];
  for (const mm of marknader) {
    const marginal = mm.utfall.reduce((s, o) => s + 1 / o.odds, 0);
    for (const o of mm.utfall) {
      const p = modellP(f, hemma, borta, mm.marknad, o.namn, o.linje);
      if (p == null || !(o.odds > 1) || p <= 0) continue;
      ut.push({
        marknad: mm.marknad, utfall: o.namn, linje: o.linje, odds: o.odds,
        marknadP: +(1 / o.odds / marginal).toFixed(4), modellP: +p.toFixed(4), modellOdds: +(1 / p).toFixed(2),
        varde: +(p * o.odds - 1).toFixed(4),
      });
    }
  }
  return ut;
}
