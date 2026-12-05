#!/usr/bin/env bash
# Sets up the weekly Racine backup on this Mac: every Sunday at 10:00 (or at
# the next wake if the Mac was asleep), the cloud copy is saved, photos
# included, to ~/Desktop/Claude Code/racine/Backups.nosync/. The last 12
# weeks are kept. ".nosync" keeps iCloud from uploading these files.
#
# Run it yourself in Terminal — it asks for your setup code (Racine →
# Review → Settings → Cloud sync → Copy setup code) and stores it in the
# macOS Keychain, never in a file:
#   bash tools/backup/install-weekly-backup.sh
# To remove it:  bash tools/backup/install-weekly-backup.sh --uninstall
set -euo pipefail

LABEL="com.racine.weekly-backup"
SUPPORT="$HOME/Library/Application Support/Racine"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
BACKUPS="$HOME/Desktop/Claude Code/racine/Backups.nosync"
HERE="$(cd "$(dirname "$0")" && pwd)"

if [[ "${1:-}" == "--uninstall" ]]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST" "$SUPPORT/weekly-backup.mjs"
  security delete-generic-password -s racine-sync -a setup-code >/dev/null 2>&1 || true
  echo "Weekly backup removed (the backups already saved are kept in $BACKUPS)."
  exit 0
fi

NODE="$(command -v node || true)"
if [[ -z "$NODE" ]]; then
  echo "Node.js is needed (https://nodejs.org) — install it, then run this again." >&2
  exit 1
fi

# Read here rather than through `security … -w`: its own prompt silently
# keeps only the first 128 characters, and a setup code is ~400.
echo "Paste your Racine setup code (racine-sync:…), then press Enter."
echo "Nothing shows while you paste; that is normal."
IFS= read -rs CODE
echo
CODE="$(printf '%s' "$CODE" | tr -d '[:space:]')"
if ! RACINE_SETUP_CODE="$CODE" "$NODE" -e '
  const raw = process.env.RACINE_SETUP_CODE, at = raw.indexOf("racine-sync:");
  const o = JSON.parse(Buffer.from(raw.slice(at + 12), "base64").toString("utf8"));
  if (at !== 0 || !o.u || !o.k || !o.s) throw new Error();
' 2>/dev/null; then
  echo "That is not a complete Racine setup code. Copy it again (Review → Settings → Cloud sync → Copy setup code) and rerun." >&2
  exit 1
fi
# Through security's own command line (stdin), so the code never appears in
# the process list.
printf 'add-generic-password -U -s racine-sync -a setup-code -l "Racine sync setup code" -w "%s"\n' "$CODE" | security -i >/dev/null
unset CODE

mkdir -p "$SUPPORT" "$BACKUPS" "$HOME/Library/LaunchAgents"
cp "$HERE/weekly-backup.mjs" "$SUPPORT/weekly-backup.mjs"

cat > "$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>$NODE</string>
    <string>$SUPPORT/weekly-backup.mjs</string>
    <string>$BACKUPS</string>
  </array>
  <key>StartCalendarInterval</key>
  <dict><key>Weekday</key><integer>0</integer><key>Hour</key><integer>10</integer><key>Minute</key><integer>0</integer></dict>
  <key>StandardOutPath</key><string>$BACKUPS/backup.log</string>
  <key>StandardErrorPath</key><string>$BACKUPS/backup.log</string>
</dict>
</plist>
PLIST

launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"

echo "Making a first backup now to check everything works…"
echo "(If macOS asks whether \"node\" may access your Desktop folder, click Allow.)"
launchctl kickstart "gui/$(id -u)/$LABEL"
sleep 8
tail -n 1 "$BACKUPS/backup.log" 2>/dev/null || echo "No result yet — look in $BACKUPS/backup.log in a minute."
echo "Done. Next backups: every Sunday at 10:00, in $BACKUPS"
