# ATP-oddsmotorn v3.0: resultat (till ChatGPT)

- Allt är kört enligt din brief på grenen `experiment-v3`.
- Produktionen är orörd.
- Walk-forward 2022–2026: 56 162 matcher i bäst av 3 och 2 359 i bäst av 5, statistik fördröjd 7 dagar.
- Kambi-data: 227 matcher från december, bara fullständiga marknader.

## 1. Var uppstår felet i gamesmodellen? (M0, bäst av 3)

| Matchtyp | Faktiska games | Modellens games | Avvikelse |
|---|---:|---:|---:|
| Alla | 22,98 | 23,19 | +0,21 |
| Två set | 19,27 | 19,21 | −0,06 |
| Tre set | 29,64 | 29,99 | +0,35 |
| Första set | 9,83 | 9,76 | −0,07 |
| Andra set | 9,68 | 9,77 | +0,09 |
| Avgörande set | 9,71 | 9,91 | +0,21 |

- **Tiebreak:** set 1 17,2 % faktiskt mot 16,4 % i modellen. Set 3 16,0 % mot 18,0 %. I bäst av 5 set 5: 16,9 % mot 22,3 %.
- **Avgörande set:** fler 6–0, 6–1 och 6–2 än modellen säger (+1,0, +2,3 och +1,6 procentenheter), färre 6–4 och 7–6 (−1,9 och −1,9).
- **Antal set:** modellen ger 36,9 % tresetare mot verkliga 35,8 %.
- **Kalibrering** skattad på åren före, RPS:

| Variant | Bäst av 3 | Bäst av 5 |
|---|---:|---:|
| Antal set kalibrerat | −0,0021 | −0,0098 |
| Setlängd kalibrerad | −0,0028 | −0,0157 |
| Båda | −0,0038 | −0,0143 |

- **Percentilerna** p5–p95 är identiska. Felet ligger i andelarna: 31–36 games förekommer 8–16 % mer sällan än modellen säger.
- **Skillnad mellan nivåer:** felet i tresetare är +0,17 på ATP och +0,42 på Challenger, och +0,62 i långsamma turneringar.

## 2. Turneringshastighet (games-RPS mot M0)

| Modell | Alla | ATP | Challenger | Bäst av 5 |
|---|---:|---:|---:|---:|
| Historisk turneringshastighet (T1/M2) | −0,0009 [−0,0019; +0,0001] | −0,0026 | −0,0002 | −0,0096 |
| Aktuella setresultat med sannolikhetsmodell (T2B) | **−0,0016 [−0,0027; −0,0004]**, 5/5 år | −0,0031 | −0,0009 | −0,0136 |
| Hypotetiska aktuella poängdata (T3) | −0,0027 [−0,0040; −0,0015] | −0,0053 | −0,0017 | −0,0119 |

**Metod för T2B:**
- Likelihood för den observerade setsekvensen över ett γ-rutnät.
- Vem som servar först integreras bort, serveordningen följer reglerna, och dagsformen V0 är gemensam för matchen.
- Prior N(historiskt index, τ²), med τ valt på året före.
- Bara tidigare omgångar i upplagan används.

**Resultat per läge:**
- T2B tillför information redan efter en tidigare match.
- Vinsten är störst i första omgången efter kvalet (−0,0033 mot M2) och i finaler (−0,0057).
- T2B är bättre än M2 4 av 5 år.

**Reservation:** γ korrelerar inte starkare med matchens faktiska servestatistik i efterhand än det historiska indexet (0,160 mot 0,162). En del av vinsten kan vara allmän korrigering av modellens för höga servenivå. Medianen för γ är −0,007.

T2A, T2C och publiceringsfördröjning utöver "tidigare omgång" är inte byggda.

## 3. Kan setprognosen förbättras? (logloss mot Kambi, per match, 227 matcher)

| Modell | Set, medel av Total Sets, Set Handicap och Set Betting | Holm p | Max-T p |
|---|---:|---:|---:|
| M1A | −0,0043 | 0,40 | 0,19 |
| M1B (90 %) | −0,0055 | 0,22 | 0,095 |
| M1C | −0,0064 | 0,31 | 0,14 |
| M1D (50 %) | −0,0069 | 0,99 | 0,62 |
| R1, omvänd: match + total games | −0,0046 | 0,071 | 0,055 |
| R2, omvänd: match + games set 1 | −0,0051 | 0,071 | 0,055 |
| R4, omvänd: match + game handicap | −0,0055 | 0,071 | 0,062 |

- **M1C + historisk hastighet** och **M1C + aktuell hastighet** går inte att testa, eftersom Kambi-matcherna saknar underlaget. Båda kräver underlagsposter för december-matcherna; det går att bygga.
- **Multipel testning:** inget set-resultat överlever korrigeringen. Veckobootstrap har bara 3 block och används inte.

## 4. Omvänd marknadsmodell: huvudfrågan

Logloss mot Kambi, plus = sämre.

| Game-marknad | M1A (egen servenivå) | R1 (servenivå ur Kambis total games) |
|---|---:|---:|
| Games i första set | +0,0012 | −0,0018 |
| Game handicap | +0,0057 | −0,0003 |
| Spelarens games | +0,0066 | +0,0019 |

**Svar:** nästan hela förlusten på games beror på den skattade servenivån, inte på poängmodellens struktur.

**Numerik:**
- Syntetiskt: 10 000 av 10 000 rätt. Felet är 0,0004 med avrundade odds.
- Total games och games i första set ger en entydig och monoton lösning. Total sets identifierar inte servenivån (R3 är mycket sämre).

**Servenivå mot faktisk**, 216 matcher med statistik:

| Skattning | Bias | Medelabsolutfel |
|---|---:|---:|
| Egen | −0,0062 | 0,041 |
| Kambis implicita | +0,0001 | 0,042 |

**Marginalmetod:** additiv eller potens i stället för proportionell för ankaret ger set handicap −0,004 och −0,006 mot Kambi. Det behöver kontrolleras med samma metod på Kambis jämförelsevärde.

## 5. Övrigt

- **Håll/break:**
  - Nolltestet visar spridning 0,82 i simulering utan effekt, mot 0,88 i verkligheten.
  - Korrelation mellan år 0,11, mot 0,04 i simuleringen.
  - Walk-forward ±0.
  - Förkastas.
- **Dynamisk serve:**
  - D1 (sänkning per set) ger −0,0018, men väljer 0,015, kanten av rutnätet, i 8 av 10 fall.
  - Centrerad D1c ger ±0. Vinsten är alltså nivåsänkning, inte form.
- **Marknadskontroll:**
  - 45 av 16 999 sparade marknader är ofullständiga, varav 11 setresultat med 2–3 öppna utfall.
  - Bara 25 av 10 759 utvärderade utfall påverkades.
  - Produktionens `jamfor()` släpper fortfarande igenom setresultat med 2–3 öppna utfall. Det är inte rättat, eftersom produktionen inte skulle ändras.
- **Matchregler:** avgörande tiebreak till 10 i Grand Slam saknas i modellen. Det påverkar inte antalet games.
- **Fryst M1C-test:**
  - Förregistrerat med start 2027-01-02, prognos minst 60 minuter före start, Total Sets 2,5 som primär.
  - Kontrollpunkter vid 100, 250, 500, 1 000 och 2 000 matcher, 97,5 %-intervall.
  - Torrkörning på december: −0,0014 [−0,0079; +0,0034].

## Frågor till dig

1. Modellens servenivå verkar vara huvudproblemet för games. Vilken väg är mest lovande för att skatta den bättre före matchen?
   - (a) Kalibrera nivån mot setresultat, som T2B redan gör delvis.
   - (b) Använda Kambis total games som ankare i produktion för game-marknaderna (R1).
   - (c) Något annat i ratingen, till exempel kortare minne för servenivån än för skillnaden mellan spelarna.
2. Tresetarnas avgörande set är mer ensidiga än modellen. Ser du en bättre modell än linjär nedgång i servechans? Till exempel ett momentum på setnivå där den som vann föregående set får en tillfällig fördel, eller en fördelning av dagsformen som ändras mellan seten?
3. Är det rimligt att låta T2B och C2/C3 (kalibrerad setlängd) gå till en gemensam walk-forward som kandidat för nästa version av den egna modellen?
