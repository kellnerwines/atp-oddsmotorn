// Spelarkort: läsbar statistik per spelare inför en match (form, underlag, set, turneringen, facit, motstånd,
// motståndarens Elo-rank och ålder, geografi, härledda spelartyper och fysik: frånvaro, återkomst, matchtid, vilodagar).
// Påverkar inte modellen. Varje andel sparas som [vunna, totalt] så att sidan kan visa underlaget, t.ex. 62 % (31/50).
// Räknas på alla matcher i datan (ATP, Challenger och kval, utan walkover) om inget annat sägs.
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { lasCsv } from './csv.mjs';
import { normalisera } from './namn.mjs';

const RAW = new URL('../data/raw/', import.meta.url).pathname;
const RANKMAPP = new URL('../data/ranking/', import.meta.url).pathname;

// Officiella ATP-listor som hämtats (hamta-ranking.mjs), en per vecka: [{ dag, namn → rank }]
function lasRankinglistor() {
  if (!existsSync(RANKMAPP)) return [];
  return readdirSync(RANKMAPP).filter(f => /^\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort().map(f => {
    const r = JSON.parse(readFileSync(RANKMAPP + f, 'utf8'));
    return { dag: Date.parse(r.datum) / 864e5, karta: new Map(r.spelare.map(x => [normalisera(x.namn), x.rank])) };
  });
}
export const RUNDNAMN = ['Kval 1', 'Kval 2', 'Kval 3', 'Gruppspel', 'R128', 'R64', 'R32', 'R16', 'Kvartsfinal', 'Semifinal', 'Final'];
const YTNAMN = { hard: 'hardcourt', inomhus: 'inomhus', grus: 'grus', gras: 'gräs' };
const MANAD = ['januari', 'februari', 'mars', 'april', 'maj', 'juni', 'juli', 'augusti', 'september', 'oktober', 'november', 'december'];
const LAGTAVLING = ['teamCup', 'atpCup', 'gsCup'];
const ATPNIVA = ['atp', 'gs', '1000', 'og'];
const RANKGRANS = [5, 20, 50, 100];

// Turneringsland (IOC-kod) → region. Nordamerika omfattar Mellanamerika och Karibien, Mellanöstern omfattar Turkiet.
const REGION = {};
for (const [r, koder] of Object.entries({
  Norden: 'SWE DEN FIN NOR ISL',
  Västeuropa: 'GBR IRL FRA BEL NED LUX GER AUT SUI MON LIE',
  Sydeuropa: 'ESP POR ITA GRE SMR AND MLT CYP',
  Östeuropa: 'POL CZE SVK HUN ROU BUL SRB CRO SLO BIH MKD MDA UKR RUS BLR LTU LAT EST GEO MNE ALB ARM AZE',
  Nordamerika: 'USA CAN MEX BER CRC DOM ESA GLP JAM PAN PUR GUA BAH',
  Sydamerika: 'ARG BOL BRA CHI COL ECU PAR PER URU VEN',
  Mellanöstern: 'TUR BRN IRI ISR KSA QAT UAE KUW OMA',
  Asien: 'CHN HKG IND JPN KAZ KOR MAS PAK PHI SGP THA TPE UZB VIE INA SRI',
  Oceanien: 'AUS NZL CAL',
  Afrika: 'CIV COD EGY MAR RSA RWA TUN NGR KEN ALG',
})) for (const k of koder.split(' ')) REGION[k] = r;
export const REGIONER = [...new Set(Object.values(REGION))];

// Härledda spelartyper (våra egna etiketter, inte officiella). Bygger på karriärens statistik:
// servespelare/returspelare = topp 20 % i vunna poäng på serve/retur, nätspelare = topp 15 % i andel poäng vid nät
// (nätdata finns bara från 2025), grusspecialist/snabbt underlag = minst 10 procentenheter bättre vinstandel på
// grus än på övriga underlag eller tvärtom. Ingen av dem = allround.
export const TYPER = ['servespelare', 'returspelare', 'natspelare', 'grusspecialist', 'snabbtUnderlag', 'allround'];
function harledTyper(matcher) {
  const s = {};
  const p = id => (s[id] ??= { svW: 0, sv: 0, rtW: 0, rt: 0, stat: 0, nat: 0, poang: 0, natM: 0, gV: 0, gN: 0, oV: 0, oN: 0 });
  for (const m of matcher) {
    for (const [id, sida, vann] of [[m.a, m.sA, 1], [m.b, m.sB, 0]]) {
      const x = p(id);
      if (!m.ret) { if (m.u === 'grus') { x.gN++; x.gV += vann; } else { x.oN++; x.oV += vann; } }
      if (!sida) continue;
      x.stat++; x.svW += sida.svptW; x.sv += sida.svpt; x.rtW += sida.rtptW; x.rt += sida.rtpt;
      if (sida.nat > 0 && sida.poang > 0) { x.natM++; x.nat += sida.nat; x.poang += sida.poang; }
    }
  }
  const kvantil = (vals, q) => { const v = vals.sort((a, b) => a - b); return v[Math.floor(q * (v.length - 1))]; };
  const medStat = Object.values(s).filter(x => x.stat >= 30);
  const gSv = kvantil(medStat.map(x => x.svW / x.sv), 0.8), gRt = kvantil(medStat.map(x => x.rtW / x.rt), 0.8);
  const medNat = Object.values(s).filter(x => x.natM >= 15);
  const gNat = medNat.length >= 50 ? kvantil(medNat.map(x => x.nat / x.poang), 0.85) : Infinity;
  const typer = {};
  for (const [id, x] of Object.entries(s)) {
    const t = [];
    if (x.stat >= 30 && x.svW / x.sv >= gSv) t.push('servespelare');
    if (x.stat >= 30 && x.rtW / x.rt >= gRt) t.push('returspelare');
    if (x.natM >= 15 && x.nat / x.poang >= gNat) t.push('natspelare');
    if (x.gN >= 20 && x.oN >= 20) {
      const diff = x.gV / x.gN - x.oV / x.oN;
      if (diff >= 0.1) t.push('grusspecialist'); else if (diff <= -0.1) t.push('snabbtUnderlag');
    }
    if (!t.length && x.stat >= 30) t.push('allround');
    typer[id] = t;
  }
  return typer;
}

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

const DAG = s => Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)) / 864e5;
const PAUSER = [['v1', 8, 27], ['m1', 28, 89], ['m3', 90, 179], ['m6', 180, Infinity]];

// handelser: Kambi-matcher [{ start (ISO), a, b }] sparade sedan 2026-12-03. Datan har bara turneringens startdatum,
// så matchens riktiga dag tas från Kambis starttid när samma par finns där – underlaget för vilodagar växer framåt.
export function skapaKort(matcher, turneringar, ids, handelser = []) {
  const parDag = new Map();
  for (const h of handelser) {
    const k = [h.a, h.b].sort().join('|'), dag = Math.floor(Date.parse(h.start) / 864e5);
    if (!parDag.has(k)) parDag.set(k, new Set());
    parDag.get(k).add(dag);
  }
  const dateraMatch = m => {
    const dagar = parDag.get([m.a, m.b].sort().join('|'));
    if (!dagar) return null;
    for (const d of dagar) if (d >= m.d - 3 && d <= m.d + 16) return d;
    return null;
  };
  const info = Object.fromEntries(lasCsv(RAW + 'players.csv').map(p => [p.code, { hand: p.handedness, land: p.citizenship }]));
  const namn = {};
  const per = Object.fromEntries([...ids].map(id => [id, []]));
  const typer = harledTyper(matcher);
  // Löpande Elo (FiveThirtyEight-formeln, alla underlag) och en rankning varje vecka bland spelare med match
  // senaste året. Motståndarens rank vid matchtillfället sparas, eftersom datan saknar officiell ATP-ranking.
  const elo = new Map(), senast = new Map();
  let rank = new Map(), rankDag = -Infinity;
  // ATP-rank vid matchen: närmaste officiella lista inom tio dagar (historiken byggs upp vecka för vecka)
  const listor = lasRankinglistor();
  const atpRank = (id, dag) => {
    let bast = null;
    for (const l of listor) if (Math.abs(l.dag - dag) <= 10 && (!bast || Math.abs(l.dag - dag) < Math.abs(bast.dag - dag))) bast = l;
    return bast?.karta.get(normalisera(namn[id] ?? '')) ?? null;
  };
  const rankaOm = d => {
    rank = new Map([...elo].filter(([id]) => d - senast.get(id) <= 365).sort((a, b) => b[1].r - a[1].r).map(([id], i) => [id, i + 1]));
    rankDag = d;
  };
  for (const m of matcher) {
    if (m.d - rankDag >= 7) rankaOm(m.d);
    namn[m.a] = m.namnA; namn[m.b] = m.namnB;
    const t = turneringar[m.t] ?? {};
    for (const [id, mot, vann] of [[m.a, m.b, true], [m.b, m.a, false]]) {
      if (!per[id]) continue;
      const set = egnaSet(m, vann);
      per[id].push({
        m, d: m.ds, ar: +m.ds.slice(0, 4), man: +m.ds.slice(4, 6), u: m.u, r: m.r, bo5: m.bo5, vann, mot, set,
        kod: m.t.split('-')[1], land: t.country_code, serie: t.series_id, kat: t.series_category_id, tnamn: t.series_id === 'gs' ? t.name : t.location || t.name,
        ge: vann ? m.ga : m.gb, gm: vann ? m.gb : m.ga, s: vann ? m.sA : m.sB,
        motRank: rank.get(mot) ?? null, motAtp: atpRank(mot, m.d), min: m.min, dag: dateraMatch(m),
        slut: t.finish_dtm ? DAG(t.finish_dtm) : m.d + 6, motAlder: vann ? m.aldB : m.aldA, region: REGION[t.country_code] ?? null,
      });
    }
    const a = elo.get(m.a) ?? { r: 1500, n: 0 }, b = elo.get(m.b) ?? { r: 1500, n: 0 };
    const e = 1 / (1 + 10 ** ((b.r - a.r) / 400)), skala = m.ret ? 0.5 : 1;
    a.r += skala * 250 / (a.n + 5) ** 0.4 * (1 - e); b.r -= skala * 250 / (b.n + 5) ** 0.4 * (1 - e);
    a.n++; b.n++;
    elo.set(m.a, a); elo.set(m.b, b); senast.set(m.a, m.d); senast.set(m.b, m.d);
  }
  rankaOm(matcher.at(-1).d);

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
  // Per turnering i huvudlottningen: förlorade spelaren sin första match där?
  function forstaMatch(xs) {
    const t = new Map();
    for (const x of xs) {
      if (x.r < 3 || LAGTAVLING.includes(x.kat)) continue;
      const nu = t.get(x.m.t);
      if (!nu || x.r < nu.r) t.set(x.m.t, { r: x.r, ut: !x.vann, serie: x.serie, d: x.d });
    }
    return [...t.values()];
  }
  const resultatText = r => (r ? `${r.niva === 11 ? 'Titel' : RUNDNAMN[r.niva]} (${r.tnamn ? r.tnamn + ' ' : ''}${r.ar})` : '–');
  const bast = rs => rs.reduce((b, r) => (!b || r.niva > b.niva || (r.niva === b.niva && r.ar > b.ar) ? r : b), null);

  // Fysik: turneringarna i ordning, uppehållet före var och en, återkomster, veckan efter en djup turnering,
  // föregående matchs längd och vilodagar (bara daterade matcher)
  function fysik(xs, tid, start, inom) {
    const turn = [];
    for (const x of xs) {
      let t = turn.at(-1);
      if (!t || t.id !== x.m.t) turn.push(t = { id: x.m.t, start: x.m.d, slut: x.slut, xs: [], djup: 0, d: x.d });
      t.xs.push(x);
      if (x.r >= 3) t.djup = Math.max(t.djup, x.r === 10 && x.vann ? 11 : x.r);
    }
    turn.forEach((t, i) => { t.paus = i ? t.start - turn[i - 1].slut : null; });
    const vinster = ts => [ts.reduce((s, t) => s + t.xs.filter(x => x.vann).length, 0), ts.reduce((s, t) => s + t.xs.length, 0)];
    const tidigare = turn.filter(t => t.id !== tid);
    const efterPaus = Object.fromEntries(PAUSER.map(([k, a, b]) => [k, vinster(tidigare.filter(t => t.paus >= a && t.paus <= b))]));
    // Återkomster efter mer än ett halvår: antal turneringar till första kvartsfinalen i en huvudlottning
    const comebacks = [];
    turn.forEach((t, i) => {
      if (!(t.paus >= 180)) return;
      let n = null;
      for (let j = i; j < turn.length && (j === i || !(turn[j].paus >= 180)); j++) if (turn[j].djup >= 8) { n = j - i + 1; break; }
      comebacks.push({ ar: +t.d.slice(0, 4), turneringar: n, sedan: turn.length - i });
    });
    const efterDjup = vinster(tidigare.filter((t, i) => i && tidigare[i - 1].djup >= 9 && t.start - tidigare[i - 1].start <= 8));
    // Föregående match i samma turnering (bäst av 3): lång eller kort
    const foreg = { lang: [0, 0], mellan: [0, 0], kort: [0, 0] };
    for (const t of tidigare) for (let i = 1; i < t.xs.length; i++) {
      const f = t.xs[i - 1], x = t.xs[i];
      if (!f.min || f.bo5 || x.bo5) continue;
      const k = f.min >= 150 ? 'lang' : f.min >= 90 ? 'mellan' : 'kort';
      foreg[k][1]++; foreg[k][0] += x.vann;
    }
    // Vilodagar: dagar mellan två daterade matcher i rad
    const vila = { med: [0, 0], utan: [0, 0], utanTurn: [0, 0] };
    for (const t of turn) {
      let utanVila = t.xs.length > 1;
      t.xs.forEach((x, i) => {
        const f = i ? t.xs[i - 1] : null;
        if (!f || x.dag == null || f.dag == null) { if (i) utanVila = false; return; }
        const k = x.dag - f.dag <= 1 ? 'utan' : 'med';
        if (k === 'med') utanVila = false;
        vila[k][1]++; vila[k][0] += x.vann;
      });
      if (utanVila) { vila.utanTurn[1] += t.xs.length; vila.utanTurn[0] += t.xs.filter(x => x.vann).length; }
    }
    // Läget inför matchen
    const fore = tidigare.filter(t => t.start < start).at(-1);
    const iNu = turn.find(t => t.id === tid);
    const senastDaterad = xs.filter(x => x.dag != null).at(-1);
    const matchDag = Math.floor(Date.now() / 864e5);
    return {
      efterPaus, efterDjup, foreg, vila,
      comebacks: comebacks.slice(-5).reverse(),
      lage: {
        pausFore: fore ? start - fore.slut : null, forraTurnering: fore ? fore.xs[0].tnamn : null,
        matcherNu: iNu ? iNu.xs.length : 0,
        senastSpelad: senastDaterad && (iNu?.xs.includes(senastDaterad) || matchDag - senastDaterad.dag <= 3) ? matchDag - senastDaterad.dag : null,
        minuterNu: iNu ? iNu.xs.reduce((s, x) => s + (x.min ?? 0), 0) || null : null,
      },
    };
  }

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
        forsta: (() => {
          const f = forstaMatch(xs), lika = r => (atpNiva ? ATPNIVA.includes(r.serie) : r.serie === 'ch');
          const ur = ys => [ys.filter(y => y.ut).length, ys.length];
          return { karriar: ur(f.filter(lika)), m12: ur(f.filter(y => inom(y, 365))) };
        })(),
        rank: Object.fromEntries(RANKGRANS.map(g => [g, andel(xs, x => x.motRank != null && x.motRank <= g)])),
        atp: Object.fromEntries(RANKGRANS.map(g => [g, andel(xs, x => x.motAtp != null && x.motAtp <= g)])),
        alder: { u23: andel(xs, x => x.motAlder != null && x.motAlder < 23), mellan: andel(xs, x => x.motAlder >= 23 && x.motAlder <= 30), o30: andel(xs, x => x.motAlder > 30) },
        region: Object.fromEntries(REGIONER.map(r => [r, andel(xs, x => x.region === r)]).filter(([, v]) => v[1])),
        fysik: fysik(xs, tid, t.start_dtm ? DAG(t.start_dtm) : Math.floor(nu / 864e5), inom),
        typer: typer[xs === xsA ? idA : idB] ?? [],
        motTyp: Object.fromEntries(TYPER.map(ty => [ty, andel(xs, x => (typer[x.mot] ?? []).includes(ty))])),
        hand: info[xs === xsA ? idA : idB]?.hand || null, land: info[xs === xsA ? idA : idB]?.land || null,
      };
    }

    const mot = xsA.filter(x => x.mot === idB);
    const res = x => (x.m.ret ? (x.m.set.map(s => s.join('-')).join(' ') + ' upg.') : x.m.set.map(s => s.join('-')).join(' '));
    return {
      ctx: { ar, manad: MANAD[man - 1], kvartal: kv, yta: YTNAMN[u], turnering: t.location || t.name || null, land: t.country_code ?? null, atpNiva,
        region: REGION[t.country_code] ?? null, rankA: rank.get(idA) ?? null, rankB: rank.get(idB) ?? null,
        atpA: listor.at(-1)?.karta.get(normalisera(namn[idA] ?? '')) ?? null, atpB: listor.at(-1)?.karta.get(normalisera(namn[idB] ?? '')) ?? null,
        atpLista: listor.length ? new Date(listor.at(-1).dag * 864e5).toISOString().slice(0, 10) : null, atpForsta: listor.length ? new Date(listor[0].dag * 864e5).toISOString().slice(0, 10) : null,
        motLandA: info[idB]?.land ?? null, motLandB: info[idA]?.land ?? null, handA: info[idA]?.hand || null, handB: info[idB]?.hand || null },
      A: spelare(xsA, idB), B: spelare(xsB, idA),
      h2h: {
        a: mot.filter(x => x.vann).length, b: mot.filter(x => !x.vann).length,
        moten: mot.slice(-8).reverse().map(x => ({ ar: x.ar, turnering: x.tnamn, runda: RUNDNAMN[x.r], u: x.u, vann: x.vann ? 'A' : 'B', res: res(x) })),
      },
    };
  };
}
