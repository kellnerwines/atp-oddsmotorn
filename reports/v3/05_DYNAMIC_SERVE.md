# 05 Dynamisk servestyrka (v3)

## Metod

Servechansen i set k är p − decay·(k − c).

| Variant | c | Vad den gör |
|---|---|---|
| D1 | 0 | Sänker servechansen varje set |
| D1c | Mittensetet (1 i bäst av 3, 2 i bäst av 5) | Behåller matchens genomsnittliga servenivå och ändrar bara formen |

- **Decay:** valdes på året före, per nivå, bland −0,005, 0, 0,0025, 0,005, 0,0075, 0,01 och 0,015.
- **Förankring:** matchchansen förankras om efter att profilen lagts på.
- **Kod:** `lib/v2/fordelning.mjs` (parametern `dyn`).

D2 (separat för ATP och Challenger) ingår, eftersom parametrarna väljs per nivå. D3 (separat för bäst av 3 och 5) och D4 (beroende av antal spelade games) är inte byggda.

## Resultat (walk-forward 2022–2026, skillnad mot M0)

| Variant | Games-RPS | Bättre år | Tiebreak | Avgörande set | Setresultat |
|---|---:|---:|---:|---:|---:|
| D1 | **−0,0018 [−0,0028; −0,0009]** | 5/5 | +0,0004, sämre | −0,0000 (5/5) | −0,0001 (5/5) |
| D1c | +0,0002 [−0,0001; +0,0005] | 2/5 | +0,0001 | ±0 | ±0 |
| Historisk hastighet + D1c | −0,0008 | 5/5 | −0,0006 | | |
| T2B + D1c | −0,0013 | 5/5 | −0,0003 | | |

- **D1 väljer 0,015 i 8 av 10 val** (5 år × 2 nivåer), alltså kanten av rutnätet, och vill gå längre. D1c väljer mellan −0,005 och +0,015 utan mönster.
- **D1 ger vinst, D1c ingenting.** Vinsten i D1 kommer alltså av att servenivån sänks i senare set, inte av att formen ändras.
- **Tiebreak blir sämre med D1.** Det passar att modellen redan underskattar tiebreak i första setet (se 01).

## Slutsats

Diagnosen i 01 visar mer ensidiga avgörande set. En enkel linjär förändring av servechansen fångar det bara som en nivåsänkning. Det är troligen samma fel som i 01–03: modellens servenivå är för hög. Därför är D1 inte en självständig förbättring att behålla.

Nästa steg vore att testa D1 med större decay, och att jämföra den med en ren nivåkalibrering (C2 i 01, −0,0028). Då går det att se om förändringen under matchen tillför något utöver nivån.
