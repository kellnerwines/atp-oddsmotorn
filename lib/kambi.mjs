// Gemensamt för anrop till Kambis öppna oddsflöde (kambi.mjs och slutodds.mjs)
export const UA = 'AtpOddsBot/0.1 (privat analys)';
export const BAS = 'https://eu-offering-api.kambicdn.com/offering/v2018/ubse';
export const Q = 'lang=sv_SE&market=SE';
export const paus = ms => new Promise(r => setTimeout(r, ms));
// Grand slam-turneringarna ligger i en egen grupp hos Kambi (herrarnas utan "Women" i namnet)
export const NIVAER = ['Grand Slam', 'ATP', 'Challenger'];

// Kommande herrsingelmatcher på bevakade nivåer ur Kambis tennislista (ett anrop)
export async function kommandeMatcher() {
  const lista = await hamta(`${BAS}/listView/tennis.json?${Q}&useCombined=true`);
  return lista.events.map(({ event: e }) => e).filter(e =>
    e.awayName && !e.name.includes('/') && NIVAER.includes(e.path[1]?.englishName) && !/women/i.test(e.path[2]?.englishName ?? '') && e.state === 'NOT_STARTED');
}

// Tre försök vid nätverksfel eller serverfel (5xx), med 10 och 20 sekunders paus. 4xx (t.ex. 429) försöks inte om.
export async function hamta(url) {
  for (let forsok = 1; ; forsok++) {
    try {
      const svar = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(30000) });
      if (svar.ok) return await svar.json(); // await: en timeout medan svaret läses ska också försökas om
      if (svar.status < 500 || forsok === 3) throw Object.assign(new Error(`${svar.status} ${url}`), { slutgiltigt: true });
    } catch (e) {
      if (e.slutgiltigt || forsok === 3) throw e;
    }
    await paus(forsok * 10000);
  }
}
