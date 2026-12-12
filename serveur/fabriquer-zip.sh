#!/bin/sh
# Fabrique simvelo-serveur.zip à envoyer sur l'hébergement : serveur/ + convertisseur/ (code Python seulement).
# Usage : sh serveur/fabriquer-zip.sh [branche-du-convertisseur]
set -e
cd "$(dirname "$0")/.."
BR=${1:-origin/main}
T=$(mktemp -d)
mkdir -p "$T/simvelo"
git archive "$BR" convertisseur/ConvertisseurGPX.py convertisseur/simvelo | tar -x -C "$T/simvelo"
mkdir -p "$T/simvelo/serveur"
cp serveur/passenger_wsgi.py serveur/commun.py serveur/travailleur.py serveur/installer.py serveur/requirements.txt "$T/simvelo/serveur/"
# Modules précompilés pour Python 3.11 / Linux (o2switch) : extraits dans simvelo/libs
W="$T/roues"
python3 -m pip download -q --only-binary :all: --python-version 3.11 --platform manylinux2014_x86_64 -d "$W" -r serveur/requirements.txt
mkdir -p "$T/simvelo/libs"
for w in "$W"/*.whl; do unzip -qo "$w" -d "$T/simvelo/libs"; done
rm -rf "$W"
rm -f simvelo-serveur.zip
(cd "$T" && zip -qr - simvelo) > simvelo-serveur.zip
rm -rf "$T"
echo "simvelo-serveur.zip prêt"
