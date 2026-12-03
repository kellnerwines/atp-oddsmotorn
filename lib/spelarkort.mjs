// Spelarkort: läsbar statistik per spelare inför en match (form, underlag, set, turneringen, facit, motstånd).
// Påverkar inte modellen. Varje andel sparas som [vunna, totalt] så att sidan kan visa underlaget, t.ex. 62 % (31/50).
// Räknas på alla matcher i datan (ATP, Challenger och kval, utan walkover) om inget annat sägs.
import { lasCsv } from './csv.mjs';

const RAW = new URL('../data/raw/', import.meta.url).pathname;
export const RUNDNAMN = ['Kval 1', 'Kval 2', 'Kval 3', 'Gruppspel', 'R128', 'R64', 'R32', 'R16', 'Kvartsfinal', 'Semifinal', 'Final'];
const YTNAMN = { hard: 'hardcourt', inomhus: 'inomhus', grus: 'grus', gras: 'gräs' };
const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const LAGTAVLING = ['teamCup', 'atpCup', 'gsCup'];
const ATPNIVA = ['atp', 'gs', '1000', 'og'];

const andel = (xs, villkor = () => true, lyckad = x => x.vann) => {
  const urval = xs.filter(villkor);
  return [urval.filter(lyckad).length, urval.length];
};

// Matchens set från spelarens håll, eller null om resultatet är ofullständigt (uppgivet, felinläst)
function egnaSet(m, vann) {
  if (m.ret || !m.set?.length) return null;
  const set = vann ? m.set : m.set.map(([a, b]) => [b, a]);
  const behov = m.bo5 ? 3 : 2;
  const v = m.set.filter(([a, b]) => a > b).length, f = m.set.length - v;
  return v === behov && f < behov ? set : null;
}

export function skapaKort(matcher, turneringar, ids) {
  const info = Object.fromEntries(lasCsv(RAW + 'players.csv').map(p => [p.code, { hand: p.handedness, land: p.citizenship }]));
  const namn = {};
  const per = Object.fromEntries([...ids].map(id => [id, []]));
  for (const m of matcher) {
    namn[m.a] = m.namnA; namn[m.b] = m.namnB;
    const t = turneringar[m.t] ?? {};
    for (const [id, mot, vann] of [[m.a, m.b, true], [m.b, m.a, false]]) {
      if (!per[id]) continue;
      const set = egnaSet(m, vann);
      per[id].push({
        m, d: m.ds, ar: +m.ds.slice(0, 4), man: +m.ds.slice(4, 6), u: m.u, r: m.r, bo5: m.bo5, vann, mot, set,
        kod: m.t.split('-')[1], land: t.country_code, serie: t.series_id, kat: t.series_category_id, tnamn: t.series_id === 'gs' ? t.name : t.location || t.name,
        ge: vann ? m.ga : m.gb, gm: vann ? m.gb : m.ga, s: vann ? m.sA : m.sB,
      });
    }
  }

  // Djupaste rundan per spelare och turnering i huvudlottningen (lagtävlingar räknas inte)
  function turneringsresultat(xs) {
    const t = new Map();
    for (const x of xs) {
      if (x.r < 3 || LAGTAVLING.includes(x.kat)) continue;
      const k = x.m.t, nu = t.get(k);
      const niva = x.r === 10 && x.vann ? 11 : x.r;
      if (!nu || niva > nu.niva) t.set(k, { niva, ar: x.ar, u: x.u, tnamn: x.tnamn, serie: x.serie, kod: x.kod });
    }
    return [...t.values()];
  }
  const resultatText = r => (r ? `${r.niva === 11 ? 'Titel' : RUNDNAMN[r.niva]} (${r.tnamn ? r.tnamn + ' ' : ''}${r.ar})` : '–');
  const bast = rs => rs.reduce((b, r) => (!b || r.niva > b.niva || (r.niva === b.niva && r.ar > b.ar) ? r : b), null);

  return function kort({ idA, idB, tid, u, atpNiva, nu = new Date() }) {
    const ar = nu.getUTCFullYear(), man = nu.getUTCMonth() + 1, kv = Math.ceil(man / 3);
    const datum = n => new Date(Date.UTC(+n.slice(0, 4), +n.slice(4, 6) - 1, +n.slice(6, 8)));
    const inom = (x, dagar) => (nu - datum(x.d)) / 864e5 <= dagar;
    const t = turneringar[tid] ?? {}, kod = tid?.split('-')[1];
    const xsA = per[idA] ?? [], xsB = per[idB] ?? [];

    function spelare(xs, mot) {
      const motInfo = info[mot] ?? {};
      const yta12 = xs.filter(x => x.u === u && inom(x, 365));
      const alla12 = xs.filter(x => inom(x, 365));
      const set24 = xs.filter(x => x.set && inom(x, 730));
      const bo3 = set24.filter(x => !x.bo5), bo5 = xs.filter(x => x.set && x.bo5);
      const tre = bo3.filter(x => x.set.length === 3);
      const forlorat1 = set24.filter(x => x.set[0][0] < x.set[0][1]);
      const tb = set24.flatMap(x => x.set.filter(([a, b]) => a + b === 13 && Math.max(a, b) === 7));
      const games = ys => [ys.reduce((s, x) => s + (x.ge ?? 0), 0), ys.reduce((s, x) => s + (x.ge ?? 0) + (x.gm ?? 0), 0), ys.length];
      const snitt = (ys, k) => [ys.reduce((s, x) => s + (x[k] ?? 0), 0), ys.length];
      const statYta = yta12.filter(x => x.s);
      const summa = (ys, a, b) => [ys.reduce((s, x) => s + x.s[a], 0), ys.reduce((s, x) => s + x.s[b], 0), ys.length];
      const rs = turneringsresultat(xs);
      const niva = r => (atpNiva ? ATPNIVA.includes(r.serie) : r.serie === 'ch');
      const facit = yta => {
        const ys = rs.filter(r => r.u === yta && niva(r));
        return { n: ys.length, kf: ys.filter(r => r.niva >= 8).length, sf: ys.filter(r => r.niva >= 9).length, f: ys.filter(r => r.niva >= 10).length, t: ys.filter(r => r.niva === 11).length };
      };
      const iTurn = xs.filter(x => x.kod === kod && x.m.t !== tid);
      const veckan = xs.filter(x => x.m.t === tid).map(x => `${x.vann ? 'V' : 'F'} ${RUNDNAMN[x.r]} mot ${namn[x.mot] ?? x.mot}`);
      const titlar = a => rs.filter(r => r.ar === a && r.niva === 11).length;
      return {
        form: {
          iAr: andel(xs, x => x.ar === ar), manad: andel(xs, x => x.ar === ar && x.man === man),
          kvartal: andel(xs, x => x.ar === ar && Math.ceil(x.man / 3) === kv), ifjol: andel(xs, x => x.ar === ar - 1),
          titlarIAr: titlar(ar), titlarIfjol: titlar(ar - 1), senaste: xs.slice(-10).map(x => (x.vann ? 'V' : 'F')).join(''),
        },
        yta: {
          karriar: andel(xs, x => x.u === u), m12: andel(yta12),
          gamesVunna: snitt(yta12, 'ge'), gamesForlorade: snitt(yta12, 'gm'), gameAndel: games(yta12), gameAndelAlla: games(alla12),
          serve: statYta.length ? summa(statYta, 'svptW', 'svpt') : null, retur: statYta.length ? summa(statYta, 'rtptW', 'rtpt') : null,
          bast: resultatText(bast(rs.filter(r => r.u === u && niva(r)))),
        },
        set: {
          bo3: andel(bo3), rakaBo3: andel(bo3, () => true, x => x.vann && x.set.length === 2), treSet: andel(bo3, () => true, x => x.set.length === 3),
          avgorande: andel(tre), forstaSet: andel(set24, () => true, x => x.set[0][0] > x.set[0][1]), vandning: andel(forlorat1),
          tiebreak: [tb.filter(([a, b]) => a > b).length, tb.length],
          bo5: andel(bo5), rakaBo5: andel(bo5, () => true, x => x.vann && x.set.length === 3),
          fyraSet: andel(bo5, () => true, x => x.set.length === 4), femSet: andel(bo5, () => true, x => x.set.length === 5),
          femteSet: andel(bo5.filter(x => x.set.length === 5)),
        },
        turnering: {
          tidigare: andel(iTurn), bast: resultatText(bast(rs.filter(r => r.kod === kod && r.ar < ar))), veckan,
          land: andel(xs, x => x.land === t.country_code), gs: resultatText(bast(rs.filter(r => r.serie === 'gs'))),
        },
        facit: Object.fromEntries(Object.keys(YTNAMN).map(y => [y, facit(y)])),
        motstand: {
          nation: andel(xs, x => motInfo.land && info[x.mot]?.land === motInfo.land),
          vanster: andel(xs, x => info[x.mot]?.hand === 'Left-Handed'), hoger: andel(xs, x => info[x.mot]?.hand === 'Right-Handed'),
        },
        hand: info[xs === xsA ? idA : idB]?.hand || null, land: info[xs === xsA ? idA : idB]?.land || null,
      };
    }

    const mot = xsA.filter(x => x.mot === idB);
    const res = x => (x.m.ret ? (x.m.set.map(s => s.join('-')).join(' ') + ' upg.') : x.m.set.map(s => s.join('-')).join(' '));
    return {
      ctx: { ar, manad: MANAD[man - 1], kvartal: kv, yta: YTNAMN[u], turnering: t.location || t.name || null, land: t.country_code ?? null, atpNiva,
        motLandA: info[idB]?.land ?? null, motLandB: info[idA]?.land ?? null, handA: info[idA]?.hand || null, handB: info[idB]?.hand || null },
      A: spelare(xsA, idB), B: spelare(xsB, idA),
      h2h: {
        a: mot.filter(x => x.vann).length, b: mot.filter(x => !x.vann).length,
        moten: mot.slice(-8).reverse().map(x => ({ ar: x.ar, turnering: x.tnamn, runda: RUNDNAMN[x.r], u: x.u, vann: x.vann ? 'A' : 'B', res: res(x) })),
      },
    };
  };
}
