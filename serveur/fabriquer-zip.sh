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
rm -f simvelo-serveur.zip
(cd "$T" && zip -qr - simvelo) > simvelo-serveur.zip
rm -rf "$T"
echo "simvelo-serveur.zip prêt"
