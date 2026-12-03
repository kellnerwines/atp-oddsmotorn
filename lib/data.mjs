// Läser data/raw/ till en datumsorterad matchlista med det modellen behöver.
import { readdirSync } from 'node:fs';
import { lasCsv } from './csv.mjs';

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
        return { svpt: sv, svptW: tal(m[`${e}_service_points_won`]), rtpt: tal(m[`${e}_return_points_total`]), rtptW: tal(m[`${e}_return_points_won`]) };
      };
      ut.push({
        ds: t.start_dtm, d: Date.UTC(+t.start_dtm.slice(0, 4), +t.start_dtm.slice(4, 6) - 1, +t.start_dtm.slice(6, 8)) / 864e5,
        u: underlag(t), niva: t.series_id, bo5: t.series_id === 'gs' && !m.stadie_id.startsWith('Q'), r: RUNDA[m.stadie_id] ?? 5, ret,
        a: m.winner_code, b: m.loser_code, namnA: m.winner_name, namnB: m.loser_name,
        ga: tal(m.winner_games_won), gb: tal(m.loser_games_won), set,
        sA: sida('win'), sB: sida('los'),
      });
    }
  }
  return ut.sort((x, y) => x.d - y.d || x.r - y.r);
}
