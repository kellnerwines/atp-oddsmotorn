#!/bin/bash
# Körs av launchd en gång per dygn (kl 07.30, eller när datorn vaknar/loggas in efter det). Hämtar dagens
# matcher och odds från Kambi, nya resultat och matchhistorik, räknar om modellen och publicerar dashboarden.
# Färska odds hämtas därefter bara i webbläsaren, när någon öppnar sidan eller trycker på knappen.
# På måndagar trimmas modellen också om (ca 5 min). TVINGA=1 kör oavsett tid och om dagens körning redan är gjord.
cd "$(dirname "$0")" || exit 1
LOGG=data/logg.txt
TIMME=$(date +%H)
IDAG=$(date +%F)
[ "${TVINGA:-0}" = 1 ] || { [ "$TIMME" -ge 7 ] && [ "$(cat data/.korning 2>/dev/null)" != "$IDAG" ] || exit 0; }
mkdir data/.las 2>/dev/null || { [ -n "$(find data/.las -mmin +60 2>/dev/null)" ] && rmdir data/.las && mkdir data/.las; } || exit 0
trap 'rmdir data/.las' EXIT
{
  echo "== $(date '+%F %T')"
  if [ "$(cat data/.historik 2>/dev/null)" != "$IDAG" ]; then
    node hamta-historik.mjs >/dev/null && node profiler.mjs && echo "$IDAG" > data/.historik
  fi
  if [ "$(date +%u)" = 1 ] && [ "$(cat data/.backtest 2>/dev/null)" != "$IDAG" ]; then
    nice node backtest.mjs > data/backtest-logg.txt 2>&1 && echo "$IDAG" > data/.backtest && echo "modellen omtrimmad: $(cat data/parametrar.json | tr -d '\n ')"
  fi
  node hamta-resultat.mjs
  node hamta-ranking.mjs
  node kambi.mjs && node prediktera.mjs | head -1 && node uppfoljning.mjs && node bygg-dashboard.mjs || exit 1
  echo "$IDAG" > data/.korning
  # Publicera till GitHub Pages om koppla-github.sh har körts (en enda commit som skrivs över)
  if [ -d pages/.git ]; then
    cp dashboard/index.html pages/index.html
    git -C pages add -A && git -C pages commit -q --amend -m "Dashboard $(date '+%F %H:%M')" \
      && git -C pages push -q -f origin gh-pages && echo "publicerad på GitHub Pages"
  fi
} >> "$LOGG" 2>&1
