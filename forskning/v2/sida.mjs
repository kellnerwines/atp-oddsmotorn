// Bygger jämförelsesidan för modell v2 (dashboard/backtest-v2.html) ur data/experiments/. Statisk, samma utseende
// som huvudsidan. Läggs bredvid index.html i Pages-repot; påverkar inte huvudsidan.
// node forskning/v2/sida.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';

const fil = p => new URL(p, import.meta.url);
const las = p => (existsSync(fil(p)) ? JSON.parse(readFileSync(fil(p))) : null);
const rapport = las('../../data/experiments/v2-rapport.json'), kambi = las('../../data/experiments/v2-kambi.json'), hast = las('../../data/experiments/v2-hastighet.json');
// Bara det sidan visar (utan bootstrapdetaljer som inte används)
const data = JSON.stringify({ rapport: rapport && { ...rapport }, kambi, hast }).replace(/</g, '\\u003c');

const html = `<!doctype html>
<html lang="sv">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Modell v2 – backtest</title>
<meta name="robots" content="noindex, nofollow">
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap">
<style>
:root {
  --bg: #0d1117; --panel: #151b24; --panel2: #1b2230; --linje: #283243;
  --text: #e9eef5; --dov: #8d99ab; --svag: #5f6b7d; --accent: #5aa9ff;
  --plus: #3fcf7c; --plusbg: rgba(63, 207, 124, .13); --minus: #f07272; --minusbg: rgba(240, 114, 114, .12);
  --display: "Barlow Condensed", "Arial Narrow", sans-serif; --brod: "IBM Plex Sans", system-ui, sans-serif; --mono: "IBM Plex Mono", ui-monospace, Menlo, monospace;
  color-scheme: dark;
}
* { box-sizing: border-box; }
body { background: var(--bg); color: var(--text); font: 14px/1.5 var(--brod); margin: 0; }
.inre { max-width: 1180px; margin: 0 auto; padding-left: max(16px, env(safe-area-inset-left, 0px)); padding-right: max(16px, env(safe-area-inset-right, 0px)); }
h1, h2, h3 { font-family: var(--display); font-weight: 600; margin: 0; text-wrap: balance; }
h1 { font-size: 1.6rem; } h1 b { color: var(--accent); }
h2 { font-size: 1.45rem; }
h3 { font-size: 1rem; color: var(--dov); text-transform: uppercase; letter-spacing: .06em; }
a { color: var(--accent); text-decoration: none; }
.topp { background: var(--panel); border-bottom: 1px solid var(--linje); }
.topp .inre { display: flex; flex-wrap: wrap; align-items: baseline; gap: 8px 16px; padding-block: 12px; }
main.inre { display: grid; gap: 34px; padding-block: 22px 64px; }
section { display: grid; gap: 12px; min-width: 0; }
.intro, .notis { color: var(--dov); max-width: 78ch; margin: 0; }
.notis { font-size: .8rem; }
.filter { display: flex; flex-wrap: wrap; gap: 6px; }
.filter button { font: 500 .8rem var(--brod); color: var(--text); border: 1px solid var(--linje); background: var(--panel2); padding: 4px 11px; border-radius: 999px; cursor: pointer; }
.filter button[aria-pressed="true"] { background: var(--text); color: var(--bg); border-color: var(--text); }
.tabell { overflow-x: auto; border: 1px solid var(--linje); border-radius: 6px; background: var(--panel); }
table { border-collapse: collapse; width: 100%; font-size: .82rem; }
th, td { padding: 7px 10px; text-align: right; border-bottom: 1px solid var(--linje); white-space: nowrap; }
th:first-child, td:first-child { text-align: left; }
th { font: 600 .72rem var(--brod); text-transform: uppercase; letter-spacing: .06em; color: var(--dov); }
tr:last-child td { border-bottom: 0; }
.tal { font-family: var(--mono); font-variant-numeric: tabular-nums; }
.d { display: block; font: .72rem var(--mono); }
.battre { color: var(--plus); } .samre { color: var(--minus); } .osakert { color: var(--svag); }
td.battre { background: var(--plusbg); } td.samre { background: var(--minusbg); }
.kort { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.ruta { background: var(--panel); border: 1px solid var(--linje); border-radius: 6px; padding: 12px 14px; min-width: 0; }
.ruta b { font: 600 1.5rem var(--display); display: block; }
.stapel { display: grid; grid-template-columns: 11ch 1fr 9ch; gap: 8px; align-items: center; font-size: .8rem; }
.stapel i { display: block; height: 10px; border-radius: 2px; }
</style>
<header class="topp"><div class="inre"><h1>ATP-<b>oddsmotorn</b> · modell v2</h1><span class="notis">Forskning – påverkar inte huvudsidan eller de gröna spelen. <a href="./">Till huvudsidan</a></span></div></header>
<main class="inre" id="app"></main>
<script>
const D = ${data};
const $ = s => document.querySelector(s);
const f4 = x => x == null ? '–' : x.toFixed(4).replace('.', ',');
const sgn = x => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(4).replace('.', ',');
const NAMN = { M0: 'M0 – dagens modell', M2A: 'M2 – turneringshastighet', M2B_hypotetisk: 'M2B – + pågående upplaga (hypotetisk)', M3A_V1: 'M3A – dagsform per spelare (V1)',
  M3B_V2: 'M3B – V1 + gemensamma förhållanden (V2)', M3C_V3: 'M3C – spelarspecifik spridning (V3)', M3: 'M3 – bästa dagsform', M6: 'M6 – hastighet + bästa dagsform',
  M1A: 'M1A – 100 % Kambi', M1B: 'M1B – 90 % Kambi', M1C: 'M1C – 80 % Kambi', M1D: 'M1D – 50 % Kambi' };
const MATT = [['rps', 'Games RPS'], ['avg', 'Avgörande set LL'], ['o22.5', 'Över 22,5 LL'], ['tb', 'Tiebreak LL'], ['setRes', 'Setresultat LL'], ['match', 'Matchvinnare LL']];
const GRUPPER = [['alla', 'Alla (bäst av 3)'], ['atp', 'ATP'], ['challenger', 'Challenger'], ['hard', 'Hard'], ['inomhus', 'Inomhus'], ['grus', 'Grus'], ['gras', 'Gräs'],
  ['tidigaOmgangar', 'Tidiga omgångar'], ['senareOmgangar', 'Senare omgångar'], ['snabba', 'Snabba turneringar'], ['langsamma', 'Långsamma turneringar'], ['bo5', 'Bäst av 5']];
let grupp = 'alla';

function oversikt() {
  const R = D.rapport; if (!R) return '<p class="intro">Ingen rapport ännu.</p>';
  const g = R.grupper[grupp];
  const rad = m => '<tr><td>' + (NAMN[m] ?? m) + '</td><td class="tal">' + (g.modeller[m].rps?.n ?? '') + '</td>' + MATT.map(([k]) => {
    const x = g.modeller[m][k]; if (!x) return '<td>–</td>';
    const kl = x.stod === 'bättre' ? 'battre' : x.stod === 'sämre' ? 'samre' : x.diff != null ? 'osakert' : '';
    return '<td class="tal ' + kl + '">' + f4(x.medel) + (x.diff != null ? '<span class="d">' + sgn(x.diff) + ' · ' + x.arBattre + '/' + R.testar.length + ' år</span>' : '') + '</td>';
  }).join('') + '</tr>';
  return '<div class="filter">' + GRUPPER.map(([k, t]) => '<button data-g="' + k + '" aria-pressed="' + (k === grupp) + '">' + t + '</button>').join('') + '</div>'
    + '<div class="tabell"><table><thead><tr><th>Modell</th><th>Matcher</th>' + MATT.map(([, t]) => '<th>' + t + '</th>').join('') + '</tr></thead><tbody>' + R.modeller.map(rad).join('') + '</tbody></table></div>'
    + '<p class="notis">Lägre är bättre. Under värdet: skillnad mot M0 och i hur många testår varianten var bättre. Grönt/rött: 95 %-intervallet från parad bootstrap med hela veckor som block ligger helt under/över noll. Grått: osäkert.</p>';
}
function perAr() {
  const R = D.rapport; if (!R) return '';
  const mod = R.modeller.filter(m => m !== 'M0');
  const max = Math.max(...R.testar.flatMap(y => mod.map(m => Math.abs(R.perAr[y].modeller[m].rps?.diff ?? 0)))) || 1;
  return R.testar.map(y => '<div class="ruta"><h3>' + y + ' · ' + R.perAr[y].matcher + ' matcher</h3>' + mod.map(m => {
    const d = R.perAr[y].modeller[m].rps?.diff ?? 0, w = Math.abs(d) / max * 100;
    return '<div class="stapel"><span>' + m.replace('_hypotetisk', ' hyp.').replace('_', ' ') + '</span><span><i style="width:' + w + '%;background:var(' + (d < 0 ? '--plus' : '--minus') + ')"></i></span><span class="tal">' + sgn(d) + '</span></div>';
  }).join('') + '</div>').join('');
}
function kambiTab() {
  const K = D.kambi; if (!K) return '';
  const fam = ['set', 'Total Sets', 'Set Handicap', 'games'];
  return '<div class="tabell"><table><thead><tr><th>Modell</th><th>Games RPS</th><th>Avgörande set</th><th>Tiebreak</th><th>Matchvinnare</th>' + fam.map(x => '<th>Mot Kambi: ' + x + '</th>').join('') + '</tr></thead><tbody>'
    + K.modeller.map(m => '<tr><td>' + (NAMN[m] ?? m) + '</td>' + ['rps', 'avg', 'tb', 'match'].map(k => '<td class="tal">' + f4(K.motUtfall[m][k].medel) + '</td>').join('')
    + fam.map(x => { const v = K.motKambi[m][x]; if (!v) return '<td>–</td>'; const kl = v.diff.ki95[1] < 0 ? 'battre' : v.diff.ki95[0] > 0 ? 'samre' : 'osakert';
      return '<td class="tal ' + kl + '">' + sgn(v.diff.medel) + '<span class="d">[' + sgn(v.diff.ki95[0]) + '; ' + sgn(v.diff.ki95[1]) + ']</span></td>'; }).join('') + '</tr>').join('')
    + '</tbody></table></div><p class="notis">' + K.matcher + ' matcher med sparade Kambi-odds (dec 2026). "Mot Kambi": modellens logloss minus Kambis på samma utfall i Kambis egna sidomarknader; minus = modellen bättre. Intervall: 95 %, bootstrap per match.</p>';
}
function hastTab() {
  const H = D.hast; if (!H) return '';
  const lista = (l, t) => '<div class="ruta"><h3>' + t + '</h3><table><tbody>' + l.map(x => '<tr><td>' + x.namn + ' <span class="notis">' + x.underlag + '</span></td><td class="tal">' + (x.index > 0 ? '+' : '') + (x.index * 100).toFixed(1).replace('.', ',') + ' pe</td></tr>').join('') + '</tbody></table></div>';
  return '<div class="kort"><div class="ruta"><h3>Håller indexet?</h3><b>' + H.arTillAr.korrelation.toString().replace('.', ',') + '</b><span class="notis">korrelation mellan en upplagas index och nästa upplagas (' + H.arTillAr.n + ' par, lutning ' + H.arTillAr.lutning.toString().replace('.', ',') + ')</span></div>'
    + Object.entries(H.kvadratur).map(([n, k]) => '<div class="ruta"><h3>Kvadratur ' + n + '×' + n + '</h3><b>' + k.msPerMatch.toString().replace('.', ',') + ' ms</b><span class="notis">per match · avvikelse mot 7×7: över 22,5 ' + k.over225.medel + ', tre set ' + k.treSet.medel + '</span></div>').join('') + '</div>'
    + '<div class="kort">' + lista(H.snabbast, 'Snabbast (servepoäng över förväntan)') + lista(H.langsammast, 'Långsammast') + '</div>';
}
function render() {
  const R = D.rapport;
  $('#app').innerHTML = '<section><h2>Vad är det här?</h2><p class="intro">Tre förbättringar av poängmodellen testade mot dagens modell (M0) på historiska matcher, walk-forward: parametrar väljs på året före och testas på året efter. Serve-/returstatistik räknas som tillgänglig först 7 dagar efter turneringsstart, som live. Marknadsförankringen (M1) kräver marknadsodds och testas därför på de sparade Kambi-prognoserna.</p></section>'
    + '<section><h2>Översikt – historiska testår ' + (R ? R.testar.join(', ') : '') + '</h2>' + oversikt() + '</section>'
    + '<section><h2>Förbättring i games-RPS per testår</h2><div class="kort">' + perAr() + '</div><p class="notis">Skillnad mot M0, minus (grönt) = bättre.</p></section>'
    + '<section><h2>Marknadsförankring mot Kambi</h2>' + kambiTab() + '</section>'
    + '<section><h2>Turneringshastighet</h2>' + hastTab() + '</section>'
    + (R?.fordrojning ? '<section><h2>Fördröjd statistik</h2><p class="intro">M0 på samma ' + R.fordrojning.matcher + ' matcher: med statistiken direkt (som det gamla backtestet) matchvinnare-LL ' + f4(R.fordrojning.direkt.match) + ', games-RPS ' + f4(R.fordrojning.direkt.rps) + '; fördröjd 7 dagar (som live) ' + f4(R.fordrojning.fordrojd7.match) + ' och ' + f4(R.fordrojning.fordrojd7.rps) + '.</p></section>' : '');
  document.querySelectorAll('[data-g]').forEach(b => b.onclick = () => { grupp = b.dataset.g; render(); });
}
render();
</script>`;
writeFileSync(fil('../../dashboard/backtest-v2.html'), html);
console.log('dashboard/backtest-v2.html', Math.round(html.length / 1024), 'kB');
