# 04 Hållna servegames mot förväntat (v3)

**Slutsats: förkastas.** Spridningen mellan spelarna är nästan helt slump och mätmetodens egen effekt. Den lilla verkliga effekt som finns är för svag för att förbättra prognoserna.

## Metod

- **Per match:** faktiskt hållna servegames jämförs med antal servegames × hall(matchens egen andel vunna servepoäng). Hållna games räknas fram ur breakbollar mot.
- **Datakontroll:** bara matcher där hållna games, breaks och tiebreaks går ihop med setsiffrorna används, ungefär 99 %.
- **Kod:** `lib/v2/klutch.mjs`, kontrollerna i `forskning/v2/hall-kontroll.mjs`.

## Syntetiskt nolltest

Varje verklig match 2019–2026 (92 726 matcher) spelades om i simulering. Poängen var oberoende, och servechansen var matchens egen poängandel. Simuleringen innehåller ingen clutch-effekt och inget momentum, och varje spelare har lika många matcher som i verkligheten.

| | Verklig data | Simulerad data (ingen spelareffekt) |
|---|---:|---:|
| Tourens medel, procentenheter i hållchans | +0,42 | +0,67 |
| Spridning, sd för spelar-år med ≥ 300 servegames | 0,88 | 0,82 |
| 5:e–95:e percentil | −1,41 … +1,50 | −1,28 … +1,41 |
| Korrelation mellan år (2 703 par) | 0,109 | 0,039 |
| Lutning mellan år | 0,107 | 0,037 |

- **Metodens egen effekt:** även utan spelareffekter ger metoden +0,67 procentenheter i snitt. Det beror på ickelinjäriteten i hall() och på att samma poäng används till båda sidor av jämförelsen.
- **Verkligt håll är lägre:** verkliga spelare håller ungefär 0,25 procentenheter mer sällan än simuleringen med samma poängandelar.
- **Nästan all spridning är brus:** simuleringen ger 0,82 av de 0,88 som syns i verkligheten.

## Stabilitet mellan år

Hållöverskott nästa år, i procentenheter, för spelare med minst 150 servegames båda åren:

| Överskott i år | Spelar-år | Överskott i år (snitt) | Nästa år, verklig | Nästa år, simulerad |
|---|---:|---:|---:|---:|
| under −1,0 | 358 | −1,57 | −0,03 | −0,05 |
| −1,0 till −0,5 | 411 | −0,73 | −0,02 | +0,04 |
| −0,5 till 0 | 559 | −0,25 | 0,00 | +0,06 |
| 0 till +0,5 | 576 | +0,24 | +0,03 | +0,06 |
| +0,5 till +1,0 | 406 | +0,72 | +0,15 | +0,06 |
| över +1,0 | 393 | +1,52 | +0,24 | +0,11 |

- **Lite kvarstår:** överskottet återkommer till ungefär 10 % året efter. Utan mätbiasen, som syns i simuleringen, är det runt 7 %.
- **Storlek:** för de mest extrema spelarna blir det ungefär 0,1–0,2 procentenheter i hållchans. Det är för lite för att synas i prognoserna.

## Walk-forward 2022–2026 (M7)

- **Parameterval:** valideringen valde nästan alltid svagast möjliga justering: K = 1 500 servegames och faktor 0,25.
- **Resultat:** ingen förbättring på något mått.
  - Games-RPS: +0,0000 [−0,0003; +0,0003], bättre 3 av 5 år.
  - Tiebreak: +0,0000.
  - Över 22,5 games: −0,0000.
- **Kombinerat med turneringshastighet (M8):** resultatet är samma som enbart hastighet.

Effekten ska inte användas i andra experiment.
