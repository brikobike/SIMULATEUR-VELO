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
cp serveur/passenger_wsgi.py serveur/commun.py serveur/travailleur.py serveur/installer.py serveur/requirements.txt \
   serveur/comptes.py serveur/paiement.py serveur/payplug.py serveur/paypal.py serveur/courriel.py serveur/pages.py serveur/signature.py serveur/groupe.py serveur/stats.py serveur/habillage.py serveur/pays.py serveur/pays-ip.bin serveur/pays.json serveur/synchro.py serveur/courses.py serveur/raid.py serveur/rappels.py serveur/tenues.py serveur/partage.py serveur/amis.py serveur/strava.py serveur/cafe.py serveur/cafe_social.py serveur/sos.py serveur/droits.py serveur/demo.py serveur/alertes.py serveur/circuits.py "$T/simvelo/serveur/"
cp serveur/reglages-exemple.json "$T/simvelo/"
# Clé privée de signature des packs (jamais dans le dépôt public) : CLE=/chemin/cle-signature.pem sh serveur/fabriquer-zip.sh
if [ -n "$CLE" ]; then mkdir -p "$T/simvelo-serveur" && cp "$CLE" "$T/simvelo-serveur/cle-signature.pem"; fi
# Modules précompilés pour Python 3.11 / Linux (o2switch) : extraits dans simvelo/libs
W="$T/roues"
python3 -m pip download -q --only-binary :all: --python-version 3.11 --platform manylinux2014_x86_64 -d "$W" -r serveur/requirements.txt
mkdir -p "$T/simvelo/libs"
for w in "$W"/*.whl; do unzip -qo "$w" -d "$T/simvelo/libs"; done
rm -rf "$W"
rm -f simvelo-serveur.zip
(cd "$T" && zip -qr - simvelo $( [ -n "$CLE" ] && echo simvelo-serveur )) > simvelo-serveur.zip
rm -rf "$T"
echo "simvelo-serveur.zip prêt"
