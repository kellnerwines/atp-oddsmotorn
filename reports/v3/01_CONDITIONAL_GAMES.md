# 01 Villkorad gamesfördelning (v3)

Grundmodellen M0 på teståren 2022–2026: 56 162 matcher i bäst av 3 och 2 359 i bäst av 5. Statistiken är tidsriktig med 7 dagars fördröjning. Favorit är den som modellen gav högst chans före matchen. Kod: `forskning/v3/villkorade-games.mjs`. Data: `01_*.csv` och `01_CONDITIONAL_GAMES.json`.

## Kort svar

**Felet sitter i längden på de sena seten, inte i antalet set.**

- **Första setet** är för kort i modellen: −0,07 games och för få tiebreak.
- **Andra setet** är för långt: +0,09 games.
- **Avgörande set** är klart för långt: +0,21 games. Det blir fler 6–0, 6–1 och 6–2 och färre tiebreak än modellen väntar sig.
- **Bäst av 5:** mönstret växer för varje set, från +0,06 games i set 1 till +0,39 i set 5.

Det passar hypotesen att serverns fördel minskar under matchen, eller att matcher blir mer ensidiga när de drar ut. Modellen antar samma servechans hela matchen.

## Två och tre set (bäst av 3)

Modellens snitt är villkorat på det faktiska antalet set eller setresultat, alltså efterhandsdiagnos.

| Matchtyp | Matcher | Faktiskt snitt | Modellens snitt | Avvikelse | RPS | Sd faktisk / modell |
|---|---:|---:|---:|---:|---:|---:|
| Alla (ovillkorad) | 56 162 | 22,98 | 23,19 | +0,21 | 3,260 | 5,86 / 6,05 |
| Raka set | 36 059 | 19,27 | 19,21 | −0,06 | 1,578 | 2,86 / 2,88 |
| Tre set | 20 103 | 29,64 | 29,99 | **+0,35** | 1,937 | 3,50 / 3,42 |
| Favoriten vinner 2–0 | 24 571 | 19,06 | 18,96 | −0,10 | 1,572 | |
| Favoriten vinner 2–1 | 11 821 | 29,48 | 29,84 | +0,37 | 1,925 | |
| Underdogen vinner 2–0 | 11 488 | 19,72 | 19,80 | +0,08 | 1,557 | |
| Underdogen vinner 2–1 | 8 282 | 29,87 | 30,18 | +0,31 | 1,948 | |

- **Chansen för tre set:** modellen ger 36,9 %, verkligheten 35,8 %. Det förklarar ungefär en tredjedel av överskattningen på +0,21 games. Resten är för långa tresetare.
- **Bäst av 5:** alla matcher +0,65 games, fyra set +1,10 och fem set +0,93.

## Hela fördelningen (bäst av 3)

| Games | Förväntad andel | Faktisk andel | Avvikelse, procentenheter |
|---|---:|---:|---:|
| 12–15 | 5,93 % | 5,67 % | −0,25 |
| 16–18 | 21,15 % | 21,20 % | +0,04 |
| 19–21 | 20,91 % | 21,82 % | +0,91 |
| 22–24 | 13,49 % | 14,48 % | +0,99 |
| 25–27 | 10,81 % | 11,30 % | +0,50 |
| 28–30 | 11,54 % | 11,24 % | −0,30 |
| 31–33 | 10,24 % | 9,11 % | **−1,13** |
| 34–36 | 5,01 % | 4,36 % | −0,65 |
| 37–39 | 0,93 % | 0,82 % | −0,11 |

**Percentiler:** p5, p10, p25, p50, p75, p90 och p95 är identiska, 15 / 16 / 18 / 22 / 28 / 32 / 34 games. Felet syns alltså inte i percentilerna. Det sitter i andelarna:
- Långa tresetare med 31–36 games förekommer 8–16 % mer sällan än modellen säger.
- Matcher med 19–24 games förekommer 3–6 % oftare.

**Spridning:** modellens fördelning är något för bred (sd 6,05 mot 5,86) och något för lite skev (0,48 mot 0,53).

**Över/under**, modellens chans för över mot faktisk andel:

| Linje | Modell | Faktiskt |
|---|---:|---:|
| 20,5 | 57,2 % | 57,9 % |
| 21,5 | 52,0 % | 52,8 % |
| 22,5 | 44,9 % | 45,1 % |
| 23,5 | 39,9 % | 39,8 % |
| 24,5 | 38,5 % | 38,0 % |

Linjerna runt medianen är alltså ungefär rätt kalibrerade. Felet ligger i svansarna.

## Per set (villkorat på att setet spelas)

| Format och set | Faktiska games | Modellens | Avvikelse | Tiebreak faktiskt | Tiebreak modell |
|---|---:|---:|---:|---:|---:|
| Bäst av 3, set 1 | 9,83 | 9,76 | −0,07 | 17,2 % | 16,4 % |
| Bäst av 3, set 2 | 9,68 | 9,77 | +0,09 | 15,5 % | 16,4 % |
| Bäst av 3, set 3 | 9,71 | 9,91 | **+0,21** | 16,0 % | 18,0 % |
| Bäst av 5, set 1 | 9,87 | 9,93 | +0,06 | 18,3 % | 19,5 % |
| Bäst av 5, set 2 | 9,80 | 9,95 | +0,15 | 17,3 % | 19,5 % |
| Bäst av 5, set 3 | 9,77 | 9,95 | +0,19 | 17,3 % | 19,5 % |
| Bäst av 5, set 4 | 9,79 | 10,12 | +0,32 | 17,9 % | 21,6 % |
| Bäst av 5, set 5 | 9,79 | 10,18 | +0,39 | 16,9 % | 22,3 % |

**Tiebreak:** modellen underskattar tiebreak i första setet och överskattar dem i alla senare set, mest i avgörande set. Tiebreaken förklarar en stor del av felet i senare set, eftersom ett tiebreak ger setet 13 games mot ungefär 9,5 annars.

## Setresultat per set (bäst av 3), faktiskt minus förväntat i procentenheter

| Set | 6–0 | 6–1 | 6–2 | 6–3 | 6–4 | 7–5 | 7–6 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 1 | −0,25 | −0,22 | −1,04 | −0,07 | +0,44 | +0,35 | +0,78 |
| 2 | +0,52 | +1,32 | +0,49 | −0,50 | −0,90 | −0,07 | −0,86 |
| 3 | +1,03 | **+2,30** | +1,64 | −0,61 | −1,91 | −0,54 | **−1,92** |

Första setet är jämnare än modellen säger. Avgörande set är klart mer ensidiga.

## Var felet skiljer sig (tresetare, avvikelse i games)

| Grupp | Avvikelse i tresetare |
|---|---:|
| ATP | +0,17 |
| Challenger | +0,42 |
| Grus | +0,36 |
| Hard | +0,33 |
| Inomhus | +0,24 |
| Gräs | +0,54 |
| Långsam turnering (historiskt index < −0,5 procentenheter) | **+0,62** |
| Neutral turnering | +0,35 |
| Snabb turnering (> +0,5 procentenheter) | +0,05 |
| Servenivå < 0,60 | +0,42 |
| Servenivå ≥ 0,69 | +0,54 |

I raka set är avvikelsen liten överallt (−0,3 till +0,15).

## Uppdelning av felet (RPS för games, efterkalibrering skattad på åren före)

| Variant | Chans för antal set | Längd givet antal set | Bäst av 3 | Bäst av 5 |
|---|---|---|---:|---:|
| C0 | Modellen | Modellen | 3,2603 | 5,0363 |
| C1 | Efterkalibrerad | Modellen | 3,2582 (−0,0021) | 5,0265 (−0,0098) |
| C2 | Modellen | Efterkalibrerad förskjutning | 3,2575 (−0,0028) | 5,0206 (−0,0157) |
| C3 | Efterkalibrerad | Efterkalibrerad | 3,2565 (**−0,0038**) | 5,0220 (−0,0143) |
| Diagnos: känt antal set | Facit | Modellen | 1,706 | 2,134 |

- **Kalibrering av setlängden** ger mer än kalibrering av antalet set. Båda tillsammans ger −0,0038 i RPS, fyra gånger mer än turneringshastigheten (−0,0009).
- **Diagnosraden** med känt antal set halverar RPS. Större delen av osäkerheten i games kommer alltså från hur många set som spelas, men den osäkerheten kan ingen prognos före matchen ta bort. Raden är ingen användbar prognos.

## Svar på frågorna

1. **Är det antalet set eller längden på seten som är fel?** Båda, men längden mest. Modellen ger för många tresetare (+1,1 procentenheter), och tresetarna blir 0,35 games för långa.
2. **Är modellen bättre på första setet än på senare set?** Ja. Första setet är nära rätt men något för kort. Felet växer för varje set.
3. **Vilka setresultat är fel?**
   - I avgörande set överskattar modellen 6–4 och 7–6 och underskattar 6–0, 6–1 och 6–2.
   - I första setet överskattar den 6–2 och underskattar 7–6.
4. **Hur mycket kan förklaras av tiebreak?** Mycket. Tiebreakfrekvensen i avgörande set är 2 procentenheter för hög i bäst av 3 och 5 procentenheter för hög i set 5 i bäst av 5. Det motsvarar 0,07–0,17 games per set.
5. **Skillnad mellan ATP och Challenger?** Felet i tresetare är mer än dubbelt så stort på Challenger (+0,42) som på ATP (+0,17).
