# Kompletterande data – backtest 2026-12-14

Bara experiment. Ingenting här påverkar den modell som körs. Skripten ligger i `forskning/` och läser `data/` utan att skriva dit.

```
node forskning/features.mjs      # ~10 s, en rad per match sedan 2014 med kandidat-features (före matchen)
node forskning/matchvinnare.mjs  # logistisk regression ovanpå dagens modell, träning 2016–nov 2024, test dec 2024–nu
TEST=20231201 SLUT=20241201 node forskning/matchvinnare.mjs   # kontroll på ett annat testår
node forskning/kambi.mjs         # mot sparade Kambi-odds (120 matcher med resultat och features)
N=4000 node forskning/games.mjs  # games- och setmarknader: banans fart och dagsformens spridning
TD=<mapp med tennis-datas ÅÅÅÅ.csv> node forskning/marknadsodds.mjs   # mot historiska ATP-odds (filerna checkas inte in)
```

## Mot historiska marknadsodds, ATP-touren 2014–2026 (tennis-data.co.uk)

Dagens modell är räknad som den hade varit då, alltså bara på matcher före. Undantaget är de fyra trimmade parametrarna, som är satta på data till och med 2026. Modellen har jämförts med ungefär slutodds för matchvinnare, med marginalen borträknad.
29 900 matcher på ATP-touren (huvudlottning) kopplades till vår data. 12 % kunde inte kopplas säkert på namn och datum. Datan har ingen Challenger.

| Från 2016 | Matcher | Logloss modell | Logloss bok | Spel ≥5 % värde | Avkastning |
|---|---|---|---|---|---|
| Pinnacle | 22 975 | 0,597 | 0,582 | 13 757 | −4,7 % ±1,3 |
| Bet365 | 25 353 | 0,598 | 0,584 | 11 699 | −9,4 % ±1,3 |
| Bästa odds (Oddsportal max) | 25 392 | 0,598 | 0,583 | 17 870 | −0,4 % ±1,2 |
| Betfair (bara 2025) | 2 841 | 0,608 | 0,594 | 1 949 | −2,0 % ±3,3 |

- Modellen är sämre än Pinnacle varje år 2014–2025, med 0,007–0,027 i logloss. Avkastningen mot Pinnacle är negativ varje år utom 2021 (+4 % ±4).
- Modellen tillför ingenting utöver Pinnacles odds. Vid vägning i logit-skala, skattad 2016–2023, blir bästa vikt för modellen 0. Under 2024–2026 ger den vägda chansen samma logloss som Pinnacle ensam (0,5863).
- Kalibrering: modellen är för säker i ändarna. Där den säger 6 % vinner spelaren 7,6 %, och där den säger 84,5 % vinner spelaren 81,9 %. Pinnacle ligger närmare.
- Med de nya features (orört från dec 2024) blir logloss mot Pinnacle 0,6075 mot dagens 0,6136. Pinnacle ligger på 0,5957, så gapet krymper från 0,018 till 0,012. Avkastningen är −5,5 % ±4,4.

**Per rankingnivå (sämst rankade spelaren i matchen), Pinnacle / Bet365:**

| Nivå | Matcher | Logloss modell / Pinnacle | Avkastning Pinnacle | Avkastning Bet365 |
|---|---|---|---|---|
| Båda topp 50 | 5 585 | 0,597 / 0,583 | −3,7 % ±2,7 | −8,5 % ±2,8 |
| 51–100 | 8 997 | 0,608 / 0,591 | −6,9 % ±2,0 | −12,1 % ±2,0 |
| 101–300 | 7 291 | 0,596 / 0,582 | −3,9 % ±2,3 | −9,1 % ±2,4 |
| Någon över 300 | 1 050 | 0,516 / 0,505 | +2,3 % ±5,8 | +6,6 % ±6,1 |

Mellanskiktet 101–300 ser ut som resten: modellen är ungefär 0,014 sämre än Pinnacle och går back. Gruppen över 300 är plus men liten. Den ligger inom ett medelfel från noll och är sämre i logloss, så den är inget belägg för en fördel.

**Per datamängd (spelaren med minst antal matcher med statistik), Pinnacle:**
Med 80–199 matcher är logloss 0,616 mot 0,598 och avkastningen −5,1 % ±2,6. Med 200 eller fler är det 0,595 mot 0,581 och −4,7 % ±1,6. Grupperna under 80 matcher är få (94–789) och spretiga. Underläget krymper inte med mer data, vilket stämmer med Kambi-jämförelsen på Challenger.

### Spela där andra bolag avviker från Pinnacle (utan vår modell)

`TD=… node forskning/avvikelse.mjs`. Pinnacles odds utan marginal räknas som sann chans, för 32 406 ATP-matcher 2013–2026.

| Spela på | Värde mot Pinnacle | Spel | Avkastning |
|---|---|---|---|
| Bet365 | ≥2 % | 2 212 | −1,6 % ±3,5 |
| Bet365 | ≥3 % | 1 631 | −7,0 % ±4,0 |
| Bet365 | ≥5 % | 909 | −17,4 % ±5,5 |
| Bästa odds (Oddsportal max) | ≥2 % | 15 121 | +2,8 % ±1,5 |
| Bästa odds (Oddsportal max) | ≥3 % | 11 688 | +3,5 % ±1,9 |
| Bästa odds (Oddsportal max) | ≥5 % | 7 257 | +4,4 % ±2,7 |

- **Bet365:** ju större avvikelsen från Pinnacle är, desto sämre går det. När ett enskilt mjukt bolag avviker är det alltså oftast bolaget som har rätt, eller som redan har flyttat sig, inte ett fel att spela på.
- **Bet365 per ranking (≥3 %):** topp 50 +1 % ±9, 51–100 −1 % ±6, 101–300 −12 % ±7, över 300 −29 % ±17. Mellanskiktet är inte bättre.
- **Bästa odds:** ger plus på alla nivåer, men inte varje år (2015 −17 till −22 %, 2023 −4 till −16 %). Max hos Oddsportal är det högsta oddset hos något bolag under hela tiden matchen låg ute. Det är ofta gamla eller kortlivade odds, odds hos bolag som begränsar vinnare, och ibland börsodds före kommission. Avkastningen går därför inte att få i praktiken, och plusset ska inte räknas som belägg.
- **Vår modell vägd mot Pinnacle:** bästa vikt för modellen är 0. Pinnacle ensam är lika bra eller bättre (se ovan).
- **Slutsats för Kambi:** historiskt ger en avvikelse hos ett vanligt bolag mot Pinnacle inget att spela på vid slutodds. Idén kan bara fungera om man kommer in innan bolaget hinner flytta oddset, alltså när den mjuka linjen just har blivit gammal. Det kräver levande odds från en skarp källa med tidsstämpel, och det går inte att testa med den här datan.

### Källor för öppnings-/slutodds och Challenger-odds

- **tennis-data.co.uk:** bara ATP-touren och ett odds per match, ungefär slutodds. Inga öppningsodds. robots.txt tillåter vår bot. Villkoren säger att filerna är för privatpersoner, inte för kommersiellt bruk. Därför ligger filerna bara lokalt och checkas inte in. Om ATG-bruk räknas som kommersiellt behöver du avgöra. Rättelse: jag skrev tidigare att fillänkarna gav 404. De ligger under en annan sökväg och fungerar.
- **OddsPortal:** har både öppnings- och slutodds och Challenger. robots.txt spärrar alla arkivsidor (`*-2007*` till `*-2024*`) och anropen som laddar oddsen (`ajax-…`, `match-event`). Ej tillåtet, så inget har hämtats.
- **Betfair Historical Data:** kräver konto och är inte prövat.
- **Pinnacle:** Cloudflare 403, kringgås inte.
- **The Odds API, Sportradar och liknande:** betaltjänster med nyckel, inte prövade.
- **Slutsats:** det finns ingen öppen och tillåten källa med öppnings- och slutodds eller Challenger-odds. Vår egen insamling (`slutodds.mjs`) är det enda underlaget för oddsrörelser och för Challenger.

## Matchvinnare, historiskt (25 426 matcher, dec 2024–dec 2026)

Dagens modell har logloss 0,6230: 0,6145 på ATP-nivå och 0,6266 på Challenger.
Tabellen visar ändringen i tusendelar när varje feature läggs till för sig. Minus är bättre, och ± är ett medelfel.

| Feature | Alla | ATP | Challenger |
|---|---|---|---|
| Ålder (linjärt + kvadrat) | −2,5 ±0,5 | −3,8 ±0,8 | −2,0 ±0,6 |
| Vila/uppehåll sedan förra turneringen | −1,3 ±0,3 | −2,3 ±0,4 | −0,9 ±0,4 |
| Matcher senaste 30 dagarna | −1,0 ±0,2 | −1,9 ±0,5 | −0,6 ±0,3 |
| Hemmaplan (nation = turneringens land) | −0,3 ±0,2 | −0,1 | −0,4 |
| Trötthet i turneringen (matcher, minuter) | −0,3 ±0,1 | +0,2 | −0,5 |
| Elo-varianter (gamemarginal, K efter nivå, startnivå, fri underlagsblandning) | −0,1 till −0,25 | ±0 | −0,2 till −0,4 |
| Inbördes möten | −0,2 ±0,05 | −0,3 | −0,1 |
| Banans fart × servestyrka | −0,2 ±0,1 | −0,2 | −0,2 |
| Resa till ny världsdel, vänsterhänt, längd, form, uppgav nyss | ±0 | ±0 | ±0 |
| **Allt ovan tillsammans** | **−6,1 ±0,7** | **−7,7 ±1,2** | **−5,4 ±0,8** |

Kontrollen på teståret dec 2023–nov 2024 gav −4,8 ±1,0, så effekten håller.
Som jämförelse är Kambi ungefär 30 tusendelar bättre än modellen på matchvinnare. Det nya täcker alltså en femtedel av gapet eller mindre.

## Mot Kambi (120 matcher sedan 2026-12-03)

Varje utfall i en marknad räknas som ett eget ja/nej-utfall.

| Logloss | Dagens (omräknad) | Med nya features | Kambi | Nya, vägd 20/80 mot Kambi |
|---|---|---|---|---|
| Matchvinnare | 0,554 | 0,545 | 0,522 | 0,523 |
| Set-marknader | 0,553 | 0,550 | 0,552 | 0,543 |
| Games-marknader | 0,697 | 0,692 | 0,677 | 0,671 |

- Nya mot dagens: −0,009 ±0,009 på matchvinnare och −0,003 ±0,005 på set. Det går åt rätt håll men är inom bruset.
- Set handicap, modellen mot Kambi: −0,016 ±0,032. Ingen belagd fördel.
- 120 matcher räcker inte för att avgöra skillnader under ungefär 0,02.

## Games-marknader, historiskt (4 081 matcher i bäst av 3)

- Banans fart flyttar inte logloss. Måttet är serve-poäng vid tidigare upplagor av samma turnering och fångar höjd, bollar och inomhus. Serve-/returstyrkan per underlag tar redan upp det.
- Modellen överskattar antalet games i Challenger: 23,3 mot utfallets 22,7. Med dagsformens spridning sd 0,045 för Challenger blir snittet 22,7. Logloss blir 0,0013 bättre på över/under 22,5, 0,0018 bättre på exakt antal games och 0,0008 bättre på antal set. Dagens sd 0,035 trimmas bara på ATP-nivå, och där ska den ligga kvar.

## Datakällor

| Källa | Licens/villkor | Challenger | Hämtning | Bedömning |
|---|---|---|---|---|
| ManTennisData (används redan) | MIT | ja, inkl. kval | GitHub, veckovis | Allt som hjälpte ovan finns redan här (ålder, nation, längd, hand, matchlängd). |
| Sackmanns arkiv (spegling) | CC BY-NC-SA, icke-kommersiellt | ja, även ITF utan statistik | GitHub, frusen juni 2026 | Ej användbar: licensen och ingen uppdatering. Originalet ger 404. |
| tennis-data.co.uk | "private individuals only, not commercial" | nej, bara ATP-touren | CSV/XLSX per år, robots tillåter | Används för backtesten nedan, lokalt och utan incheckning. |
| Tennis Abstract | inga öppna villkor | delvis | svarar 403 för vår bot | Kringgås inte. Elo-sidorna bygger på samma idé som vår Elo. |
| ITF (M15/M25) | inget öppet API; data licensieras via Sportradar | – | bara webbsidor | Ej hämtat. Testet med startnivå efter nivå tyder på liten nytta för spelare med ≥10 matcher. |
| Oddsportal, Pinnacle | villkoren förbjuder skrapning / Cloudflare 403 | – | – | Kringgås inte. |
| Höjd, bollar, väder | ingen öppen källa för bollar | – | – | Fångas av banans fart och gav inget. |

## Rekommendation

0. Huvudbesked: på 23 000 ATP-matcher har modellen inte slagit Pinnacle eller Bet365 något år, inte på någon rankingnivå och inte med mer data. Den tillför ingenting utöver Pinnacles odds. Det mesta pekar mot att den inte heller slår Kambi. Den gör mest nytta som läs- och analysverktyg, inte som spelsignal.

1. Bygg in ett efterkalibreringslager på matchvinnaren med ålder, vila/uppehåll, matcher senaste 30 dagarna, hemmaplan och inbördes möten. Det kräver ingen ny datakälla. Väntad vinst är 0,005–0,006 i logloss. Det slår inte Kambi.
2. Ge Challenger en egen sd på 0,045. Då försvinner överskattningen av games.
3. Hämta inga nya externa källor till modellen. ITF saknar öppet API. Historiska odds finns bara för ATP-touren (tennis-data, privat bruk) och har redan använts här.
4. Låt `kalibrera.mjs` skatta Kambi-vikten när 150 matcher finns. 20/80 ser bäst ut nu, men skillnaden ligger inom bruset.
5. Gröna set-spel: inget här visar att modellen har en fördel. Testet kan gå vidare, men en förlust är det väntade utfallet.
