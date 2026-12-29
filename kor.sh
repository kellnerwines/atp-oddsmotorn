#!/bin/bash
# Körs av launchd kl 07.30 (eller när datorn vaknar/loggas in efter det), och varje timme så att en körning som
# misslyckats (t.ex. Kambi nere) görs om – avbryts direkt om dagens körning redan är gjord. Hämtar dagens matcher och odds från
# Kambi, nya resultat och matchhistorik, räknar om modellen och publicerar dashboarden.
# Kl 19.30 en lätt kvällskörning: bara Kambi, prediktioner och dashboard, så att morgondagens matcher (som Kambi
# lägger ut ungefär ett dygn i förväg) syns redan kvällen innan. Inga anrop till ATP:s sajt då.
# Varje körning hämtar också rubriker på förhandsanalyser/nyheter per match (hamta-analyser.mjs, Bing Nyheter).
# Färska odds hämtas i övrigt bara i webbläsaren, när någon öppnar sidan eller trycker på knappen.
# På måndagar trimmas modellen också om (ca 7 min), följt av efterkalibreringen av matchvinnaren. TVINGA=1 kör oavsett tid och om dagens körning redan är gjord.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/node/bin:$PATH" # så att skriptet även går att köra från en vanlig terminal
LOGG=data/logg.txt
TIMME=$(date +%H)
IDAG=$(date +%F)
KVALL=0
if [ "${TVINGA:-0}" != 1 ]; then
  [ "$TIMME" -ge 7 ] || exit 0
  if [ "$(cat data/.korning 2>/dev/null)" = "$IDAG" ]; then
    [ "$TIMME" -ge 19 ] && [ "$(cat data/.kvall 2>/dev/null)" != "$IDAG" ] && KVALL=1 || exit 0
  fi
fi
mkdir data/.las 2>/dev/null || { [ -n "$(find data/.las -mmin +60 2>/dev/null)" ] && rmdir data/.las && mkdir data/.las; } || exit 0
trap 'rmdir data/.las' EXIT
{
  echo "== $(date '+%F %T')$([ $KVALL = 1 ] && echo ' (kväll)')"
  if [ $KVALL = 1 ]; then
    node kambi.mjs && node kalibrera.mjs && node prediktera.mjs | head -1 && node uppfoljning.mjs && { node backtest-grona.mjs >/dev/null || true; } && { node modell-mot-kambi.mjs || true; } && { node hamta-analyser.mjs || true; } && { node hamta-skador.mjs || true; } && node bygg-dashboard.mjs || exit 1
  else
  if [ "$(cat data/.historik 2>/dev/null)" != "$IDAG" ]; then
    node hamta-historik.mjs >/dev/null && node profiler.mjs && echo "$IDAG" > data/.historik
  fi
  if [ "$(date +%u)" = 1 ] && [ "$(cat data/.backtest 2>/dev/null)" != "$IDAG" ]; then
    nice node backtest.mjs > data/backtest-logg.txt 2>&1 && echo "$IDAG" > data/.backtest && echo "modellen omtrimmad: $(cat data/parametrar.json | tr -d '\n ')"
    nice node efterkalibrering.mjs | head -1
  fi
  node hamta-resultat.mjs
  node hamta-ranking.mjs
  node kambi.mjs && node kalibrera.mjs && node prediktera.mjs | head -1 && node uppfoljning.mjs && { node backtest-grona.mjs >/dev/null || true; } && { node modell-mot-kambi.mjs || true; } && { node hamta-analyser.mjs || true; } && { node hamta-skador.mjs || true; } && node bygg-dashboard.mjs || exit 1
  echo "$IDAG" > data/.korning
  fi
  [ "$TIMME" -ge 19 ] && echo "$IDAG" > data/.kvall
  # Publicera till GitHub Pages om koppla-github.sh har körts (en enda commit som skrivs över)
  if [ -d pages/.git ]; then
    cp dashboard/index.html pages/index.html
    git -C pages add -A && git -C pages commit -q --amend -m "Dashboard $(date '+%F %H:%M')"
    # Tre försök med en minuts paus (pushen 14/12 kväll föll på "Connection reset by peer")
    OK=0
    # Tidsgränser på ssh: pushen 15/12 kväll hängde i 16 timmar på en död anslutning, och då startar launchd inga nya körningar
    SSHCMD="$(git -C pages config core.sshCommand || echo ssh) -o ConnectTimeout=20 -o ServerAliveInterval=15 -o ServerAliveCountMax=4"
    for F in 1 2 3; do git -C pages -c core.sshCommand="$SSHCMD" push -q -f origin gh-pages && { OK=1; break; }; [ $F -lt 3 ] && sleep 60; done
    [ $OK = 1 ] && echo "publicerad på GitHub Pages" || echo "publicering misslyckades"
  fi
} >> "$LOGG" 2>&1
