#!/bin/bash
# Installerar ATP-oddsmotorn i ~/atp-odds (utanför ~/Documents, som macOS spärrar för bakgrundsjobb)
# och schemalägger kor.sh kl 07.30 och 19.30 (plus varje timme, så att en misslyckad körning görs om; kor.sh avbryter
# direkt om dagens körning redan är gjord) (lätt kvällskörning, bara Kambi) via launchd, plus slutodds.mjs
# var 30:e minut (hämtar bara när en match med grönt spel börjar inom 40 minuter). Kan köras om efter kodändringar; data behålls.
set -e
export PATH="$HOME/.local/node/bin:$PATH"
SRC="$(cd "$(dirname "$0")" && pwd)"
DEST="$HOME/atp-odds"
NODE="$(command -v node)" || { echo "Node.js saknas."; exit 1; }
mkdir -p "$DEST/data" "$DEST/lib" "$DEST/dashboard"
cp "$SRC"/*.mjs "$SRC/kor.sh" "$SRC/koppla-github.sh" "$DEST/"
cp "$SRC"/lib/*.mjs "$DEST/lib/"
cp "$SRC/dashboard/mall.html" "$DEST/dashboard/"
chmod +x "$DEST/kor.sh"
# PDF-läsaren för ATP:s lottningar (dagliga resultat) kompileras med Xcode Command Line Tools
swiftc -O "$SRC/lib/pdftext.swift" -o "$DEST/pdftext" 2>/dev/null || echo "Varning: kunde inte kompilera pdftext – dagliga resultat hoppas över."
# Första installationen: ta med redan hämtad data
[ -d "$DEST/data/raw" ] || cp -R "$SRC/data/." "$DEST/data/"
PLIST="$HOME/Library/LaunchAgents/se.kellner.atp-odds.plist"
cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>se.kellner.atp-odds</string>
  <key>ProgramArguments</key><array><string>/bin/bash</string><string>$DEST/kor.sh</string></array>
  <key>WorkingDirectory</key><string>$DEST</string>
  <key>EnvironmentVariables</key><dict><key>PATH</key><string>$(dirname "$NODE"):/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <key>StartInterval</key><integer>3600</integer>
  <key>StartCalendarInterval</key><array><dict><key>Hour</key><integer>7</integer><key>Minute</key><integer>30</integer></dict><dict><key>Hour</key><integer>19</integer><key>Minute</key><integer>30</integer></dict></array>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$DEST/data/launchd.log</string>
  <key>StandardErrorPath</key><string>$DEST/data/launchd.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)" "$PLIST" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
PLIST2="$HOME/Library/LaunchAgents/se.kellner.atp-odds-slutodds.plist"
cat > "$PLIST2" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>se.kellner.atp-odds-slutodds</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$DEST/slutodds.mjs</string></array>
  <key>WorkingDirectory</key><string>$DEST</string>
  <key>StartInterval</key><integer>1800</integer>
  <key>LowPriorityIO</key><true/>
  <key>StandardOutPath</key><string>$DEST/data/launchd.log</string>
  <key>StandardErrorPath</key><string>$DEST/data/launchd.log</string>
</dict></plist>
PL
launchctl bootout "gui/$(id -u)" "$PLIST2" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST2"
echo "Installerat i $DEST. Körs 07.30 (eller vid inloggning/uppvaknande efter det) och 19.30, slutodds var 30:e minut. Dashboard: $DEST/dashboard/index.html"
