# ATP-odds – källkoll (2026-12-03)

## Marknadens odds
- **Kambi (Unibet SE), fungerar.** Öppen JSON: `eu-offering-api.kambicdn.com/offering/v2018/ubse/…`.
  `kambi.mjs` sparar alla ATP- och Challenger-matcher med marknader i `data/odds/`.
  Marknader per match: matchvinnare, set 1, set 2, setresultat (2-0/2-1/0-2/1-2), antal set,
  gamehandikapp (flera linjer), sethandikapp, totalt antal games (flera linjer), games i set 1,
  games per spelare, "vinner sitt första servegame".
- **Pinnacle, blockeras** (Cloudflare 403). Kringgås inte.

## Historisk matchdata
- **ManTennisData** (github.com/msolonskyi/ManTennisData, MIT): ATP + Challenger 1999–nu, uppdaterad
  veckovis (senast 2026-11-30). Serve- och returstatistik, breakbollar, vinnare/misstag, servefart
  för ca 96 % av matcherna. Underlag via `tournaments.csv`. **Huvudkälla.**
- **Sackmann-arkivet** (github.com/Aneeshers/tennis-sackmann-archive, CC BY-NC-SA): ATP sedan 1968,
  slutar maj 2026. Sackmanns original-repo är borttaget.
- **tennis-data.co.uk** (historiska stängningsodds): sidan finns kvar men fillänkarna fungerar inte. Ej löst.

## Skript
- `node hamta-historik.mjs` – laddar ner ManTennisData till `data/raw/` (avslutade år hämtas en gång).
- `node profiler.mjs` – bygger `data/profiler.json` (per spelare: Elo totalt och per underlag, samt
  per underlag `alla/hard/inomhus/grus/gras` × `karriar/12m/viktat`: vinst, serve- och returpoäng, håll %,
  break %, ess och dubbelfel per servegame, första serve in, tiebreakvinst, andel matcher med tiebreak,
  games per match) och `data/matcher.json` (alla matcher med Elo före matchen – underlag för backtest).
  Walkovers, Laver Cup och Next Gen Finals räknas inte; uppgivna matcher räknas halvt i Elo.
- `node kambi.mjs` – sparar Kambis aktuella odds i `data/odds/`.
- `lib/namn.mjs` – kopplar Kambis spelarnamn till profilernas id.

## Modell (steg 3)
- `lib/modell.mjs` – exakt poängmodell: game → tiebreak → set → match. Ger alla Kambi-marknader ur samma
  två tal (A:s och B:s chans att vinna en poäng på egen serve). Dagsform (sd) läggs på som spridning.
- `lib/rating.mjs` – rullande serve-/returstyrka (poäng över förväntan mot motståndaren, viktat efter färskhet,
  per underlag) och Elo. Matchchans = blandning av poängmodell och Elo.
- `node backtest.mjs` (~5 min) – rullande fönster: trimmar på åtta år som slutar för ett år sedan och redovisar på
  det senaste året (orört); parametrarna som används live trimmas på de senaste åtta åren inklusive det året. Skriver
  `data/parametrar.json` och `data/backtest.json`.
- `node efterkalibrering.mjs` (måndagar efter backtest) – efterkalibrering av matchvinnaren (`lib/efter.mjs`): ålder, vila och
  uppehåll (>60/>180 d), matcher senaste 30 dagarna, hemmaplan och inbördes möten, ovanpå modellens chans (logistisk regression,
  `lib/logistisk.mjs`). Samma fönster som backtest → `data/efterkalibrering.json`. Testår dec 2025–dec 2026: logloss 0,6167 → 0,6119
  (ATP-nivå 0,6116 → 0,6036). Saknas filen används modellens chans oförändrad. Underlag: `forskning/RAPPORT.md`.
- Challenger har egen dagsformsspridning (`sdChallenger` i parametrar.json, trimmas i backtest.mjs på var fjärde komplett
  Challengermatch): med ATP-nivåns sd räknade modellen ca 0,6 games för mycket per Challengermatch.
- `node prediktera.mjs` – modellens sannolikhet och fair odds för varje utfall i senaste Kambi-hämtningen,
  marknadens sannolikhet (marginal borträknad) och förväntat värde → `data/prediktioner/latest.json`.

Backtest 2023–2026 (första, fasta versionen), ATP-nivå: logloss 0,612 (Elo ensam 0,619), träff 65,6 %. Totalt antal games
23,4 modell mot 23,5 utfall (bäst av 3). Setresultat, set 1 och gamehandikapp välkalibrerade.
Inte jämfört mot marknadens historiska odds (saknas) – det görs framåt med sparade Kambi-odds.

## Dashboard och automatik (steg 4)
- `bash install.sh` kopierar koden till `~/atp-odds` (macOS spärrar ~/Documents för bakgrundsjobb) och
  schemalägger `kor.sh` via launchd (`se.kellner.atp-odds`) kl 07.30 (missad körning görs vid
  uppvaknande/inloggning) och kl 19.30 (lätt kvällskörning: bara Kambi, prediktioner och dashboard, så att
  morgondagens matcher syns kvällen innan – Kambi lägger ut matcher ungefär ett dygn i förväg). Färska odds hämtas i webbläsaren när sidan öppnas eller med knappen "Hämta aktuella odds".
  Kör om install.sh efter kodändringar här; data i ~/atp-odds behålls.
- `kor.sh`: odds → prediktioner → uppföljning → dashboard. Första körningen per dag hämtar ny matchhistorik
  och bygger om profilerna; måndagar trimmas modellen om (backtest). Logg: `~/atp-odds/data/logg.txt`.
- `kalibrera.mjs` (före prediktera) jämför alla sparade prediktioner med resultat mot Kambi och skattar hur mycket
  modellen ska vägas mot Kambis chans (`vag` i `lib/marknad.mjs`, logit-skala) → `data/kalibrering.json`. Fast vikt
  0,5 tills 150 matcher har resultat (de första 49: Kambi logloss 0,626 mot modellens 0,650). Värdet räknas på den
  vägda chansen; `radP` är modellens egen. Spelare med 10–19 matcher med statistik flaggas som "tunt underlag".
- Varningsregel för set-testet (`testlage` i `lib/marknad.mjs`): när minst 300 set-spel från 2026-12-15 är avgjorda och
  avkastningen ligger mer än två medelfel under noll visar dashboarden en tydlig varning. Spelen visas och bokförs ändå.
- `modell-mot-kambi.mjs` (varje körning, efter uppföljningen): logloss för modellens chans, Kambis och den vägda per
  marknadsgrupp (matchvinnare, set, games) och period (före/från 15/12, då efterkalibreringen kom in), med medelfel där
  matchen är enheten. Dessutom om Kambis odds rör sig mot eller bort från modellen från första odds till start
  (data/oddshistorik). → `data/modell-mot-kambi.json`, panelen "Modell mot Kambi" på dashboarden.
- `uppfoljning.mjs` bokför gröna spel (`gront` i `lib/marknad.mjs`: ≥ 5 % värde, odds ≤ 3,5, ett per match från
  2026-12-09, inga varningar) i `data/spel.json`, följer oddset till
  matchstart (senast sedda odds) och avgör spelen när resultatet finns i ManTennisData (`lib/avgor.mjs`).
  Varje spel får `favorit` (lägst odds i sin marknad). Dashboarden delar upp träffen per tour, favorit/underdog,
  över/under games, raka set mot avgörande set, marknadstyp, modellens chans och odds – med modellens och Kambis
  väntade träff bredvid.
- `backtest-grona.mjs` (i varje körning, efter uppfoljning) spelar upp alla sparade prediktioner (`data/prediktioner/`) i
  tidsordning och bokför spel som om varje regel för gröna spel hade gällt hela tiden: regel 1 (alla ≥ 5 %), regel 2 (ett per
  match, odds ≤ 3,5) och regel 3 (som 2 men bara set handicap och antal set). Odds och vägd chans tas som de var i varje bygge,
  så ingen efterhandskunskap – men regel 3 valdes på matcherna före bytet 14/12 kväll, så bara spelen efter är ett ärligt test.
  → `data/grona-backtest.json`. Återskapar de faktiskt bokförda spelen (alla 19 med regel 2, alla med regel 3). Dashboarden visar
  en jämförelsetabell och låter uppföljningen växla mellan ny regel bakåt, gamla regeln bakåt och faktiskt bokförda.
- `slutodds.mjs` (launchd var 30:e minut, egen plist `se.kellner.atp-odds-slutodds`): ett anrop till Kambis tennislista;
  nya matcher sparas med alla marknader som öppningsodds och matcher som börjar inom 40 minuter som slutodds →
  `data/oddshistorik/<matchId>.json` (för att mäta om Kambi rör sig mot modellen från utläggning till start). Öppna
  gröna spel i samma matcher får `slutOdds`; dashboarden visar oddsrörelsen till start och en pil i värdelistan.
- `hamta-analyser.mjs` (i varje körning) söker Bing Nyheters RSS per kommande match (båda namnen, och efternamnen +
  "prediction") och sparar högst fyra rubriker med källa, datum och länk → `data/analyser.json`. Matchens egen
  förhandsanalys (t.ex. Tennis Tonic "A vs B") först. Texterna hämtas aldrig; prediktionsmarknader sorteras bort.
- `hamta-skador.mjs` (i varje körning) plockar brutna matcher och walkovers ur data vi redan har: ATP:s dagliga
  lottningar (`data/dagliga.json`, dagen efter) och veckodatan (även walkovers, daterade till turneringens start).
  Inga externa anrop. ATP/Challenger, 21 dagar → `data/skador.json`. Visas som varning i matchhuvudet och i
  sammanfattningen (hela namnet eller efternamn + initial, senaste 14 dagarna). Tennis Explorers lista, som
  användes förut, försvann i december 2026 (sajten skickar vidare till Flashscore).
- Dashboarden: "Kolla match" vid varje grönt spel gör ett anrop till Kambi från webbläsaren (matchen kvar? spelet
  öppet? odds nu mot när det blev grönt) och en länk öppnar en Google News-sökning på båda spelarna + skada/återbud
  senaste veckan. Ingen nyckel, inget sparas.
- `bygg-dashboard.mjs` → `dashboard/index.html` (fristående) och `dashboard/artefakt.html` (för Claude-artefakt).
  Mallen är `dashboard/mall.html`.
- Spelarkort (`lib/spelarkort.mjs`, räknas i prediktera.mjs): form, underlag, set och tiebreak, turneringen, facit per
  underlag och motstånd för båda spelarna. Varje andel sparas som [vunna, totalt] och visas som t.ex. 62 % (31/50);
  under 10 matcher gråas. Bara läsning – påverkar inte modellen.
  Dessutom: motståndarens ATP- och Elo-rank vid matchen (topp 5/20/50/100),
  motståndarens ålder, region för turneringens land, ut i första matchen och härledda spelartyper (servespelare,
  returspelare, nätspelare, grusspecialist, snabbt underlag, allround – egna etiketter ur statistiken).
  Fysik och schema: uppehåll före turneringen, resultat i första turneringen efter 1–3 veckor/1–3/3–6/>6 månaders
  paus, återkomster (turneringar till första KF), veckan efter SF+, föregående matchs längd och vilodagar. Datan har
  bara turneringsveckor; matchens dag tas från Kambis starttider i data/odds/ (sparade sedan 2026-12-03).
- Sidan döljer matcher som har startat eller försvunnit hos Kambi (kollar varje minut) och hämtar odds igen när
  fliken visas efter mer än 15 minuter.
- Kör en gång direkt: `TVINGA=1 bash ~/atp-odds/kor.sh`

## GitHub Pages
Sidan publiceras från ett eget publikt repo, kellnerwines/atp-oddsmotorn-sida
(https://kellnerwines.github.io/atp-oddsmotorn-sida/), så att det här kodrepot kan vara privat. Sidan har
`noindex` men är öppen för den som har länken.
`bash ~/atp-odds/koppla-github.sh git@github.com:kellnerwines/atp-oddsmotorn-sida.git` (en gång) skapar
`~/atp-odds/pages` och pushar dashboarden till grenen `gh-pages`. Sedan publicerar `kor.sh` efter varje körning.
gh-pages skrivs över (force push) så att den bara har en commit. Push sker med deploy-nyckeln
`~/.ssh/atp_odds_sida`, som bara har skrivrätt i sidrepot.

## ATP-ranking
`hamta-ranking.mjs` hämtar ATP:s officiella singelranking (PDF på protennislive.com) högst en gång i veckan och
sparar `data/ranking/ÅÅÅÅ-MM-DD.json` + `latest.json`. Spelarkortet visar aktuell ATP-rank och "mot ATP-topp X" för
matcher där listan från samma vecka finns – historiken byggs upp framåt från 2026-11-30. Elo-ranken finns kvar och
täcker hela karriären. (Sackmanns arkiv har rank vid varje match fram till maj 2026 men är CC BY-NC-SA, alltså inte
för kommersiellt bruk, och används därför inte.)

## Dagliga resultat
Lottningarna hämtas med 8 s paus (sajten svarade 429 efter tio filer med 3 s paus); kvallottningen bara de första
dagarna. Rankinghämtningen respekterar samma spärr (`vantaTill` i data/dagliga.json).
`hamta-resultat.mjs` läser ATP:s officiella lottnings-PDF:er (protennislive.com, huvudlottning och kval) för
pågående turneringar, en gång per dygn (första körningen efter kl 07) med 3 s paus mellan filerna. Svarar sajten 429 avbryts hämtningen
och nästa försök görs om sex timmar. Text och position läses med `lib/pdftext.swift` (PDFKit, kompileras av
install.sh). Resultaten (`data/dagliga.json`) flyttar Elo och avgör flaggade spel dagen efter; serve-/returstatistik
kommer med ManTennisData på söndagar, som då ersätter de dagliga matcherna. Grand Slams finns inte i PDF:erna.
Kontroll mot facit (sex Challenger-turneringar v. 48): 205 av 206 matcher med exakt rätt setsiffror.
