#!/bin/bash
# Essai réel de l'appli Mac : refus sans compte, puis conversion signée par le serveur d'essai, puis fenêtre.
# Usage : essai.sh "/chemin/Convertisseur GPX.app" dossier_des_captures
set -euo pipefail
APP="$1"; CAP="$2"; mkdir -p "$CAP"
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
open -a "$APP" tests/test-frontiere.gpx
sleep 25
pgrep -f "Contents/MacOS/ConvertisseurGPX" >/dev/null || { echo "la fenêtre s'est fermée"; cat "$CFG/journal.txt"; exit 1; }
screencapture -x "$CAP/fenetre-$(uname -m).png" || true
echo "--- journal"; cat "$CFG/journal.txt" || true
if grep -q Traceback "$CFG/journal.txt"; then exit 1; fi
pkill -f "Contents/MacOS/ConvertisseurGPX" || true
