#!/bin/bash
# Fryst M1C-test (docs/TESTPROTOKOLL_M1C_2027.md), en gång varje måndag. Körs från labbkopian ~/atp-odds-lab
# av launchd varje timme; gör något först på måndagen när produktionens morgonkörning är klar.
# Läser produktionens data via symlänkar och skriver bara till ~/atp-odds-lab/data/lab/. TVINGA=1 kör oavsett dag.
cd "$(dirname "$0")" || exit 1
export PATH="$HOME/.local/node/bin:$PATH"
IDAG=$(date +%F)
if [ "${TVINGA:-0}" != 1 ]; then
  [ "$(date +%u)" = 1 ] || exit 0
  [ "$(cat data/lab/.m1c 2>/dev/null)" = "$IDAG" ] && exit 0
  [ "$(cat "$HOME/atp-odds/data/.korning" 2>/dev/null)" = "$IDAG" ] || exit 0
fi
{
  echo "== $(date '+%F %T')"
  nice node forskning/v3/m1c-fryst.mjs | grep -E '"(nyaObservationer|observationer|kvalificeradeMatcherPrimar|nastaKontrollpunkt|diff)"' && echo "$IDAG" > data/lab/.m1c
} >> data/lab/m1c-logg.txt 2>&1
