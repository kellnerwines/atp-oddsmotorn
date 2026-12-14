# Kompletterande data – backtest 2026-12-14

Bara experiment. Ingenting här påverkar den modell som körs. Skripten ligger i `forskning/` och läser `data/` utan att skriva dit.

```
node forskning/features.mjs      # ~10 s, en rad per match sedan 2014 med kandidat-features (före matchen)
node forskning/matchvinnare.mjs  # logistisk regression ovanpå dagens modell, träning 2016–nov 2024, test dec 2024–nu
TEST=20231201 SLUT=20241201 node forskning/matchvinnare.mjs   # kontroll på ett annat testår
node forskning/kambi.mjs         # mot sparade Kambi-odds (120 matcher med resultat och features)
N=4000 node forskning/games.mjs  # games- och setmarknader: banans fart och dagsformens spridning
```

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
| tennis-data.co.uk | "private individuals only, not commercial" | nej, bara ATP-touren | fillänkarna ger 404 | Ej användbar. Hade annars gett historiska stängningsodds för backtest mot marknaden. |
| Tennis Abstract | inga öppna villkor | delvis | svarar 403 för vår bot | Kringgås inte. Elo-sidorna bygger på samma idé som vår Elo. |
| ITF (M15/M25) | inget öppet API; data licensieras via Sportradar | – | bara webbsidor | Ej hämtat. Testet med startnivå efter nivå tyder på liten nytta för spelare med ≥10 matcher. |
| Oddsportal, Pinnacle | villkoren förbjuder skrapning / Cloudflare 403 | – | – | Kringgås inte. |
| Höjd, bollar, väder | ingen öppen källa för bollar | – | – | Fångas av banans fart och gav inget. |

## Rekommendation

1. Bygg in ett efterkalibreringslager på matchvinnaren med ålder, vila/uppehåll, matcher senaste 30 dagarna, hemmaplan och inbördes möten. Det kräver ingen ny datakälla. Väntad vinst är 0,005–0,006 i logloss. Det slår inte Kambi.
2. Ge Challenger en egen sd på 0,045. Då försvinner överskattningen av games.
3. Hämta inga nya externa källor. De som kunde ha hjälpt, främst historiska stängningsodds och ITF, är icke-kommersiella, blockerade eller saknar öppet API.
4. Låt `kalibrera.mjs` skatta Kambi-vikten när 150 matcher finns. 20/80 ser bäst ut nu, men skillnaden ligger inom bruset.
5. Gröna set-spel: inget här visar att modellen har en fördel. Testet kan gå vidare, men en förlust är det väntade utfallet.
