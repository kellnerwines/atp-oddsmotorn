import { readFileSync } from 'node:fs';

// Enkel CSV-läsare som klarar citattecken (t.ex. "Rabat, Morocco").
export function lasCsv(fil) {
  const rader = [];
  let rad = [], falt = '', citat = false;
  const t = readFileSync(fil, 'utf8');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (citat) {
      if (c === '"' && t[i + 1] === '"') { falt += '"'; i++; }
      else if (c === '"') citat = false;
      else falt += c;
    } else if (c === '"') citat = true;
    else if (c === ',') { rad.push(falt); falt = ''; }
    else if (c === '\n') { rad.push(falt.replace(/\r$/, '')); rader.push(rad); rad = []; falt = ''; }
    else falt += c;
  }
  if (falt || rad.length) { rad.push(falt); rader.push(rad); }
  const [rubrik, ...resten] = rader;
  return resten.filter(r => r.length > 1).map(r => Object.fromEntries(rubrik.map((k, i) => [k, r[i] ?? ''])));
}
