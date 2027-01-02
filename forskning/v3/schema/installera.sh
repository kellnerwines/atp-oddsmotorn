#!/bin/bash
# Installerar det frysta M1C-testet i ~/atp-odds-lab (utanför ~/Documents, så att launchd får läsa) och
# schemalägger det med launchd (se.kellner.atp-odds-m1c). Koden fryses vid installationen: den kopieras härifrån
# och ändras inte när grenen ändras. Produktionens data läses via symlänkar och skrivs aldrig.
set -e
REPO="$(cd "$(dirname "$0")/../../.." && pwd)" LAB="$HOME/atp-odds-lab" PROD="$HOME/atp-odds" ETIKETT=se.kellner.atp-odds-m1c
mkdir -p "$LAB/forskning/v3" "$LAB/data/lab"
rsync -a --delete "$REPO/lib/" "$LAB/lib/"
rsync -a --delete "$REPO/config/" "$LAB/config/"
cp "$REPO/forskning/v3/m1c-fryst.mjs" "$LAB/forskning/v3/"
cp "$REPO/forskning/v3/schema/m1c-vecka.sh" "$LAB/" && chmod +x "$LAB/m1c-vecka.sh"
for d in prediktioner odds raw ranking dagliga.json; do ln -sfn "$PROD/data/$d" "$LAB/data/$d"; done
git -C "$REPO" rev-parse HEAD > "$LAB/KOD-VERSION"
PLIST="$HOME/Library/LaunchAgents/$ETIKETT.plist"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$ETIKETT</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$LAB/m1c-vecka.sh</string></array>
  <key>StartInterval</key><integer>3600</integer>
  <key>RunAtLoad</key><true/>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$LAB/data/lab/launchd.log</string>
  <key>StandardErrorPath</key><string>$LAB/data/lab/launchd.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)/$ETIKETT" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "installerat i $LAB (kod $(cut -c1-7 "$LAB/KOD-VERSION")), schema $ETIKETT"
