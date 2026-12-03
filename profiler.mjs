// Bygger spelarprofiler ur data/raw/ → data/profiler.json och data/matcher.json.
// Per spelare och underlag: serve-/returpoäng, håll- och break-procent, ess, dubbelfel, tiebreaks,
// games per match – för hela perioden, senaste 12 månaderna och viktat efter färskhet (halveringstid 1 år).
// Dessutom Elo totalt och per underlag.
import { readdirSync, writeFileSync } from 'node:fs';
import { lasCsv } from './lib/csv.mjs';

const RAW = new URL('./data/raw/', import.meta.url).pathname;
const HALVERING = 365;
const UNDERLAG = ['alla', 'hard', 'inomhus', 'grus', 'gras'];

const underlag = t => {
  if (t.surface === 'Clay') return 'grus';
  if (t.surface === 'Grass') return 'gras';
  if (t.surface === 'Carpet' || t.indoor_outdoor === 'Indoor') return 'inomhus';
  return 'hard';
};
const datum = s => new Date(`${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`);
const tal = v => (v === '' || v == null ? null : Number(v));

const turneringar = Object.fromEntries(lasCsv(RAW + 'tournaments.csv').map(t => [t.id, t]));
const spelare = Object.fromEntries(lasCsv(RAW + 'players.csv').map(p => [p.code, p]));

// --- Läs alla matcher i datumordning
const matcher = [];
for (const f of readdirSync(RAW).filter(f => f.startsWith('matches_')).sort()) {
  for (const m of lasCsv(RAW + f)) {
    if (m.match_ret === '(W/O)' || m.match_score.includes('W/O')) continue;
    const t = turneringar[m.tournament_id];
    // Laver Cup och Next Gen Finals spelas med andra regler (matchtiebreak, set till 4) och räknas inte
    if (!t?.start_dtm || ['laverCup', 'nextGen'].includes(t.series_category_id)) continue;
    if (m.match_score.includes('RET')) m.match_ret = '(RET)';
    matcher.push({ m, t, d: datum(t.start_dtm), u: underlag(t) });
  }
}
const RUNDA = { Q1: 0, Q2: 1, Q3: 2, RR: 3, R128: 4, R64: 5, R32: 6, R16: 7, QF: 8, SF: 9, F: 10 };
matcher.sort((a, b) => a.d - b.d || (RUNDA[a.m.stadie_id] ?? 5) - (RUNDA[b.m.stadie_id] ?? 5));
const idag = matcher.at(-1).d;

// --- Per spelare och match: en rad med räknare
function sida(m, egen) {
  const g = k => tal(m[`${egen}_${k}`]);
  const sv = g('service_points_total');
  return {
    harStat: sv != null && sv > 0,
    svpt: sv, svptW: g('service_points_won'),
    rtpt: g('return_points_total'), rtptW: g('return_points_won'),
    svGm: g('service_games_played'), bpFaced: g('break_points_serve_total'), bpSaved: g('break_points_saved'),
    rtGm: g('return_games_played'), bpConv: g('break_points_converted'), bpChans: g('break_points_return_total'),
    ess: g('aces'), df: g('double_faults'), forstaIn: g('first_serves_in'), forstaTot: g('first_serves_total'),
  };
}

// Elo (FiveThirtyEight-modell): K = 250 / (n + 5)^0.4
const elo = {};
const hamtaElo = (id, u) => ((elo[id] ??= {})[u] ??= { r: 1500, n: 0 });
const forvantat = (a, b) => 1 / (1 + 10 ** ((b - a) / 400));
function uppdateraElo(v, f, u, ret) {
  for (const nyckel of ['alla', u]) {
    const a = hamtaElo(v, nyckel), b = hamtaElo(f, nyckel);
    const e = forvantat(a.r, b.r);
    const skala = ret ? 0.5 : 1; // uppgivna matcher räknas halvt
    a.r += skala * 250 / (a.n + 5) ** 0.4 * (1 - e);
    b.r -= skala * 250 / (b.n + 5) ** 0.4 * (1 - e);
    a.n++; b.n++;
  }
}

const tom = () => ({ vikt: 0, matcher: 0, vinster: 0, statMatcher: 0, svpt: 0, svptW: 0, rtpt: 0, rtptW: 0, svGm: 0, brutenMot: 0,
  rtGm: 0, bryter: 0, ess: 0, df: 0, forstaIn: 0, forstaTot: 0, tbSpelade: 0, tbVunna: 0, games: 0, setMatcher: 0, tbMatcher: 0 });
const profiler = {};
const matchlista = [];

for (const { m, t, d, u } of matcher) {
  const ret = m.match_ret === '(RET)';
  const dagar = (idag - d) / 864e5;
  const vikter = { karriar: 1, '12m': dagar <= 365 ? 1 : 0, viktat: 0.5 ** (dagar / HALVERING) };
  const tbV = tal(m.winner_tiebreaks_won) ?? 0, tbF = tal(m.loser_tiebreaks_won) ?? 0;
  const gamesTot = (tal(m.winner_games_won) ?? 0) + (tal(m.loser_games_won) ?? 0);

  for (const [id, egen, vann] of [[m.winner_code, 'win', 1], [m.loser_code, 'los', 0]]) {
    const s = sida(m, egen);
    const p = (profiler[id] ??= { id, namn: null, senast: null, data: {} });
    p.namn = m[vann ? 'winner_name' : 'loser_name'];
    p.senast = t.start_dtm;
    const tbEgna = vann ? tbV : tbF, tbAndra = vann ? tbF : tbV;
    for (const uu of ['alla', u]) {
      for (const [fonster, w] of Object.entries(vikter)) {
        if (!w) continue;
        const a = ((p.data[uu] ??= {})[fonster] ??= tom());
        a.vikt += w; a.matcher++;
        if (!ret) { a.vinster += w * vann; a.setMatcher += w; a.games += w * gamesTot; }
        a.tbSpelade += w * (tbEgna + tbAndra); a.tbVunna += w * tbEgna;
        if (!ret && tbEgna + tbAndra > 0) a.tbMatcher += w;
        if (!s.harStat) continue;
        a.statMatcher += w;
        a.svpt += w * s.svpt; a.svptW += w * s.svptW; a.rtpt += w * s.rtpt; a.rtptW += w * s.rtptW;
        a.svGm += w * (s.svGm ?? 0); a.brutenMot += w * ((s.bpFaced ?? 0) - (s.bpSaved ?? 0));
        a.rtGm += w * (s.rtGm ?? 0); a.bryter += w * (s.bpConv ?? 0);
        a.ess += w * (s.ess ?? 0); a.df += w * (s.df ?? 0);
        a.forstaIn += w * (s.forstaIn ?? 0); a.forstaTot += w * (s.forstaTot ?? 0);
      }
    }
  }

  const fore = { v: hamtaElo(m.winner_code, 'alla').r, f: hamtaElo(m.loser_code, 'alla').r,
    vu: hamtaElo(m.winner_code, u).r, fu: hamtaElo(m.loser_code, u).r };
  uppdateraElo(m.winner_code, m.loser_code, u, ret);
  matchlista.push({ d: t.start_dtm, t: m.tournament_id, niva: t.series_id, u, runda: m.stadie_id, ret,
    v: m.winner_code, f: m.loser_code, res: m.match_score, bo5: t.series_id === 'gs' ? 1 : 0,
    eloV: Math.round(fore.v), eloF: Math.round(fore.f), eloVu: Math.round(fore.vu), eloFu: Math.round(fore.fu) });
}

// --- Gör om räknare till nyckeltal
const kvot = (a, b, dec = 3) => (b > 0 ? +(a / b).toFixed(dec) : null);
function nyckeltal(a) {
  return {
    matcher: a.matcher, effektivtAntal: +a.vikt.toFixed(1), vinstAndel: kvot(a.vinster, a.setMatcher),
    servepoang: kvot(a.svptW, a.svpt), returpoang: kvot(a.rtptW, a.rtpt),
    hall: a.svGm ? +(1 - a.brutenMot / a.svGm).toFixed(3) : null, break: kvot(a.bryter, a.rtGm),
    essPerServegame: kvot(a.ess, a.svGm), dfPerServegame: kvot(a.df, a.svGm), forstaServeIn: kvot(a.forstaIn, a.forstaTot),
    tiebreakVinst: kvot(a.tbVunna, a.tbSpelade), andelMedTiebreak: kvot(a.tbMatcher, a.setMatcher),
    gamesPerMatch: kvot(a.games, a.setMatcher, 1), statMatcher: +a.statMatcher.toFixed(1),
  };
}

const ut = {};
for (const p of Object.values(profiler)) {
  const info = spelare[p.id] ?? {};
  ut[p.id] = {
    id: p.id, namn: p.namn, senast: p.senast, land: info.citizenship || null, fodd: info.birth_date || null,
    hand: info.handedness || null, langd: tal(info.height),
    elo: Object.fromEntries(Object.entries(elo[p.id] ?? {}).map(([k, v]) => [k, { r: Math.round(v.r), n: v.n }])),
    profil: Object.fromEntries(UNDERLAG.filter(u => p.data[u]).map(u =>
      [u, Object.fromEntries(Object.entries(p.data[u]).map(([f, a]) => [f, nyckeltal(a)]))])),
  };
}

writeFileSync(new URL('./data/profiler.json', import.meta.url), JSON.stringify({ byggd: new Date().toISOString(), tomDatum: idag.toISOString().slice(0, 10), spelare: ut }));
writeFileSync(new URL('./data/matcher.json', import.meta.url), JSON.stringify(matchlista));
const aktiva = Object.values(ut).filter(p => p.senast >= '2026').length;
console.log(`${matcher.length} matcher, ${Object.keys(ut).length} spelare (${aktiva} aktiva 2026), data t.o.m. ${idag.toISOString().slice(0, 10)}`);
