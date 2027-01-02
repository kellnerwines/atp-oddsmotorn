# Testprotokoll: fryst M1C på setmarknader (2027)

Protokollet låstes 2027-01-01, innan någon testmatch spelats. Konfigurationen finns i `config/frozen-m1c-2027.json` (hash `79bb4527d90bcbe9`).

## Modeller

| Id | Matchchans | Servenivå och övriga marknader |
|---|---|---|
| LIVE_KAMBI | Kambis odds, proportionell marginaljustering | – |
| LIVE_M0 | Egen efterkalibrerad | Egen rating, poängmodellen, dagsform V0 |
| LIVE_M1A | 100 % Kambi | Som M0 |
| LIVE_M1C | sigmoid(0,8·logit(Kambi) + 0,2·logit(egen)) | Som M0 |

Modellversionen är `M1C_FROZEN_2027_V1`, och parametrarna ändras inte under testet. Spelarstyrkorna uppdateras som i produktionen i dag (commit e8bdb3b):
- Elo direkt efter varje resultat.
- Serve- och returstatistik när ManTennisData publicerar den.
- Ratingparametrarna trimmas om av produktionens vanliga rutin.

Testet mäter alltså M1C-regeln ovanpå den löpande produktionsratingen. Om produktionens rating ändras under året noteras det här.

## Urval och prognostidpunkt

- **Matcher:** prognoser med start från och med 2027-01-02. De 227 matcherna från december är utvecklingsdata och räknas inte.
- **Prognostidpunkt:** per match används den senaste sparade prognosen vars oddshämtning skedde minst 60 minuter före starttiden i samma prognos. Den faktiska starttiden används aldrig för att välja prognos.
- **Uppskjutna matcher:** starttiden i den valda prognosen gäller. Matchen räknas om ett resultat finns inom 16 dagar.
- **Bortfall:** uppgivna matcher, walkovers och matcher utan resultat räknas inte.
- **Marknader:** bara fullständiga marknader (`lib/v2/marknadskontroll.mjs`). Pushar och void räknas inte.

## Hypoteser

**Primär:** M1C har lägre logloss än Kambi på Total Sets, över/under 2,5, i färdigspelade matcher i bäst av 3. Måttet är parad logloss med en observation per match.

**Sekundära**, korrigeras med Holm–Bonferroni:
1. M1C på Set Handicap.
2. M1A på Total Sets.
3. M1C på Set Betting.
4. Brier score för M1C på Total Sets.
5. CLV för M1C på utfall med minst 5 % värde och odds högst 3,5, mot sista oddshämtningen före start.

## Kontrollpunkter

| Kvalificerade matcher | Aktivitet |
|---:|---|
| 100 | Teknisk kontroll |
| 250 | Datakvalitet |
| 500 | Deskriptiv rapport, inga slutsatser |
| 1 000 | Första formella test, 97,5 %-intervall |
| 2 000 | Andra formella test, 97,5 %-intervall |

- **Bootstrap:** parad, 10 000 dragningar, block per kalendervecka.
- **Utfall efter 2 000 matcher:** utesluter intervallet inte noll är resultatet inkonklusivt.
- **Produktionen:** ingen automatisk produktionsändring, oavsett resultat.

## Körning

Testet läser bara produktionens sparade prognoser och oddshämtningar. Det gör inga nya Kambi-anrop.

```
rsync -a --exclude experiments --exclude pages ~/atp-odds/data/ ~/Documents/atp-odds/data/
node forskning/v3/m1c-fryst.mjs
```

- **Utdata:** `data/lab/m1c-fryst/observationer.json`. Filen fylls bara på, och redan sparade observationer skrivs aldrig över. Rapporten hamnar i `data/lab/m1c-fryst/rapport.json`.
- **Torrkörning:** `TORRKORNING=1` provkör logiken på äldre matcher i en separat mapp. Resultatet räknas aldrig in.
- **Torrkörning på december:** 215 matcher ger M1C − Kambi på Total Sets −0,0014 [−0,0079; +0,0034]. Det är utvecklingsdata och ingår inte i testet.

## Körning

- Testet körs automatiskt varje måndag efter produktionens morgonkörning, från labbkopian `~/atp-odds-lab` (launchd `se.kellner.atp-odds-m1c`).
- Installeras med `bash forskning/v3/schema/installera.sh`. Koden fryses vid installationen (commit i `~/atp-odds-lab/KOD-VERSION`).
- Produktionens data läses via symlänkar och skrivs aldrig. Resultat: `~/atp-odds-lab/data/lab/m1c-fryst/rapport.json`, logg i `m1c-logg.txt`.
- `TVINGA=1 bash ~/atp-odds-lab/m1c-vecka.sh` kör direkt.
