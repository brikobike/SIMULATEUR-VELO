#!/bin/bash
# Essai réel du .dmg Mac : installation comme un utilisateur, refus sans compte, conversion signée par le serveur
# d'essai, puis ouverture de la fenêtre avec un GPX. Usage : essai.sh /chemin/Convertisseur-GPX-Mac.dmg dossier_captures
set -euo pipefail
DMG="$1"; CAP="$2"; mkdir -p "$CAP"
APP="/Applications/Convertisseur GPX.app"
xattr -w com.apple.quarantine "0083;$(printf %x "$(date +%s)");Safari;" "$DMG"    # « téléchargé d'Internet »
hdiutil attach "$DMG" -nobrowse -noverify -mountpoint /tmp/dmg
ditto "/tmp/dmg/Convertisseur GPX.app" "$APP"
hdiutil detach /tmp/dmg
spctl --assess --type execute --verbose=4 "$APP"
xcrun stapler validate "$APP"
EXE="$APP/Contents/MacOS/ConvertisseurGPX"
cd "$(dirname "$0")/.."
CFG="$HOME/Library/Application Support/SimulateurVelo"; mkdir -p "$CFG"; rm -f "$CFG/reglages.json"
python3 tests/serveur_essai.py & SRV=$!
trap 'kill $SRV 2>/dev/null || true' EXIT
# sur Mac, le serveur d'essai peut mettre plus de 30 s à écouter (recherche du nom de la machine)
for i in $(seq 60); do curl -fs -m 2 http://127.0.0.1:8799/ >/dev/null && break; sleep 2; done
curl -fsS -m 5 http://127.0.0.1:8799/ >/dev/null
export SIMVELO_SERVEUR=http://127.0.0.1:8799
W=$(mktemp -d)
if "$EXE" --cli tests/test-frontiere.gpx "$W/sans.simvelo"; then echo "conversion acceptée sans compte"; exit 1; fi
[ ! -f "$W/sans.simvelo" ] || { echo "pack créé sans compte : le verrou ne marche pas"; exit 1; }
echo '{"jeton": "essai"}' > "$CFG/reglages.json"
"$EXE" --cli tests/test-frontiere.gpx "$W/test.simvelo"
[ "$(head -c 8 "$W/test.simvelo")" = SIMVELO3 ] || { echo "pack sans licence"; exit 1; }
echo "Pack de test signé : $(stat -f %z "$W/test.simvelo") octets ($(uname -m))"
# Fenêtre, ouverte comme par l'utilisateur (Finder), avec le GPX ; le serveur d'essai n'est pas vu par « open »
rm -f "$CFG/reglages.json"
# 1re ouverture : macOS demande « téléchargée sur Internet, ouvrir ? » et attend un clic ; on la photographie
open -a "$APP" tests/test-frontiere.gpx & OUV=$!
sleep 12; screencapture -x "$CAP/premiere-ouverture-$(uname -m).png" || true
kill $OUV 2>/dev/null || true; pkill -9 -f "Contents/MacOS/ConvertisseurGPX" || true; sleep 2
xattr -dr com.apple.quarantine "$APP"      # = l'utilisateur a cliqué « Ouvrir »
killall CoreServicesUIAgent 2>/dev/null || true
open -a "$APP" tests/test-frontiere.gpx & OUV=$!
sleep 25
screencapture -x "$CAP/fenetre-$(uname -m).png" || true
if kill -0 $OUV 2>/dev/null; then echo "l'ouverture ne répond pas"; ps aux | grep -i convertisseur; cat "$CFG/journal.txt" || true; exit 1; fi
pgrep -f "Contents/MacOS/ConvertisseurGPX" >/dev/null || { echo "la fenêtre s'est fermée"; cat "$CFG/journal.txt"; exit 1; }
echo "--- journal"; cat "$CFG/journal.txt" || true
if grep -q Traceback "$CFG/journal.txt"; then exit 1; fi
pkill -f "Contents/MacOS/ConvertisseurGPX" || true
