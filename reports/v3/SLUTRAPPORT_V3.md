# Slutrapport ATP-oddsmotorn v3.0 (2027-01-01)

- **Grenen:** allt forskningsarbete ligger på grenen `experiment-v3`.
- **Produktionen:** produktionsmodellen, reglerna för gröna spel, oddsinsamlingen och den publicerade sidan är oförändrade. Det är kontrollerat mot `main` (e8bdb3b).
- **Delrapporter:** `reports/v3/00`–`08`.

## Det viktigaste

1. **Games-felet beror på servenivån, inte på matematiken.** När servenivån tas från Kambis matchvinnare och total games hamnar modellen i nivå med Kambi på de andra game-marknaderna:
   - games i första set −0,0018
   - game handicap −0,0003
   - spelarens games +0,0019
   
   Med egen servenivå är de +0,001 till +0,007. Den egna servenivån var 0,6 procentenheter för låg i december-matcherna, medan Kambis implicita nivå saknade bias.
2. **Historiskt gör modellen för långa senare set.** Tresetare blir +0,35 games för långa och avgörande set +0,21, med för många tiebreak och för få 6–0, 6–1 och 6–2. Första setet är nästan rätt.
3. **Turneringshastighet ur setresultat (T2B) fungerar.** Games-RPS −0,0016 mot M0, bättre alla fem år. Det är ungefär 60 % av vinsten med hypotetisk poängstatistik.
4. **Setfördelen för M1 överlever inte korrigering för multipla jämförelser.** Bäst är M1B med max-T p 0,095. M1C är förregistrerad för ett fryst test på nya matcher.
5. **Håll/break är brus.** Det förkastas.

## Svar på de 25 frågorna

### Gamesmodellen

1. **Varför förlorar vi mot Kambi på games?** För att den egna servenivån före matchen är sämre än Kambis. Med Kambis servenivå försvinner nästan hela förlusten (03). Historiskt gör modellen också senare set för långa (01).
2. **Hur mycket beror på antal set?** Ungefär en tredjedel av överskattningen på +0,21 games. Modellen ger 36,9 % tresetare mot verkliga 35,8 %. Kalibrering av antal set ger −0,0021 i RPS.
3. **Hur mycket beror på längden inom seten?** Resten. Tresetare blir +0,35 games för långa, raka set −0,06. Kalibrering av längden ger −0,0028, och båda tillsammans −0,0038.
4. **Är första setet bättre än senare set?** Ja. Set 1 −0,07, set 2 +0,09, set 3 +0,21 games. I bäst av 5 växer felet till +0,39 i set 5.
5. **Vilka setresultat är fel?** I avgörande set förekommer 6–1 2,3 och 6–2 1,6 procentenheter oftare än modellen säger, medan 6–4 och 7–6 förekommer 1,9 procentenheter mer sällan. I första setet har 7–6 +0,8 och 6–2 −1,0.
6. **Är tiebreak rätt modellerat?** Nej. I första setet ger modellen för få (16,4 % mot 17,2 %), i senare set för många (18,0 % mot 16,0 % i set 3, 22,3 % mot 16,9 % i set 5). Avgörande tiebreak till 10 i Grand Slam saknas i modellen, men det påverkar inte antalet games.

### Turneringshastighet

7. **Kan aktuell hastighet skattas ur enbart setresultat?** Ja. T2B ger −0,0016 mot M0 och −0,0007 mot det historiska indexet.
8. **Hur stor del av den hypotetiska poängvinsten når vi?** Ungefär 60 % mot M0, eller 40 % av det som poängstatistiken tillför utöver historiken.
9. **Hur snabbt blir indexet användbart?** Från den första tidigare matchen. Störst effekt i första omgången efter kvalet och i finaler.
10. **Är förbättringen stabil?** Den är bättre än M0 alla fem år och bättre än M2 4 av 5 år. Den är störst i bäst av 5 (−0,0136), på ATP och inomhus.
   - **Reservation:** γ korrelerar inte starkare med den faktiska servestatistiken än det historiska indexet (0,160 mot 0,162). En del av vinsten kan vara allmän nivåkorrigering.

### Omvänd marknadsmodell

11. **Hur väl kan servechanserna rekonstrueras?** Exakt i syntetiska tester: 10 000 av 10 000, fel 0,0004 med avrundade odds. På Kambi-data är lösningen entydig med total games eller games i första set som ankare. Total sets identifierar inte servenivån.
12. **Hur mycket skiljer de sig från våra?** Kambis nivå ligger i snitt +0,007 över den egna, med en genomsnittlig absolut skillnad på 0,020.
13. **Vilken förutsäger faktisk serve bäst?** Kambis implicita nivå har ingen bias (+0,0001), den egna −0,0062. Medelabsolutfelet är ungefär lika (0,042 mot 0,041), eftersom en enskild match är brusig.
14. **Blir setprognoserna bättre?** Nej, inte jämfört med M1A. Set beror framför allt på matchchansen.
15. **Kvarstår games-felet med andra ankare?** Nästan inte. Med total games, games i första set eller game handicap som ankare ligger de andra game-marknaderna inom ±0,002 från Kambi.

### Övriga experiment

16. **Är hållöverskottet en verklig spelareffekt?** Nästan inte. Korrelationen mellan år är 0,11, mot 0,04 i simulering utan effekt. Walk-forward ger ±0.
17. **Hur mycket uppstår i syntetiska matcher?** Spridningen 0,82 av verklighetens 0,88. Metoden ger också själv +0,67 procentenheter i snitt.
18. **Förbättrar dynamisk serve modellen?** D1 ger −0,0018, men bara som nivåsänkning. Den centrerade varianten ger ±0.
19. **Överlever M1A och M1C korrigeringen?** Nej. Holm p 0,40 och 0,31, max-T p 0,19 och 0,14. Veckobootstrap har bara 3 block och används inte.
20. **Bästa kombination för ATP respektive Challenger?**
   - ATP: T2B (−0,0031) eller historisk hastighet + D1c (−0,0027).
   - Challenger: D1 (−0,0017) eller T2B (−0,0009).
   - Alla skillnader är under 0,1 % relativt.

### Rekommendation

21. **Behåll för vidare test:**
    - T2B, turneringshastighet ur setresultat.
    - Kalibrering av setlängd givet antal set (C2/C3).
    - Den omvända marknadsmodellen som diagnos, och som kandidat för game-marknader när Kambis total games finns.
22. **Förkasta:**
    - Håll/break (M7).
    - Centrerad dynamisk serve (D1c).
    - R3 (total sets som ankare).
    - Regulariserad invertering.
    - V1 och V2 från v2.0.
23. **Behöver mer data:**
    - M1C på set, i det frysta testet.
    - Marginaljusteringsmetod (additiv och potens gav −0,003 till −0,005 på set handicap).
    - Fördelen på Set Betting, som kan bero på marginalen.
24. **Största osäkerheter:**
    - Bara 227 Kambi-matcher, mest Challenger i december.
    - Kambi-data för bara 3 veckor.
    - Historiska set- och game-odds saknas helt.
    - T2B:s vinst kan delvis vara nivåkorrigering.
25. **Kandidat till nästa oberoende testperiod:**
    - **Set:** M1C, fryst (`08_M1C_TESTPROTOKOLL.md`).
    - **Games:** R1 (Kambis matchvinnare + total games) mot Kambis game handicap och games i första set, på nya matcher.
    - **Den egna modellen:** M0 + T2B + kalibrering av setlängd, som en gemensam kandidat för nästa walk-forward.

## Inte gjort ur briefen

- **Separat installation:** ingen separat `~/tennis-modell-lab`. Labbet är utvecklingskopian `~/Documents/atp-odds` på egen gren med egen datakopia. Produktionen körs från `~/atp-odds` och berörs inte.
- **Skript och analyssida:** inga npm-skript (repot har ingen `package.json`) och ingen lokal analyssida med diagram och filter. Kommandona står i varje skripts huvud.
- **Ej byggda varianter:** T2A, T2C, D3 och D4. Publiceringsfördröjning är testad endast som "tidigare omgång".
- **Historisk M1:** inte gjord. De lokala tennis-data-filerna finns inte kvar, och sajten spärrar AI-botar.
- **E1–E4 med marknadsankare historiskt:** kräver historiska odds. På Kambi-data testades M1C + servenivå via R-modellerna i stället.
