# Modell v2 – revision och backtest (2027-01-01)

Forskning enligt ChatGPT-briefen "ATP-oddsmotorn v2.0".

- **Produktionsmodellen och reglerna för gröna spel är oförändrade.** Enda undantaget är buggrättelsen i avsnitt 1. Fryst referens: `config/m0-baseline-v1.json`.
- **Jämförelsesida:** https://kellnerwines.github.io/atp-oddsmotorn-sida/backtest-v2.html

## Köra

```
node forskning/v2/underlag.mjs                 # tidsriktig genomgång → data/experiments/v2-underlag.json (~10 s)
FORD=0 node forskning/v2/underlag.mjs          # samma utan fördröjd statistik (jämförelse)
AR=2026 node forskning/v2/utvardera.mjs        # ett testår (~20 min); LIMIT=500 för ett snabbt urval
node forskning/v2/rapport.mjs                  # bootstrap och sammanställning → v2-rapport.json
node forskning/v2/kambi-v2.mjs                 # marknadsförankring på sparade Kambi-prognoser
node forskning/v2/hastighet-rapport.mjs        # turneringsindex: stabilitet, topplistor, kvadraturkontroll
node forskning/v2/sida.mjs                     # dashboard/backtest-v2.html
node --test tests/                             # enhetstester
```

Koden finns i `lib/v2/`:
- `fordelning.mjs`: matchfördelning med tiebreak, dagsformsvarianterna V0–V2 och marknadsförankring.
- `varianter.mjs`: turneringshastighet, spelarspecifik varians och hur varianterna sätts ihop.
- `matt.mjs`: RPS, logloss och parad bootstrap.

## Upplägg

- **Walk-forward:** testår 2022–2026. Parametrarna för hastighet och dagsform väljs på året före, på 1 500 matcher per nivå (ATP respektive Challenger).
- **Efterkalibreringen** skattas om vid varje årsskifte på de åtta åren före.
- **Tidsriktig statistik:** resultat finns direkt, men serve- och returstatistik räknas som tillgänglig först 7 dagar efter turneringens start, ungefär som ManTennisData.
- **Urval:** bara färdigspelade matcher i standardformat, och båda spelarna ska ha minst 10 matcher med statistik. Det ger 56 162 matcher i bäst av 3 och 2 359 i bäst av 5. 2 783 brutna matcher och 199 matcher med avvikande format är borträknade.
- **Osäkerhet:** 95 %-intervall från parad bootstrap med 10 000 dragningar, där hela kalenderveckor samplas som block.
- **Avvikelser från briefen:**
  - Ratingparametrarna H, k, m och w är dagens live-parametrar, trimmade på 2018–2026. De är gemensamma för alla varianter, så jämförelsen mellan varianterna påverkas inte, men M0:s nivå kan vara något för optimistisk.
  - Marknadsförankringen testas bara på de 227 sparade Kambi-matcherna. tennis-data.co.uk spärrar numera AI-botar i robots.txt, inklusive `Anthropic-AI`, så de historiska Pinnacle- och Bet365-oddsen hämtades inte igen.
  - Inga npm-skript, eftersom repot inte har någon `package.json`. Kommandona står ovan.
  - Shadow mode är inte byggt.

## 1. Fanns det fel i utvärderingen?

**Ja, ett.** När Kambi hade stängt ena sidan av en marknad fanns bara ett öppet utfall kvar. Efter att marginalen räknats bort fick det utfallet Kambi-chansen 100 %.

- **Följd för utvärderingen:** nio sådana utfall gav Kambi en logloss på 13,8 per utfall. Kambi såg därför ut att ligga på 0,6315, när det rätta värdet är 0,6180.
- **Följd för spelvärdet:** samma utfall fick modellens ovägda chans, och därmed falskt värde. Två spel bokfördes så, båda före 9 december och under regel 1.
- **Rättelse:** `jamfor` hoppar nu över marknader med färre än två öppna utfall, och kalibreringen, panelen och backtestet av gröna spel räknar inte in dem (commit fcd8620).

**Siffrorna i modellbeskrivningen till ChatGPT var fel:**
- 79 539 matcher gäller parametersökningen på trimperioden (8 år), inte teståret. Teståret hade 13 612 matcher.
- 82 467 matcher gäller skattningen av efterkalibreringen.

**Framtida statistik läckte in i det gamla backtestet.** Med statistiken direkt tillgänglig, som förut, blev logloss för matchvinnare 0,6226. Med 7 dagars fördröjning, som live, blir den 0,6241. Det historiska backtestet var alltså ungefär 0,0015 för optimistiskt.

## 2. Hur bra är dagens modell efter rättelsen?

På 227 Kambi-matcher, 8 747 utfall:

| | Logloss |
|---|---|
| Råa modellen | 0,6287 |
| Kambi | 0,6180 |
| Vägd 20/80 | 0,6175 |

- **Modellen slår inte Kambi,** varken totalt eller i perioden efter 15 december (0,6198 mot 0,6189).
- **Per marknad:** på set är modellen och Kambi ungefär lika (0,553 mot 0,552). På games är modellen klart sämre (0,682 mot 0,666).

## 3–4. Blir games och set bättre när marknaden bestämmer matchvinnaren? (M1, 227 Kambi-matcher)

Skillnad mot Kambi på Kambis egna sidomarknader (logloss, minus = modellen bättre):

| | Set-marknader | Games |
|---|---|---|
| M0 | −0,0010 [−0,017; +0,014] | +0,0105 [−0,006; +0,029] |
| M1A (100 % Kambi) | −0,0023 [−0,0045; −0,0002] | +0,0051 [−0,002; +0,012] |
| M1C (80 % Kambi) | −0,0041 [−0,0078; −0,0006] | +0,0061 [−0,002; +0,014] |

- **Mot utfallen** gav förankringen bättre RPS för games (3,160 mot 3,178) och bättre logloss för tiebreak (0,617 mot 0,626).
- **Set blir bättre.** M1 ligger svagt men signifikant före Kambi på set-marknaderna, med intervallet precis under noll. Det bygger på bara 227 matcher och flera jämförelser.
- **Games förblir sämre än Kambi.**

## 5. Har turneringshastigheten stabilt prediktivt värde?

**Ja, men effekten är liten.**

- **Indexet håller från år till år:** korrelationen mot nästa upplaga är 0,55, med lutning 0,95, på 1 440 par. Högst index har banor på hög höjd: Ambato, Madrid, Kigali och Gstaad.
- **M2 mot M0 på teståren:**

  | | Games-RPS | Tiebreak-logloss |
  |---|---|---|
  | Alla | −0,0009 (bättre alla 5 år; intervallet når precis noll) | −0,0006, signifikant |
  | ATP | −0,0026 | – |
  | Bäst av 5 | −0,0096, signifikant | −0,0029, signifikant |

- **Matchvinnare och avgörande set påverkas inte.**
- **Med statistik från pågående turnering** blir vinsten tre gånger så stor (RPS −0,0027). Det är hypotetiskt, eftersom statistiken inte finns live under turneringen.

## 6. Är individuell dagsform bättre än dagens gemensamma?

**Nej.**

- **V1 och V2 gör games sämre:** RPS +0,0019, signifikant, och sämre i 4 av 5 år. Även tiebreak blir sämre.
- **Den gemensamma termen** valdes till 0–0,005, alltså nästan ingenting.

## 7. Tillför spelarspecifik spridning (V3) något?

**Bara på ATP.**

| V3 mot M0, ATP | Skillnad | Bättre år |
|---|---|---|
| Avgörande set | −0,0009 | 4/5 |
| Över 22,5 | −0,0008 | 5/5 |
| Setresultat | −0,0008 | 4/5 |

- Alla tre skillnaderna är signifikanta.
- **På Challenger** blir V3 något sämre.
- **De valda parametrarna hoppar mellan åren.** Resultatet är alltså inte robust.

## 8. Bäst per marknadsfamilj

- **Games:** M2, turneringshastighet. På ATP ger M6 (hastighet plus bästa dagsform) bäst över 22,5: −0,0011, 5/5 år.
- **Set:** mot Kambi är marknadsförankringen (M1) bäst. Historiskt på ATP är V3 bäst.
- **Matchvinnare:** Kambi.

## 9–10. Hur stor är förbättringen, och spelar den någon roll?

- **Absolut:** 0,0005–0,003 i RPS och logloss, det vill säga 0,03–0,3 %.
- **Jämförelse:** ChatGPT:s ribba för ett "intressant" resultat var 0,005–0,010 i logloss för games. Inget här når dit.
- **Signifikans:** en del skillnader är statistiskt säkra, men de är för små för att ta igen Kambis marginal på 5–8 %.

## 11. Körtid

| | Tid per match |
|---|---|
| M0 och M2 | ca 0,5 ms |
| V1–V3 (5×5-kvadratur) | ca 5–8 ms |

- Ett helt testår med alla varianter och parametersökningen tog ungefär 20 minuter på en kärna.
- 3×3-kvadratur är för grov: avvikelsen mot 7×7 är 0,006. 5×5 räcker: 0,0004.

## 12. Behålla, förkasta, testa vidare

- **Behåll:** buggrättelsen och den fördröjda statistiken i framtida backtester.
- **Testa vidare:**
  - Turneringshastigheten. Den är billig och stabil, men den lilla vinsten ligger mest på ATP och bäst av 5.
  - Marknadsförankringen för set-marknaderna, följd i shadow mode under 2027.
  - V3 enbart för ATP.
- **Förkasta:** V1 och V2, alltså oberoende och gemensam dagsform.
- **Ändra inte produktionen än.** Inget här motiverar nya regler för gröna spel.
