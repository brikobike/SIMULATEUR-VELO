#!/bin/bash
# Contrôle anti-régression AVANT CHAQUE PUBLICATION (règle de Patrick, 2026-12-19 : des bugs corrigés revenaient).
# 1) partir de main à jour : git fetch origin main && git merge origin/main ; 2) bash build.sh ; 3) bash tests/regression/lancer.sh
set -u
cd "$(dirname "$0")/../.."
D=$(mktemp -d); (cd .. && tar cf - --exclude=.git --exclude=code-source --exclude=android-app --exclude=serveur .) | (cd "$D" && tar xf -)
cp dist/index.html dist/app.js dist/cafe.js dist/cafe.html dist/piste.html dist/piste.js dist/calanques.bin "$D"/
python3 -m http.server 8765 --directory "$D" >/tmp/regr-http.log 2>&1 & SRV=$!; sleep 2
ok=0
echo "== épingles / demi-tours"; node tests/regression/epingles.mjs || ok=1
echo "== Ventoux"; node tests/regression/ventoux.cjs || ok=1
echo "== Ventoux, trace de Patrick"; node tests/regression/ventoux-patrick.cjs || ok=1
echo "== pas de message au passage des lieux connus"; node tests/regression/annonces-lieux.cjs || ok=1
echo "== photos aériennes bloquées"; node tests/regression/photos-bloquees.cjs || ok=1
echo "== épingle du sommet"; node tests/regression/epingle-sommet.cjs || ok=1
echo "== épingles arrondies, cycliste à l'image, églises hors de la chaussée"; P=(); for l in epingles corse pierre; do LOT=$l node tests/regression/epingles-eglises.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== même route parcourue plusieurs fois : une seule chaussée"; node tests/regression/passages.mjs || ok=1
echo "== routes saines sur des parcours entiers et variés"; P=(); for l in corse,siblas alpe,alpeAR ventoux,ventouxGPS,patrick; do LOT=$l node tests/regression/routes-fiables.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== routes transversales"; node tests/regression/routes-transversales.cjs || ok=1
echo "== vrais carrefours (angles, STOP, priorité)"; node tests/regression/carrefours.cjs || ok=1
echo "== rien de planté sur une chaussée ni dans un mur (panneaux, bornes, balises, lampadaires, mobilier)"; P=(); for l in corse alpe,siblas,hilo,calanques camargue1,ventoux; do LOT=$l node tests/regression/panneaux.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== routes voisines arrondies"; node tests/regression/routes-arrondies.cjs || ok=1
echo "== fausses bosses du relief et bord de route"; node tests/regression/bord-route.cjs || ok=1
echo "== route jamais noyée en bord de mer (Hilo)"; node tests/regression/route-noyee.cjs || ok=1
echo "== balises blanches seulement sur les routes nationales"; node tests/regression/nationales.cjs || ok=1
echo "== petites routes de montagne, neige sur les bords, plus de bande marron"; node tests/regression/montagne.cjs || ok=1
echo "== pistes, talus et régions sèches"; node tests/regression/pistes.cjs || ok=1
echo "== cours d'eau et ponts"; P=(); for l in corse alpe; do LOT=$l node tests/regression/rivieres-ponts.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== heure et météo du lieu du parcours"; node tests/regression/heure-lieu.cjs || ok=1
echo "== cours d'eau et ponts hors de France"; node tests/regression/rivieres-osm.mjs || ok=1
echo "== mini-carte (écran à densité non entière)"; PACK=non node tests/regression/mini-carte.cjs || ok=1
echo "== grande carte pendant la sortie"; P=(); for l in tel pc troncons; do LOT=$l node tests/regression/grande-carte.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== Mes parcours sur toutes les tailles d'écran"; P=(); for l in pc grand tel; do LOT=$l node tests/regression/liste-parcours.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== choisir le tronçon à rouler"; node tests/regression/choix-troncon.cjs || ok=1
echo "== départ au tronçon 2 : seuls les km roulés comptent"; P=(); for l in depart milieu reprise suite; do LOT=$l node tests/regression/km-roules.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== graphique du bas : D+ cumulé d'un tronçon à l'autre"; node tests/regression/dplus-troncons.cjs || ok=1
echo "== reprise après un changement de tronçon (sortie entière gardée)"; P=(); for v in "" 1; do VIEUX=$v node tests/regression/reprise-troncon.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== arrivée au sommet : demi-tour et descente"; node tests/regression/redescente.mjs || ok=1; P=(); for l in pc tel; do ECRAN=$l node tests/regression/redescente.cjs & P+=($!); done; node tests/regression/redescente-copains.cjs & P+=($!); node tests/regression/redescente-troncons.cjs & P+=($!); for q in "${P[@]}"; do wait $q || ok=1; done
echo "== visite sans appareil : rien enregistré, deux sorties du même compte"; node tests/regression/visite.cjs || ok=1
echo "== copains visibles au café et alerte de départ"; node tests/regression/cafe-copains.cjs || ok=1
echo "== circuits Premium : page de Patrick, photos, droits d'accès, rouler un circuit"; node tests/regression/circuits.cjs || ok=1
echo "== circuits Premium : fichiers déposés dans l'appli"; node tests/regression/depot-circuits.cjs || ok=1
echo "== annonce de course sur Rouler"; node tests/regression/bandeau-course.cjs || ok=1
echo "== course longue distance : serveur, puis inscription, reprise au même endroit, trace totale, carte des balises"; python3 tests/regression/raid-serveur.py || ok=1; node tests/regression/raid.cjs || ok=1
echo "== prévenir les inscrits avant une course : e-mails et notifications"; python3 tests/regression/rappels-serveur.py || ok=1; node tests/regression/rappels.cjs || ok=1
echo "== drapeaux à côté des noms"; P=(); for l in route menu cafe; do LOT=$l node tests/regression/drapeaux.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== liste des participants à droite, W/kg de chacun"; P=(); for l in pc telephone paysage; do LOT=$l node tests/regression/liste-participants.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== carte noire (mémoire graphique reprise) et sorties précédentes"; node tests/regression/carte-noire.cjs || ok=1
echo "== bouton Strava dans la barre du bas"; P=(); for l in pc tel paysage; do ECRAN=$l node tests/regression/bouton-strava.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== éléments de la page"; node tests/regression/ids-page.mjs || ok=1
echo "== menu à 5 pages"; node tests/regression/menu.cjs || ok=1
echo "== onglet Entraînement"; node tests/regression/entrainement.cjs || ok=1
echo "== mode ERG affiché pendant une séance"; node tests/regression/mode-erg.cjs || ok=1
echo "== reprise PC → téléphone"; node tests/regression/x-device.cjs || ok=1
echo "== parcours renommés (deux appareils)"; node tests/regression/renommer.cjs || ok=1
echo "== corbeille des parcours supprimés"; node tests/regression/corbeille.cjs || ok=1
echo "== bas de l'écran (graphique et boutons)"; node tests/regression/bas-ecran.cjs || ok=1
echo "== étiquette du graphique (position visible)"; node tests/regression/bulle-profil.cjs || ok=1
echo "== curseur du graphique (glisser, pause)"; node tests/regression/curseur-profil.cjs || ok=1
echo "== GPX de plus de 5 Mo (conversion en ligne)"; node tests/regression/gpx-lourd.cjs || ok=1
echo "== fichiers des compteurs (.fit, .tcx, .zip)"; node tests/regression/compteurs.cjs || ok=1
echo "== calanques de Piana"; node tests/regression/calanques.cjs || ok=1
echo "== commerces, terrasses, cimetières, points d'eau"; node tests/regression/rue-donnees.mjs || ok=1; node tests/regression/rue.cjs || ok=1
echo "== bulle à l'approche d'un point d'eau"; node tests/regression/bulle-eau.cjs || ok=1
echo "== passants, trottoirs et mobilier"; P=(); for l in pc tel; do LOT=$l node tests/regression/passants.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== lieux connus de la région"; node tests/regression/region.mjs || ok=1
echo "== forts militaires"; node tests/regression/forts.mjs || ok=1; node tests/regression/forts.cjs || ok=1
echo "== lampadaires seulement en agglomération"; node tests/regression/lampadaires.cjs || ok=1
echo "== fumée des cheminées en hiver"; node tests/regression/fumee.cjs || ok=1
echo "== églises (portes, vitraux, croix)"; node tests/regression/eglises.cjs || ok=1
echo "== sons de jour et de nuit (oiseaux, grillons)"; node tests/regression/sons-nuit.cjs || ok=1
echo "== volumes route et nature séparés"; node tests/regression/volumes-son.cjs || ok=1
echo "== barre des zones de puissance"; node tests/regression/barre-zones.cjs || ok=1
echo "== coach (conseils d'effort)"; node tests/regression/coach-effort.mjs || ok=1; node tests/regression/coach.cjs || ok=1
echo "== vitesse moyenne"; node tests/regression/vitesse-moyenne.cjs || ok=1
echo "== fantôme du meilleur chrono"; node tests/regression/fantome.mjs || ok=1; node tests/regression/fantome.cjs || ok=1
echo "== cycliste repère à W/kg constants"; node tests/regression/repere.mjs || ok=1; node tests/regression/repere.cjs || ok=1; node tests/regression/repere-troncon.cjs || ok=1
echo "== bandeau de données au choix"; P=(); for l in pc telephone paysage patrick; do LOT=$l node tests/regression/bandeau.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== vitesses du Zwift Ride sous le bandeau"; node tests/regression/bandeau-vitesses.cjs || ok=1
echo "== vraies vitesses ou virtuelles, choisies toutes seules"; node tests/regression/vitesses-auto.cjs || ok=1
echo "== texte agrandi et téléphones étroits"; node tests/regression/texte-agrandi.cjs || ok=1
echo "== encouragements sur les banderoles"; node tests/regression/banderoles.cjs || ok=1
echo "== message peint sur la route"; P=(); for l in route bilan gravier; do LOT=$l node tests/regression/peinture.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done; P=(); for l in ordinateur telephone cafe; do LOT=$l node tests/regression/peinture.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done; P=(); for k in 3,30,120 170,178,60 172,90; do LOT=decouvre KM=$k node tests/regression/peinture.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== boutons photo et vidéo masquables"; node tests/regression/boutons-photo.cjs || ok=1
echo "== photos et vidéos enregistrées automatiquement"; node tests/regression/captures-auto.cjs || ok=1
echo "== conseils de santé (avant de rouler, bulles)"; node tests/regression/conseils.cjs || ok=1
echo "== bouton SOS masquable"; node tests/regression/bouton-sos.cjs || ok=1
echo "== lampe frontale et feu avant (feux automatiques)"; node tests/regression/feux.cjs || ok=1
echo "== Sacoches, TV, Votre sortie (Fermer toujours visible)"; node tests/regression/sacoches.cjs || ok=1
echo "== bâtiments (fenêtres, angles, toits)"; node tests/regression/batiments.cjs || ok=1
echo "== maisons et mosquées du Maroc"; node tests/regression/maroc.cjs || ok=1
echo "== passage en vue cycliste (gel)"; node tests/regression/vue-cycliste.cjs || ok=1
echo "== tourner la tête (vue cycliste)"; node tests/regression/regard.cjs || ok=1
echo "== vue hélicoptère"; node tests/regression/helico.cjs || ok=1
echo "== cycliste penché dans les virages"; node tests/regression/penche.cjs || ok=1
echo "== envois au serveur (protection de l'hébergeur)"; node tests/regression/envoi-serveur.cjs || ok=1
echo "== statistiques, pays et codes testeurs (serveur)"; python3 -B tests/regression/stats-serveur.py || ok=1
echo "== drapeau d'après le pays de connexion (serveur)"; python3 -B tests/regression/drapeaux-serveur.py || ok=1
echo "== appareils qui ouvrent l'appli"; node tests/regression/ouverture.cjs || ok=1
echo "== démarrage en une seule fois (PC, web)"; for G in "compte appli" "lent version" "tardive plein direct"; do P=(); for l in $G; do LOT=$l node tests/regression/demarrage.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done; done
echo "== première connexion guidée"; node tests/regression/bienvenue.cjs || ok=1
echo "== café puis retour au menu (Bluetooth gardé)"; P=(); for l in pc tel autres; do LOT=$l node tests/regression/cafe-retour.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== café et grande carte : vrai fond hors de France"; node tests/regression/cafe-carte.cjs || ok=1
echo "== café : bouton SOS déplaçable, titre entier"; node tests/regression/cafe-sos.cjs || ok=1
echo "== fausses pointes de cadence (Strava)"; node tests/regression/cadence.mjs || ok=1
echo "== pédales à capteur de puissance"; node tests/regression/pedales.cjs || ok=1
echo "== boutons des manettes Zwift Ride au choix"; P=(); for l in telephone paysage petit pc sortie; do LOT=$l node tests/regression/manettes.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== simulateurs de pente (Wahoo CLIMB, Tacx Alpine)"; node tests/regression/simulateur-pente.cjs || ok=1
echo "== NOZA S sur iPhone (coupures, mémoire)"; node tests/regression/noza-iphone.cjs || ok=1
echo "== cycliste femme"; node tests/regression/cycliste-femme.cjs || ok=1
echo "== danseuse : les jambes ne traversent jamais le tube horizontal"; P=(); for s in m f; do SEXE=$s node tests/regression/danseuse.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== texte du dos en tenue personnalisée"; node tests/regression/texte-dos.cjs || ok=1
echo "== feuillage des arbres en hiver"; node tests/regression/hiver-feuillage.mjs || ok=1
echo "== neige qui tombe en montagne, jamais au bord de mer"; node tests/regression/neige.cjs || ok=1
echo "== feuillage face au soleil"; node tests/regression/contre-jour.cjs || ok=1
echo "== palmiers en bord de mer"; node tests/regression/palmiers.cjs || ok=1
echo "== arbres en volume, épicéas en montagne, troncs dans la pente"; node tests/regression/arbres-volume.cjs || ok=1
echo "== arbres dans les maisons"; node tests/regression/arbres-maisons.cjs || ok=1
echo "== parcours du Nouvel An (feu d'artifice)"; node tests/regression/nouvel-an.cjs || ok=1
echo "== images du cycliste effacées par l'appareil (iPad)"; node tests/regression/images-perdues.cjs || ok=1
echo "== rejoindre un copain à sa position"; node tests/regression/rejoindre.cjs || ok=1
echo "== villages du Maroc : ni trottoirs ni mobilier, passants en vêtements locaux"; node tests/regression/maroc-villages.cjs || ok=1
echo "== nomades et dromadaires du Maroc, jamais sur la chaussée"; node tests/regression/maroc-nomades.cjs || ok=1
echo "== animaux (en campagne, jamais en ville)"; node tests/regression/animaux.cjs || ok=1
echo "== pas de vaches dans la neige (renards, écureuils, belettes)"; node tests/regression/animaux-neige.cjs || ok=1
echo "== animaux dans la pente (jamais à travers la colline)"; P=(); for l in corse ventoux; do LOT=$l node tests/regression/animaux-pente.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== animaux jamais sur la chaussée"; P=(); for l in corse ventoux; do LOT=$l node tests/regression/animaux-chaussee.cjs & P+=($!); done; for q in "${P[@]}"; do wait $q || ok=1; done
echo "== bateaux (jamais sur la terre)"; node tests/regression/bateaux.cjs || ok=1
echo "== rectangle noir (qualité Cinéma)"; node tests/regression/panneau-noir.cjs || ok=1
echo "== pas de saccade en descente"; node tests/regression/fluidite-descente.cjs || ok=1
echo "== vélodrome"; node tests/piste/physique.mjs || ok=1; node tests/piste/keirin.mjs || ok=1; PORT=8765 node tests/piste/page.cjs || ok=1; PORT=8765 node tests/piste/voix.cjs || ok=1
kill $SRV; rm -rf "$D"
[ $ok = 0 ] && echo "TOUT EST BON" || echo "AU MOINS UN ÉCHEC : ne pas publier"
exit $ok
