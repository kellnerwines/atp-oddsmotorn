// Avgör ett spel mot matchens resultat (mt från lib/data.mjs; A i mt är vinnaren).
// Ger 'vinst', 'forlust', 'ogiltigt' (uppgivet/oavgjort på hel linje) eller 'kan inte avgöras'
export function avgor(s, mt) {
  if (mt.ret) return 'ogiltigt';
  const hemmaVann = mt.a === s.idA;
  const set = hemmaVann ? mt.set : mt.set.map(([a, b]) => [b, a]);
  const [gh, gb] = hemmaVann ? [mt.ga, mt.gb] : [mt.gb, mt.ga];
  const sh = set.filter(x => x[0] > x[1]).length, sb = set.length - sh;
  const arHemma = s.utfall === s.hemma, l = s.linje;
  const ou = v => (v === l ? 'ogiltigt' : (s.utfall === 'Over') === (v > l) ? 'vinst' : 'forlust');
  const vf = b => (b ? 'vinst' : 'forlust');
  const hcp = (egna, andra) => (egna - andra + l === 0 ? 'ogiltigt' : vf(egna - andra + l > 0));
  switch (s.marknad) {
    case 'Match Odds': return vf(arHemma === hemmaVann);
    case 'Set 1': return set[0] ? vf(arHemma === set[0][0] > set[0][1]) : 'kan inte avgöras';
    case 'Set 2': return set[1] ? vf(arHemma === set[1][0] > set[1][1]) : 'kan inte avgöras';
    case 'Set Betting': return vf(s.utfall === `${sh}-${sb}`);
    case 'Total Sets': return ou(set.length);
    case 'Total Games': return ou(gh + gb);
    case 'Total Games - Set 1': return set[0] ? ou(set[0][0] + set[0][1]) : 'kan inte avgöras';
    case 'Game Handicap': return arHemma ? hcp(gh, gb) : hcp(gb, gh);
    case 'Set Handicap': return arHemma ? hcp(sh, sb) : hcp(sb, sh);
  }
  if (s.marknad.startsWith('Total games won by')) return ou(s.marknad.includes(s.hemma) ? gh : gb);
  return 'kan inte avgöras'; // t.ex. första servegamet – kräver poäng-för-poäng-data
}
