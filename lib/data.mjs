// Läser data/raw/ till en datumsorterad matchlista med det modellen behöver.
import { readdirSync } from 'node:fs';
import { readFileSync, existsSync } from 'node:fs';
import { lasCsv } from './csv.mjs';
import { skapaUppslag } from './namn.mjs';

const RAW = new URL('../data/raw/', import.meta.url).pathname;
const RUNDA = { Q1: 0, Q2: 1, Q3: 2, RR: 3, R128: 4, R64: 5, R32: 6, R16: 7, QF: 8, SF: 9, F: 10 };
const tal = v => (v === '' || v == null ? null : Number(v));

export const underlag = t => {
  if (t.surface === 'Clay') return 'grus';
  if (t.surface === 'Grass') return 'gras';
  if (t.surface === 'Carpet' || t.indoor_outdoor === 'Indoor') return 'inomhus';
  return 'hard';
};

// "76(4)" → [7,6]; "108" → [10,8]
function setPar(tok) {
  const s = tok.replace(/\(.*\)/, '');
  if (!/^\d+$/.test(s)) return null;
  if (s.length === 2) return [+s[0], +s[1]];
  const kand = s.length === 4 ? [[+s.slice(0, 2), +s.slice(2)]] : [[+s.slice(0, 2), +s.slice(2)], [+s[0], +s.slice(1)]];
  return kand.find(([a, b]) => Math.abs(a - b) === 2 && Math.max(a, b) >= 6) ?? null;
}

export function lasTurneringar() {
  return Object.fromEntries(lasCsv(RAW + 'tournaments.csv').map(t => [t.id, t]));
}

export function lasMatcher() {
  const turneringar = lasTurneringar();
  const ut = [];
  for (const f of readdirSync(RAW).filter(f => f.startsWith('matches_')).sort()) {
    for (const m of lasCsv(RAW + f)) {
      if (m.match_ret === '(W/O)' || m.match_score.includes('W/O')) continue;
      const t = turneringar[m.tournament_id];
      if (!t?.start_dtm || ['laverCup', 'nextGen'].includes(t.series_category_id)) continue;
      const ret = m.match_ret === '(RET)' || /RET|DEF/i.test(m.match_score);
      const set = m.match_score.split(' ').map(setPar).filter(Boolean);
      const sida = e => {
        const sv = tal(m[`${e}_service_points_total`]);
        if (!sv) return null;
        return { svpt: sv, svptW: tal(m[`${e}_service_points_won`]), rtpt: tal(m[`${e}_return_points_total`]), rtptW: tal(m[`${e}_return_points_won`]),
          nat: tal(m[`${e}_net_points_total`]), poang: tal(m[`${e}_total_points_total`]),
          svGms: tal(m[`${e}_service_games_played`]), bpF: tal(m[`${e}_break_points_serve_total`]), bpS: tal(m[`${e}_break_points_saved`]) };
      };
      ut.push({
        ds: t.start_dtm, d: Date.UTC(+t.start_dtm.slice(0, 4), +t.start_dtm.slice(4, 6) - 1, +t.start_dtm.slice(6, 8)) / 864e5,
        u: underlag(t), niva: t.series_id, bo5: t.series_id === 'gs' && !m.stadie_id.startsWith('Q'), r: RUNDA[m.stadie_id] ?? 5, ret,
        t: m.tournament_id, a: m.winner_code, b: m.loser_code, namnA: m.winner_name, namnB: m.loser_name,
        ga: tal(m.winner_games_won), gb: tal(m.loser_games_won), set,
        sA: sida('win'), sB: sida('los'), aldA: tal(m.winner_age), aldB: tal(m.loser_age), min: tal(m.match_duration) || null,
      });
    }
  }
  return ut.sort((x, y) => x.d - y.d || x.r - y.r);
}

// Omgång k i huvudlottningen → rundindex (R128 = 4 … F = 10) utifrån lottningens storlek (28 → 32 platser)
const huvudrunda = (t, k) => {
  const platser = 2 ** Math.ceil(Math.log2(+t.sgl_draw_qty || 32));
  return Math.min(10, 4 + Math.max(0, 7 - Math.log2(platser)) + k - 1);
};

// ManTennisData + dagliga resultat från lottnings-PDF:erna (data/dagliga.json) som ännu inte finns i veckodatan.
// De dagliga saknar serve-/returstatistik och flyttar därför bara Elo; veckodatan ersätter dem när den kommer.
export function lasAllaMatcher() {
  const matcher = lasMatcher();
  const dfil = new URL('../data/dagliga.json', import.meta.url);
  if (!existsSync(dfil)) return matcher;
  const turneringar = lasTurneringar();
  const spelare = {};
  for (const m of matcher) { spelare[m.a] = { id: m.a, namn: m.namnA, senast: m.ds }; spelare[m.b] = { id: m.b, namn: m.namnB, senast: m.ds }; }
  const hitta = skapaUppslag(spelare);
  const finns = new Set(matcher.map(m => `${m.t}|${[m.a, m.b].sort().join('|')}`));
  let tillagda = 0;
  for (const x of Object.values(JSON.parse(readFileSync(dfil, 'utf8')).matcher)) {
    const t = turneringar[x.tid], A = hitta(x.vinnare), B = hitta(x.forlorare);
    if (!t || !A || !B || A.id === B.id || finns.has(`${x.tid}|${[A.id, B.id].sort().join('|')}`)) continue;
    matcher.push({
      ds: t.start_dtm, d: Date.UTC(+t.start_dtm.slice(0, 4), +t.start_dtm.slice(4, 6) - 1, +t.start_dtm.slice(6, 8)) / 864e5,
      u: underlag(t), niva: t.series_id, bo5: false, r: x.typ === 'qs' ? x.runda - 1 : huvudrunda(t, x.runda), ret: x.ret,
      t: x.tid, a: A.id, b: B.id, namnA: A.namn, namnB: B.namn,
      ga: x.set.reduce((s, v) => s + v[0], 0), gb: x.set.reduce((s, v) => s + v[1], 0), set: x.set,
      sA: null, sB: null, daglig: true,
    });
    tillagda++;
  }
  matcher.dagligaTillagda = tillagda;
  return matcher.sort((x, y) => x.d - y.d || x.r - y.r);
}
