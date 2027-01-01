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

// Grönt spel: minst 5 % värde och odds högst 3,5, och bara utfallet med högst värde i matchen.
// Långa odds och flera spel i samma match har gått sämst hittills (backtest 2026-12-09).
// Från 2026-12-15 bara set-marknaderna (test): på 128 matcher var modellen sämre än Kambi på matchvinnare och
// games men lite bättre på set handicap och antal set – det enda som hållit sedan första genomgången.
export const GRON = { varde: 0.05, maxOdds: 3.5, marknader: ['Set Handicap', 'Total Sets'] };
export function gront(marknader) {
  let b = null;
  for (const x of marknader) if (GRON.marknader.includes(x.marknad) && x.varde >= GRON.varde && x.odds <= GRON.maxOdds && (!b || x.varde > b.varde)) b = x;
  return b;
}

// Varningsregel för testet med set-marknaderna (från 2026-12-15): när minst 300 spel är avgjorda och avkastningen
// ligger mer än två medelfel under noll varnar sidan tydligt. Spelen fortsätter att visas – beslutet tas av en människa.
export const VARNING = { fran: '2026-12-15', minSpel: 300 };
export function testlage(spel) {
  const u = spel.filter(s => s.regel === 3 && s.flaggad >= VARNING.fran && GRON.marknader.includes(s.marknad)
    && (s.resultat === 'vinst' || s.resultat === 'forlust'));
  const v = u.map(s => (s.resultat === 'vinst' ? s.odds - 1 : -1)), n = v.length;
  if (!n) return { n, roi: null, se: null, varning: false, minSpel: VARNING.minSpel };
  const roi = v.reduce((a, b) => a + b, 0) / n, se = Math.sqrt(v.reduce((a, b) => a + (b - roi) ** 2, 0) / n / n);
  return { n, roi, se, varning: n >= VARNING.minSpel && roi + 2 * se < 0, minSpel: VARNING.minSpel };
}

// Modellens chans vägd mot Kambis i logit-skala: vikt 1 = bara modellen, 0 = bara Kambi.
// Vikten skattas av kalibrera.mjs ur hur modellen och Kambi har träffat hittills.
export function vag(p, kambiP, vikt) {
  if (vikt >= 1 || !(kambiP > 0 && kambiP < 1)) return p;
  const kl = x => Math.min(Math.max(x, 1e-4), 1 - 1e-4), lg = x => Math.log(kl(x) / (1 - kl(x)));
  return 1 / (1 + Math.exp(-(vikt * lg(p) + (1 - vikt) * lg(kambiP))));
}

// Jämför modell och marknad för alla utfall i en match. modellP är den vägda chansen, radP modellens egen.
export function jamfor(f, hemma, borta, marknader, vikt = 1) {
  const ut = [];
  for (const mm of marknader) {
    // Har Kambi stängt ena sidan finns bara ett utfall kvar, och då blir Kambis chans 100 % efter att marginalen
    // räknats bort. Sådana marknader går inte att jämföra med (gav tidigare modellens ovägda chans och falskt värde).
    if (mm.utfall.length < 2) continue;
    const marginal = mm.utfall.reduce((s, o) => s + 1 / o.odds, 0);
    for (const o of mm.utfall) {
      const ra = modellP(f, hemma, borta, mm.marknad, o.namn, o.linje);
      if (ra == null || !(o.odds > 1) || ra <= 0) continue;
      const kp = 1 / o.odds / marginal, p = vag(ra, kp, vikt);
      ut.push({
        marknad: mm.marknad, utfall: o.namn, linje: o.linje, odds: o.odds,
        marknadP: +kp.toFixed(4), modellP: +p.toFixed(4), radP: +ra.toFixed(4), modellOdds: +(1 / p).toFixed(2),
        varde: +(p * o.odds - 1).toFixed(4),
      });
    }
  }
  return ut;
}
