// Kandidat-features för experimenten (A minus B, så att ingen konstant behövs). Delas av matchvinnare.mjs och kambi.mjs.
export const lg = p => { const q = Math.min(0.995, Math.max(0.005, p)); return Math.log(q / (1 - q)); };
export const sig = x => 1 / (1 + Math.exp(-x));
export const atp = r => ['atp', '1000', 'gs', 'og'].includes(r.niva);
const d = (r, f) => { const a = f(r.A), b = f(r.B); return a == null || b == null ? 0 : a - b; };
const eloD = (x, y) => (x - y) / 400 * Math.LN10;
const fyll = (v, s) => (v == null ? s : v);

// Kandidater: namn → funktion som ger extra variabler (alla som A minus B, så att ingen konstant behövs)
export const KAND = {
  'Elo med gamemarginal': r => [lg(r.eloMov)],
  'Elo med gamemarginal (underlag)': r => [lg(r.eloMov), lg(r.eloMovYta)],
  'Elo med K efter nivå': r => [lg(r.eloNiva)],
  'Elo med startnivå efter nivå': r => [lg(r.eloStart), lg(r.eloStartYta)],
  'Elo snabbare K': r => [lg(r.eloSnabb)],
  'Underlagsblandning fri (Elo totalt + underlag)': r => [eloD(r.A.eloStd, r.B.eloStd), eloD(r.A.eloYta, r.B.eloYta)],
  'Poängmodell och Elo fritt viktade': r => [lg(r.poang), lg(r.elo)],
  'Vila/uppehåll': r => [d(r, s => Math.log(1 + s.vila)), d(r, s => +(s.vila > 60)), d(r, s => +(s.vila > 180))],
  'Matcher senaste 30 dagar': r => [d(r, s => s.matcher30)],
  'Trötthet i turneringen (matcher, minuter)': r => [d(r, s => s.iTurn), d(r, s => s.minTurn / 60), d(r, s => s.minForra / 60)],
  'Kvalade in': r => [d(r, s => s.kval)],
  'Resa (ny världsdel inom 10 dagar)': r => [d(r, s => s.resa)],
  'Ålder': r => [d(r, s => fyll(s.alder, 26) - 26), d(r, s => (fyll(s.alder, 26) - 26) ** 2 / 10)],
  'Erfarenhet (antal matcher)': r => [d(r, s => s.erf)],
  'Hemmaplan': r => [d(r, s => s.hemma)],
  'Vänsterhänt': r => [d(r, s => fyll(s.vanster, 0))],
  'Längd': r => [d(r, s => s.langd == null ? null : (s.langd - 185) / 10)],
  'Form (Elo-residual senaste 10)': r => [d(r, s => s.form)],
  'Uppgav nyss (30 d)': r => [d(r, s => s.retNyss)],
  'Inbördes möten': r => [Math.sign(r.h2h) * Math.log1p(Math.abs(r.h2h))],
  'Banans fart × servestyrka': r => [r.fart * 10 * (r.A.sv - r.B.sv - (r.A.rt - r.B.rt)), r.fart * 10 * (r.A.sv - r.B.sv)],
};
export const KOMBO = ['Elo med gamemarginal (underlag)', 'Elo med startnivå efter nivå', 'Vila/uppehåll', 'Ålder', 'Trötthet i turneringen (matcher, minuter)',
  'Hemmaplan', 'Form (Elo-residual senaste 10)', 'Uppgav nyss (30 d)', 'Kvalade in', 'Erfarenhet (antal matcher)', 'Matcher senaste 30 dagar', 'Inbördes möten', 'Banans fart × servestyrka'];
KAND['Allt som hjälpte (kombination)'] = r => KOMBO.flatMap(k => KAND[k](r));

