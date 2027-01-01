# 02 Aktuell turneringshastighet ur setresultat (v3)

## Metod (T2B)

- **Likelihood per match:** för varje färdigspelad match räknas sannolikheten för den observerade setsekvensen, till exempel 7–6 6–4. Det görs med servechanserna från före matchen, flyttade med ett gemensamt γ för båda spelarna.
  - Rutnätet för γ går från −0,04 till +0,04 i steg om 0,0025.
  - Vem som servar först är okänt och vägs in med chans ½.
  - Serveordningen mellan seten följer reglerna.
  - Dagsformen (V0) är gemensam för hela matchen.
- **Prior:** log-likelihooden summeras över upplagans matcher från **tidigare omgångar**. Den kombineras med en normalprior N(μ, τ²), där μ är det historiska turneringsindexet från M2, med samma parametrar. Posteriorns medelvärde ersätter det historiska indexet, så samma effekt räknas inte två gånger.
- **Tidsriktighet:** bara tidigare omgångar i samma upplaga används. Den aktuella matchen och senare omgångar används aldrig. Publiceringstiderna finns inte i historiken. Regeln "tidigare omgång" motsvarar en fördröjning på en spelomgång, ungefär 24 timmar. Fördröjningar på 12, 36 och 48 timmar har inte testats separat.
- **Val av τ:** på året före, per nivå. Valen blev 0,005–0,03 och varierade mellan åren.
- **Utvärdering:** walk-forward 2022–2026, 56 162 matcher i bäst av 3 och 2 359 i bäst av 5.
- **Kod:** `lib/v2/live.mjs`, `forskning/v2/underlag.mjs` och `forskning/v3/live-rapport.mjs`.

Varianterna T2A (enkel residual) och T2C (posteriorprediktiv) är inte byggda. T2B var huvudexperimentet.

## Resultat (games-RPS, skillnad mot M0, 95 % veckobootstrap)

| Modell | Alla | ATP | Challenger | Bäst av 5 | Bättre år |
|---|---:|---:|---:|---:|---:|
| T1 = M2, historiskt index | −0,0009 [−0,0019; +0,0001] | −0,0026 | −0,0002 | −0,0096 | 5/5 |
| **T2B, historiskt index + setresultat** | **−0,0016 [−0,0027; −0,0004]** | −0,0031 | −0,0009 | −0,0136 | 5/5 |
| T3, hypotetisk poängstatistik från pågående upplaga | −0,0027 [−0,0040; −0,0015] | −0,0053 | −0,0017 | −0,0119 | 5/5 |

- **Jämfört med T3:** T2B tar ungefär 60 % av T3:s förbättring mot M0, eller 40 % av det T3 tillför utöver det historiska indexet.
- **Bäst av 5:** här är T2B till och med bättre än T3.
- **Signifikans:** förbättringen mot M0 är signifikant. Mot M2 är den −0,0007 och inte signifikant i alla grupper.

## Hur många tidigare matcher behövs? (bäst av 3)

| Tidigare matcher i upplagan | Matcher | T2B − M2 (RPS) | T3 − M2 |
|---|---:|---:|---:|
| 0 | 10 199 | +0,0001 | −0,0010 |
| 1–3 | 23 | −0,0092 | −0,0114 |
| 4–7 | 287 | −0,0065 | −0,0067 |
| 8–15 | 10 013 | −0,0007 | −0,0007 |
| 16–31 | 17 931 | −0,0007 | −0,0022 |
| 32+ | 17 709 | −0,0009 | −0,0025 |

- **Utan tidigare matcher** är T2B lika med M2, som den ska vara.
- **Redan från första omgången** efter kvalet tillför indexet information.
- **Fler matcher** gör att T3 drar ifrån, eftersom poängstatistik är mer informativ än setsiffror.

**Per omgång (T2B − M2):** kval −0,0008, första omgången −0,0033, final −0,0057. Mellanrundorna ligger nära noll.

## Mäter indexet serveförhållanden?

Skattat γ jämförs med matchens faktiska serveresidual i efterhand, alltså vunna servepoäng mot vad ratingen förväntade sig, 58 382 matcher:

| Index | Korrelation | Lutning |
|---|---:|---:|
| M2, historiskt | 0,162 | 1,06 |
| T2B | 0,160 | 0,80 |
| T2B, matcher med ≥ 8 tidigare | 0,165 | 0,79 |

- **Korrelationen** med den faktiska servestatistiken är inte starkare för T2B än för det historiska indexet.
- **Tolkning:** en del av T2B:s vinst kan komma från att setresultaten drar ner modellens generellt för höga servenivå, snarare än från turneringsspecifika förhållanden. Medianen för γ är −0,007 i upplagor med minst 16 tidigare matcher. Det hänger ihop med att modellen överskattar games med 0,2 per match (se 01).

## Svar på frågorna

1. **Hur stor del av T3 når T2B?** Ungefär 60 % av förbättringen mot M0.
2. **Hur många matcher krävs?** Indexet tillför information från den första tidigare matchen.
3. **Vilken metod är stabilast?** T2B är bättre än M0 alla fem år. Mot M2 är det bättre 4 av 5 år (2024 ±0).
4. **Publiceringsfördröjning:** bara "tidigare omgång" är testad.
5. **Var hjälper det mest?** Bäst av 5, ATP och inomhus.
