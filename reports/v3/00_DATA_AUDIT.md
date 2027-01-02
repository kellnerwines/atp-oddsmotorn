# 00 Datakontroll (v3, 2027-01-01)

## Isolering från produktionen

- **Labbet** ligger i `~/Documents/atp-odds` på grenen `experiment-v3`.
- **Produktionen** körs från kopian `~/atp-odds` (launchd, kor.sh och slutodds). Den är identisk med `main` (e8bdb3b), kontrollerat fil för fil.
- **Data:** labbet läser en kopia av produktionens data, gjord med `rsync` utan `experiments` och `pages`. Det skriver bara till `data/experiments/`, `data/lab/` och `reports/v3/`.
- **Inget ändrat:** produktionskoden, reglerna för gröna spel, oddsinsamlingen och den publicerade sidan.
- **Enda kodändringen utanför forskningsmapparna:** `lib/data.mjs` läser nu också servegames och breakbollar. Fälten läggs bara till, och produktionens kopia är oförändrad.

## Fullständiga marknader

`lib/v2/marknadskontroll.mjs` kontrollerar varje marknad:
- Giltiga odds och inga dubbletter.
- Setresultat: alla fyra utfall i bäst av 3, alla sex i bäst av 5.
- Över/under: både Over och Under på samma linje.
- Handicap: motsatta linjer och rätt spelarnamn.
- Tvåvägsmarknader: exakt de två spelarna.

Utfallen i en marknad kommer alltid från samma betoffer och samma hämtning, eftersom Kambi levererar dem så.

**Alla sparade hämtningar:** 82 filer, 837 matcher och 16 999 marknader. 45 marknader är ofullständiga:

| Orsak | Antal |
|---|---:|
| Bara ett öppet utfall | 26 |
| Setresultat med 3 av 4 utfall öppna | 7 |
| Setresultat med 2 av 4 utfall öppna | 4 |
| Fel antal utfall (Most Aces, rätt setresultat per set) | 8 |

**Prognoserna som utvärderas:** 259 matcher och 10 759 jämförda utfall. 25 utfall kommer från ofullständiga marknader:

| Marknad | Utfall från ofullständiga marknader |
|---|---:|
| Set Handicap | 6 |
| Spelarens games | 5 |
| Game Handicap | 5 |
| Set Betting | 5 |
| Total Sets | 4 |

De kommer från prognoser före rättelsen i fcd8620, och setresultat med bara 3 av 4 utfall öppna.

**Påverkan:** för liten för att ändra någon slutsats. All v3-utvärdering utesluter ändå ofullständiga marknader.

**Kvarvarande brist i produktionen:** `jamfor()` släpper fortfarande igenom setresultat med 2–3 öppna utfall. Marginalen fördelas då på de öppna utfallen, vilket ger ett för högt Kambi-värde och kan ge falskt värde. Det gäller 11 av 837 marknader. Rättelsen är en rad, men den är inte gjord eftersom produktionen inte skulle ändras.

## Historiska odds lokalt

- **tennis-data.co.uk:** filerna som användes i december (22 975 matcher med Pinnacle, 25 353 med Bet365) låg i en tillfällig sessionsmapp som har rensats. De finns inte kvar. `forskning/marknadsodds.mjs` läser dem från en mapp som anges med `TD=`.
- **Nedladdning:** sajten spärrar nu AI-botar i robots.txt, så de hämtas inte igen. Simon kan ladda ner årsfilerna själv för privat bruk. Då kan M1 testas historiskt med Pinnacles slutodds som ankare.
- **Kambi:** alla egna Kambi-odds finns kvar. Det är 82 hämtningar i `data/odds/` med alla marknader, öppningsodds för 114 matcher i `data/oddshistorik/` och 80 prognosfiler. Det är enda källan till set- och game-odds.
- **Andra källor:** inga andra historiska set- eller game-odds finns lokalt.

## Matchregler i poängmodellen

| Regel | Status |
|---|---|
| Bäst av 3 och bäst av 5 | Rätt |
| Tiebreak till 7 vid 6–6 | Rätt |
| Vem som servar först | Okänd; modellen väger in båda med chans ½ |
| Serveordning i nästa set | Växlar efter udda antal games. Tiebreaket räknas som det trettonde gamet, så den som tog emot först i tiebreaket servar först i nästa set. Rätt |
| Serveordning i tiebreaket | 1, 2, 2, 2 … Rätt |
| Avgörande set i Grand Slam | **Inte modellerat.** Sedan 2022 spelas tiebreak till 10 vid 6–6. Modellen räknar med tiebreak till 7. Antal games påverkas inte (13 i setet), bara vem som vinner setet. 2 359 matcher i bäst av 5 |
| Matchtiebreak i stället för avgörande set | Förekommer inte i ATP-singel |
| Uppgivna matcher, walkovers, diskvalifikationer | Utesluts från utvärderingen (2 783) |
| Avvikande format | Utesluts (199 matcher, till exempel Next Gen med set till 4) |

Regressionstester finns i `tests/v2.test.mjs`. De kontrollerar att fördelningarna summerar till ett, att matchchansen stämmer med setresultaten, att v2-modellen stämmer med produktionens poängmodell, att kvadraturen är rätt, att förankringen är symmetrisk, att hall() kan inverteras, att setresultat med dynamisk serve summerar till ett, och att marknader med ett utfall utesluts.
