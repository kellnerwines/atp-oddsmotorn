# 03 Omvänd marknadsmodell (v3)

## Upplägg

- **Inverteringen:** servechanserna (pA, pB) sätts så att poängmodellen återger både Kambis matchchans och en andra Kambi-marknad. För varje servenivå S = (pA + pB)/2 sätts skillnaden så att matchchansen träffar. Sedan söks det S där den andra marknaden också träffar: grovt rutnät 0,50–0,82, bisektion i varje intervall med teckenbyte, och vid flera lösningar den som ligger närmast den egna nivån.
- **Dagsform:** V0, som i produktionen.
- **Data:** 227 Kambi-matcher från december med resultat. Bara fullständiga marknader. Den senaste prognosen före start per match.
- **Vikt:** varje match väger lika. En marknad är en observation, setresultat räknas som en flerutfallsmarknad, och flera linjer medelvärdesbildas inom matchen.
- **Ankarets familj räknas inte som oberoende.** Används total games som ankare utvärderas inga game-marknader som oberoende prognoser.
- **Kod:** `lib/v2/omvand.mjs` och `forskning/v3/omvand-marknad.mjs`.

## Numerisk kontroll

Se `03_NUMERICAL_VALIDATION.json`. Testet använde 10 000 syntetiska matcher med kända servechanser:
- pA och pB mellan 0,52 och 0,78.
- 10 % bäst av 5.
- Ankrade på matchvinnare och total games, på linjen närmast medianen.

| | Exakta sannolikheter | Avrundade odds (6 % marginal, två decimaler) |
|---|---:|---:|
| Konvergerade | 10 000 av 10 000 | 10 000 av 10 000 |
| Flera lösningar, kant eller ej monoton | 0 | 0 |
| Medelabsolutfel i servechans | < 0,00001 | 0,00037 |
| Största fel | < 0,00001 | 0,0037 |

Inverteringen är alltså numeriskt säker. Avrundade odds ger fel på ungefär 0,04 procentenheter i servechans.

På riktiga Kambi-matcher:

| Ankare | Försök | Konvergerade | Unik lösning | Flera lösningar | Vid kanten | Ej monoton |
|---|---:|---:|---:|---:|---:|---:|
| R1 Total Games | 220 | 220 | 220 | 0 | 0 | 0 |
| R2 Games i första set | 189 | 189 | 189 | 0 | 0 | 0 |
| R3 Total Sets | 227 | 184 | 176 | 0 | 15 | **227** |
| R4 Game Handicap | 189 | 186 | 171 | 8 | 10 | 16 |

- **Total games och games i första set** bestämmer servenivån entydigt. Sambandet är monotont i varje match.
- **Total sets gör det inte.** Chansen för tre set är inte monoton i servenivån, och 43 matcher saknar lösning. R3 är därför numeriskt svag och ska inte användas.

## Resultat mot Kambi

Logloss, modellen minus Kambi, per match. Minus = bättre. 95 %-intervall med bootstrap över matcher. \* = ankarets familj, inte oberoende.

| Modell | Total Sets | Set Handicap | Set Betting | Total Games | Game Handicap | Games set 1 | Spelarens games |
|---|---:|---:|---:|---:|---:|---:|---:|
| M0 (egen) | −0,0050 | +0,0037 | −0,0024 | +0,0105 | +0,0261 | +0,0039 | +0,0275 |
| M1A (100 % Kambi-match) | −0,0018 | −0,0007 | −0,0106 | +0,0051 | +0,0057 | +0,0012 | +0,0066 |
| M1C (80 %) | −0,0021 | −0,0035 | −0,0142 | +0,0061 | +0,0050 | +0,0016 | +0,0075 |
| **R1** (match + total games) | −0,0021 | −0,0008 | −0,0110 | −0,0006\* | −0,0003\* | −0,0018\* | +0,0019\* |
| R2 (match + games set 1) | −0,0031 | −0,0006 | −0,0117 | +0,0004\* | +0,0002\* | −0,0006\* | +0,0021\* |
| R3 (match + total sets) | +0,0003\* | +0,0000\* | −0,0092\* | +0,1262 | +0,0688 | +0,1477 | +0,0618 |
| R4 (match + game handicap) | −0,0036 | −0,0008 | −0,0121 | +0,0049\* | +0,0003\* | +0,0034\* | +0,0022\* |

Intervallen för setmarknaderna ligger mellan ±0,002 och ±0,01. Inga skillnader mellan M1A och R1, R2 eller R4 på set är signifikanta.

**Regulariserad invertering (R5)** minimerar (g − G)² + λ(S − S₀)². Den är sämre än exakt invertering på game-marknaderna och lika på set. Ju större λ, desto närmare M1A.

**Marginaljustering i ankaret (R1):**

| Metod | Total Sets | Set Handicap | Set Betting |
|---|---:|---:|---:|
| Proportionell | −0,0021 | −0,0008 | −0,0110 |
| Additiv | −0,0027 | −0,0039 | −0,0158 |
| Potens | −0,0031 | −0,0056 | −0,0181 |

Kambis jämförelsevärde är hela tiden proportionellt marginaljusterat.

## Servenivå mot faktisk serveprestation

216 matcher har poängstatistik i efterhand. Faktisk nivå = andel vunna servepoäng för båda spelarna tillsammans.

| Skattning | Bias | Medelabsolutfel |
|---|---:|---:|
| Egen rating | **−0,0062** | 0,0407 |
| R1 (Kambis matchvinnare och total games) | +0,0001 | 0,0421 |
| R3 (total sets) | +0,0912 | 0,1028 |

- **Skillnad:** Kambis implicita servenivå ligger i snitt 0,0069 över den egna, med en genomsnittlig absolut skillnad på 0,020.
- **Bias:** egen rating underskattar servenivån med 0,6 procentenheter i de här matcherna. Kambis implicita nivå har ingen bias.
- **Medelabsolutfel:** nästan lika för båda, eftersom en enskild match är en mycket brusig observation.

## Svar på huvudfrågan

**Nästan hela underprestationen på games beror på servenivån.**

- **När servenivån kommer från Kambi:** med total games som ankare (R1) blir modellen lika bra som Kambi på de game-marknader som inte användes som ankare:
  - games i första set −0,0018
  - game handicap −0,0003
  - spelarens games +0,0019
  
  Med egen servenivå (M1A) var de +0,0012, +0,0057 och +0,0066. Poängmodellens matematik räcker alltså för att räkna om en given servenivå till de andra game-marknaderna.
- **Det som saknas** är en lika bra skattning av servenivån före matchen: turneringens förhållanden och spelarnas dagsaktuella serve.
- **Setprognoserna blir inte bättre** med marknadsbaserad servenivå. Set-marknaderna beror framför allt på matchchansen och inte på servenivån.

## Att följa upp

- **Marginaljusteringen** påverkar set-marknaderna mer än ankaret gör. Med additiv eller potens i stället för proportionell för matchvinnaren blir set handicap 0,003–0,005 bättre. Det bör testas på M1C, och Kambis jämförelsevärde bör räknas med samma metod, innan något dras av det.
- **Set Betting** visar −0,011 till −0,018 mot Kambi för alla förankrade modeller. Marknaden har fyra utfall och hög marginal. Fördelen kan bero på marginaljusteringen snarare än på modellen. Den ska inte tolkas som värde förrän det är kontrollerat.
- **Urvalet** är 227 matcher från december, mest Challenger i Asien och Sydamerika. Allt ovan är utvecklingsdata.
