# 06 Korrigering för multipla jämförelser (v3)

## Metod

- **Data:** 227 Kambi-matcher från december. Bara fullständiga marknader.
- **Skillnad per match:** modellen minus Kambi i logloss, som medel över setfamiljerna (Total Sets, Set Handicap, Set Betting) respektive game-familjerna.
- **p-värden:** tvåsidiga, ur en centrerad bootstrap med 10 000 dragningar.
- **Holm–Bonferroni:** inom varje familj av jämförelser.
- **Max-T:** gemensam bootstrap där samma block dras för alla jämförelser.
- **Kod:** `lib/v2/multipel.mjs` och `forskning/v3/multipel.mjs`.

Setvärdena här väger de tre setfamiljerna lika per match. Därför skiljer de sig från v2.0-siffrorna (M1A −0,0023), som vägde varje utfall lika.

## M1-familjen från v2.0 (alla testade vikter, 10 jämförelser, block = match)

| Modell | Marknad | Skillnad mot Kambi | Ojusterat p | Holm p | Max-T p |
|---|---|---:|---:|---:|---:|
| M0 | Set | −0,0006 | 0,95 | 0,99 | 1,00 |
| M1A (100 %) | Set | −0,0043 | 0,050 | 0,40 | 0,19 |
| M1B (90 %) | Set | −0,0055 | 0,022 | 0,22 | 0,095 |
| M1C (80 %) | Set | −0,0064 | 0,035 | 0,31 | 0,14 |
| M1D (50 %) | Set | −0,0069 | 0,23 | 0,99 | 0,62 |
| M0 | Games | +0,0137 | 0,15 | 0,99 | 0,46 |
| M1A | Games | +0,0044 | 0,14 | 0,99 | 0,44 |
| M1B | Games | +0,0044 | 0,16 | 0,99 | 0,49 |
| M1C | Games | +0,0046 | 0,19 | 0,99 | 0,55 |
| M1D | Games | +0,0064 | 0,23 | 0,99 | 0,63 |

**Ingen av set-förbättringarna klarar korrigeringen.** Bäst är M1B, med max-T p 0,095. Den försiktiga formuleringen gäller: *M1 visar en möjlig förbättring på setmarknaderna som behöver bekräftas på nya matcher.*

**Veckoblock** ger till synes starka p-värden, till exempel M1C set med max-T 0,0001. Kambi-datan omfattar bara 3 kalenderveckor, så veckobootstrapen har för få block för att vara meningsfull. Den redovisas i `06_MULTIPLE_TESTING.json` som känslighetsanalys men ska inte användas.

## Omvänd marknadsmodell (4 jämförelser, bara oberoende familjer, block = match)

| Modell | Marknad | Skillnad mot Kambi | Ojusterat p | Holm p | Max-T p |
|---|---|---:|---:|---:|---:|
| R1 (match + total games) | Set | −0,0046 | 0,025 | 0,071 | 0,055 |
| R2 (match + games set 1) | Set | −0,0051 | 0,024 | 0,071 | 0,055 |
| R4 (match + game handicap) | Set | −0,0055 | 0,027 | 0,071 | 0,062 |
| R3 (match + total sets) | Games | +0,1026 | 0,0001 | 0,0004 | 0,0002 |

- **R1, R2 och R4** ligger strax ovanför 5 % efter korrigering.
- **R3** är signifikant **sämre** än Kambi.

## Slutsats

Inget set-resultat på december-datan överlever korrigeringen. Därför är M1C förregistrerad som enda primära modell i det frysta testet (`08_M1C_TESTPROTOKOLL.md`). Där prövas den på helt nya matcher med en enda primär jämförelse.
