// Modell v2: räknar en matchs fördelning för en given variant ur underlaget från forskning/v2/underlag.mjs.
//
// konfig = {
//   hastighet: null | { upplagor, prior, faktor, avtagande, direkt: false | { prior } },
//   varians:   { typ: 'V0' } (dagens sd per nivå) | { typ: 'V1', sd } | { typ: 'V2', sd, gem }
//              | { typ: 'V3', h, K, kappa, gem }  (spelarspecifik, h = index i halveringstiderna)
//   live:      null | { tau }  (v3: turneringens γ ur tidigare omgångars setresultat, prior = hastigheten ovan, sd tau)
//   dynamik:   null | { decay, centrerad }  (v3: servechansen ändras per set, lib/v2/fordelning.mjs)
//   klutch:    null | { K, faktor }  (hållna servegames mot förväntat, lib/v2/klutch.mjs)
//   ankare:    null | { p, vikt }  (marknadens matchchans för A och marknadens vikt i logit-skala; 1 = bara marknaden)
// }
// Ordning: grundmodellens servechanser → turneringshastighet (båda spelarna) → håll mot förväntat → matchchansen sätts (egen eller
// förankrad) genom att flytta skillnaden och behålla servenivån → alla sidomarknader ur poängmodellen.
import { integrera, forankra } from './fordelning.mjs';
import { klutchJustera } from './klutch.mjs';
import { posterior } from './live.mjs';

const lg = p => Math.log(p / (1 - p)), sig = x => 1 / (1 + Math.exp(-x));
export const SD0 = { atp: 0.035, challenger: 0.04 };

export function hastighet(rec, h) {
  if (!h) return { tidigare: 0, aktuell: 0, effektiv: 0 };
  let res = 0, pts = 0;
  rec.hast.tidigare.slice(0, h.upplagor).forEach(([, r, p], i) => { const w = (h.avtagande ?? 1) ** i; res += w * r; pts += w * p; });
  const tidigare = res / (pts + h.prior);
  let effektiv = tidigare;
  if (h.direkt) { const [r, p] = rec.hast.direkt; effektiv = (r + h.direkt.prior * tidigare) / (p + h.direkt.prior); }
  return { tidigare, effektiv: effektiv * h.faktor, upplagor: Math.min(h.upplagor, rec.hast.tidigare.length), poang: pts };
}

export function spelarSd(rec, v) {
  const tm = rec.varTour.s[v.h] / Math.max(1, rec.varTour.w[v.h]);
  const sd = x => { const e = x ? (x.s[v.h] + v.K * tm) / (x.w[v.h] + v.K) : tm; return v.kappa * Math.sqrt(Math.max(0, e)); };
  return [sd(rec.varA), sd(rec.varB)];
}

export function variansFor(rec, v) {
  const sd0 = rec.atp ? SD0.atp : SD0.challenger;
  if (!v || v.typ === 'V0') return { typ: 'V0', sd: v?.sd ?? sd0 };
  if (v.typ === 'V1') return { typ: 'V1', sdA: v.sd, sdB: v.sd };
  if (v.typ === 'V2') return { typ: 'V2', sdA: v.sd, sdB: v.sd, sdGem: v.gem };
  const [sdA, sdB] = spelarSd(rec, v);
  return { typ: 'V2', sdA, sdB, sdGem: v.gem ?? 0 };
}

export function prognos(rec, konfig = {}, n = 5) {
  const hs = hastighet(rec, konfig.hastighet);
  const skift = konfig.live ? posterior(rec.live?.L, hs.effektiv, konfig.live.tau).medel : hs.effektiv;
  const kj = klutchJustera(rec.pA + skift, rec.pB + skift, rec.kl, konfig.klutch);
  const { pA, pB } = kj;
  const varians = variansFor(rec, konfig.varians);
  const mal = konfig.ankare ? sig(konfig.ankare.vikt * lg(konfig.ankare.p) + (1 - konfig.ankare.vikt) * lg(rec.chans)) : rec.chans;
  const dyn = konfig.dynamik ?? null;
  const fa = forankra({ pA, pB, mal, bo5: rec.bo5, varians, n, dyn });
  const f = integrera(fa.pA, fa.pB, rec.bo5, varians, n, dyn);
  return { ...f, diag: { pA: fa.pA, pB: fa.pB, niva: fa.niva, hastighet: skift, klutch: [kj.hA, kj.hB], konvergerade: fa.konvergerade, reserv: fa.reserv, varians } };
}
