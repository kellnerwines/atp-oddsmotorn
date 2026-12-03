// Kopplar ett spelarnamn från en oddssajt till ett spelar-id i profilerna.
// Först exakt (utan accenter och skiljetecken), sedan efternamn + första bokstav i förnamnet.
// Vid flera träffar vinner den som spelat senast.
export const normalisera = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z ]/g, ' ').replace(/\s+/g, ' ').trim();

export function skapaUppslag(spelare) {
  const exakt = new Map(), kort = new Map();
  const lagg = (karta, nyckel, p) => {
    const f = karta.get(nyckel);
    if (!f || p.senast > f.senast) karta.set(nyckel, p);
  };
  for (const p of Object.values(spelare)) {
    if (!p.namn) continue;
    const n = normalisera(p.namn).split(' ');
    lagg(exakt, n.join(' '), p);
    lagg(kort, `${n.at(-1)} ${n[0][0]}`, p);
    if (n.length > 2) lagg(kort, `${n.slice(1).join(' ')} ${n[0][0]}`, p);
  }
  return namn => {
    // Kambi skriver ibland "Efternamn, Förnamn"
    const vand = namn.includes(',') ? namn.split(',').map(s => s.trim()).reverse().join(' ') : namn;
    const n = normalisera(vand).split(' ');
    return exakt.get(n.join(' ')) ?? kort.get(`${n.at(-1)} ${n[0][0]}`) ?? kort.get(`${n.slice(1).join(' ')} ${n[0][0]}`) ?? null;
  };
}
