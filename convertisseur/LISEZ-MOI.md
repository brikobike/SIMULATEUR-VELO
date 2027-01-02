# Convertisseur GPX → BRIKO-RIDE ULTRA (Windows et Mac)

Ce petit logiciel transforme un tracé **GPX** (ou TCX) en **pack de parcours** `.simvelo` :
le tracé + le vrai décor autour (relief, photo aérienne, forêts, bâtiments). Le simulateur
(https://brikobike.github.io/SIMULATEUR-VELO/) charge ensuite ce pack par le menu
« Charger un autre parcours ».

## Installer (une seule fois)

1. Téléchargez **Installer-ConvertisseurGPX.exe** :
   https://github.com/brikobike/SIMULATEUR-VELO/releases/latest/download/Installer-ConvertisseurGPX.exe
2. Double-cliquez dessus. Windows peut afficher « Windows a protégé votre ordinateur » (le logiciel
   n'est pas signé par un éditeur payant) : cliquez **Informations complémentaires**, puis **Exécuter quand même**.
3. Suivez l'installation (pas besoin d'être administrateur). Une icône « Convertisseur GPX » est créée.

Sans installation : `ConvertisseurGPX-portable.zip` (à décompresser, puis lancer `ConvertisseurGPX.exe`).

### Sur Mac (Intel et Apple Silicon, macOS 11 ou plus récent)

1. Téléchargez **Convertisseur-GPX-Mac.dmg** :
   https://github.com/brikobike/SIMULATEUR-VELO/releases/download/convertisseur-mac/Convertisseur-GPX-Mac.dmg
2. Ouvrez-le et glissez « Convertisseur GPX » dans **Applications**. L'appli est signée et validée par Apple.

Tout le reste est identique à Windows. Mise à jour : le bouton ouvre le téléchargement, puis on remplace l'appli dans
Applications. Réglages, cache et journal : `~/Library/Application Support/SimulateurVelo`.

## Nouveautés de la 1.21.0

- **Pentes justes de l'autre côté de la frontière.** Jusqu'à une trentaine de kilomètres en Espagne, en Italie, en Suisse, en Allemagne ou en
  Belgique, le relief de l'IGN donne une altitude grossière : un col à 7 % passait de 20 % à 0 %, puis à 20 %. Il n'est plus utilisé qu'en France.
- **À l'étranger, la pente suit le GPX** quand le fichier a sa propre altitude et qu'elle est crédible, plus régulière que le relief
  mondial (30 m). Le terrain autour suit la route. En France, rien ne change : altitude relevée de la route (BD TOPO).
- Il faut reconvertir les parcours concernés. Relancer le même GPX refait les tronçons faux, sans nouvel import.

## Nouveautés de la 1.20.0 (2 janvier 2027)

- Conversion bien plus rapide en France : un tronçon de 50 km du Cap Corse passe de 12 min 52 s à 1 min 46 s (mesuré le
  2 janvier 2027 ; la durée dépend toujours des serveurs et de la connexion).
- Les photos et le relief de l'IGN sont lus en carreaux déjà préparés (WMTS) au lieu d'images calculées à la demande (WMS).
  Mêmes photos, même définition ; le relief est un peu plus fidèle. Si les carreaux sont en panne, l'ancienne voie reprend.
- Tout se télécharge en même temps (relief, photos, bâtiments, paysage lointain), au lieu d'une étape après l'autre.
- Une courte panne d'un serveur est retentée au bout de 5 s, puis 10 s, 20 s… au lieu de 2 minutes.
- Tracé, altitudes, D+, routes, bâtiments et format du fichier inchangés : pas besoin de reconvertir les anciens parcours.

## Nouveautés de la 1.19.0 (30 décembre 2026)

- **États-Unis bien plus rapides** : photos et relief de l'USGS sont lus déjà découpés, au lieu du service qui les calcule à la demande
  (5 à 30 s par morceau, souvent en panne). L'ancien service ne sert plus que de secours.
- **Longs parcours sans surveillance** : si un serveur ou Internet tombe, le tronçon est retenté tout seul toutes les 10 minutes,
  et un serveur revenu après une longue panne est de nouveau utilisé.
- Un tronçon où il manque des photos, du relief ou la carte est refait à la fin. Relancer le même GPX refait aussi ceux d'avant.

## Nouveautés de la 1.18.0

- **Plusieurs parcours à la suite** : glissez autant de fichiers GPX que vous voulez, ou un dossier entier. Ils sont convertis
  l'un après l'autre ; un fichier en échec n'arrête pas les suivants et il est retenté à la fin.
- **Altitude réelle de la route en France** : elle est lue sur la route elle-même (BD TOPO de l'IGN), et non plus sur le terrain
  autour. Fini les fausses bosses dans les cols. Pour en profiter sur un parcours déjà converti, il faut le reconvertir.
- États-Unis : relief et photo remis à leur place (ils étaient étirés du nord au sud). Un parcours déjà converti est à reconvertir.

## Nouveautés de la 1.17.0

- L'ordinateur ne se met plus en veille tout seul pendant une conversion (laissez-le branché, capot ouvert).
- Une demande restée bloquée est abandonnée après 5 minutes puis réessayée ; « Annuler » agit tout de suite.
- Lecture des fichiers .fit des compteurs (Garmin, Wahoo, COROS, Hammerhead).

## Qui peut convertir ?

La conversion demande un **compte BRIKO-RIDE** et un **code testeur** (ou des imports) :
cliquez **Se connecter…**, entrez votre e-mail puis le code à 6 chiffres reçu, et cliquez **Code testeur…** pour saisir
le code donné par BRIKO-RIDE. Le nombre d'imports restants s'affiche sous votre adresse. Un import = 50 km de parcours.
Relancer la conversion d'un même GPX ne décompte rien de plus.

## Utiliser

1. Récupérez le GPX de votre sortie : sur strava.com, ouvrez l'activité → menu « … » → **Exporter le GPX**
   (ou un itinéraire → « Exporter GPX »).
2. Ouvrez le Convertisseur, **glissez le fichier GPX** dans le grand cadre (ou cliquez dessus pour le choisir).
3. Cliquez **Créer le pack**. Comptez environ 1 minute pour 20 km et 5 à 10 minutes pour 200 km
   (selon la connexion). Le pack est enregistré à côté du GPX, avec le même nom et l'extension `.simvelo`.
4. Dans le simulateur : **Charger un autre parcours** → choisissez le fichier `.simvelo`.
   Sur Android, copiez d'abord le fichier sur le téléphone (câble USB, Google Drive, e-mail…).

**Plusieurs parcours** : glissez plusieurs fichiers ou un dossier (ou choisissez-en plusieurs avec Ctrl). Une liste montre
l'état de chacun ; vous pouvez en ajouter pendant la conversion, ou en retirer (touche Suppr). « Changer… » range tous les
packs dans un même dossier. « Annuler » arrête la liste, « Créer » la reprend où elle en était, même après un redémarrage du
PC. Si Internet est coupé, le convertisseur attend et réessaie chaque minute, pendant un quart d'heure.

**Longs parcours** : au-delà de 60 km, le convertisseur découpe tout seul le tracé en tronçons
d'environ 50 km (« … - troncon 01 sur 20.simvelo », etc.). Chargez le premier : le simulateur
(version 10.21 ou plus) prépare le suivant pendant que vous roulez et enchaîne sans arrêter le chrono.
Gardez tous les fichiers d'un même parcours ensemble.
Chaque tronçon est utilisable dès qu'il est terminé : vous pouvez commencer à rouler pendant que la suite se convertit.
Si la conversion s'arrête (serveur IGN en panne, PC éteint…), relancez-la sur le même fichier : les tronçons déjà
faits sont gardés et elle reprend au suivant. Quand un serveur ne répond plus, le convertisseur le réessaie après
quelques secondes, puis de plus en plus rarement, et s'arrête avec un message clair au bout d'une heure, au lieu d'attendre indéfiniment.
Pendant une conversion, l'ordinateur ne se met plus en veille tout seul (l'écran peut s'éteindre) : laissez-le branché, capot ouvert.

**Envoi direct dans l'appli** : cliquez **Se connecter…** et entrez l'adresse e-mail de votre compte
BRIKO-RIDE (la même que dans l'appli), puis le code reçu par e-mail. Avec la case « Envoyer les parcours dans
l'appli » cochée, chaque pack (ou chaque tronçon de 50 km dès qu'il est fini) part dans « Mes parcours » de votre
compte : il apparaît sur le téléphone et sur le web à la synchronisation suivante, sans copier de fichier.
Le fichier reste aussi sur le PC.

**Une partie seulement du GPX** : remplissez « du km … au km … » (par exemple 22 et 85) pour ne convertir que
cette portion ; laissez vide pour tout le parcours. Le fichier porte la partie dans son nom (« … (km 22-85).simvelo »).

**Mises à jour** : à l'ouverture, le convertisseur (version 1.13 ou plus) regarde s'il existe une version plus récente.
Si c'est le cas, un bouton **Mettre à jour** apparaît en haut à droite : un clic télécharge et installe la nouvelle
version, puis le convertisseur se rouvre tout seul.

Le logiciel parle français, anglais, allemand, italien et espagnol (choix en haut à gauche).

## D'où viennent les données

Le convertisseur choisit tout seul, endroit par endroit, la meilleure source gratuite :

| Où | Relief | Photo aérienne |
|---|---|---|
| France (métropole, DOM) | IGN RGE ALTI (1 m), route : altitude de la BD TOPO | IGN BD ORTHO (20 cm) |
| Suisse | swisstopo swissALTI3D (ramené à 4 m) | swisstopo SWISSIMAGE (10 cm) |
| Espagne | Copernicus 30 m | IGN España PNOA (25 cm) |
| Pays-Bas | Copernicus 30 m | PDOK (8 cm) |
| Belgique | Copernicus 30 m | Flandre (Digitaal Vlaanderen), Wallonie (SPW) |
| Allemagne : Bavière, Rhénanie-du-Nord-Westphalie | Copernicus 30 m | DOP des Länder (10 à 40 cm) |
| Autriche | Copernicus 30 m | basemap.at (30 cm) |
| États-Unis | USGS 3DEP (10 m) | USGS The National Map (2 m), secours NAIP |
| Reste du monde (Italie comprise) | Copernicus 30 m | Sentinel-2 cloudless 2024 (10 m), ou votre clé MapTiler/Mapbox |

- Gravel et VTT : le type de chemin est noté le long du tracé (asphalte, gravier, chemin de terre, sentier,
  pavés) d'après la BD TOPO en France et OpenStreetMap ailleurs ; le simulateur s'en sert pour dessiner
  la piste et faire vibrer le home-trainer.
- Tours (génoises, de défense) et phares : repérés pour être dessinés avec leur vrai modèle
  (BD TOPO en France, OpenStreetMap ailleurs).
- Noms des villages, hameaux, cols et caps traversés (affichés sur le profil et en « Prochain lieu ») :
  BD TOPO en France, OpenStreetMap ailleurs.
- Lacs et retenues à moins de 4 km (le simulateur y fait naviguer des bateaux) : BD TOPO en France,
  OpenStreetMap ailleurs.
- Routes et chemins voisins (croisements, ronds-points, annonces de direction) : BD TOPO en France,
  OpenStreetMap ailleurs.
- Bâtiments et forêts : IGN BD TOPO en France, OpenStreetMap ailleurs (si le service répond ; sinon
  les bois sont devinés sur la photo).
- La « photo aérienne détaillée » (sol près de la route) n'existe que là où la photo est plus fine que 2,5 m :
  partout sauf « reste du monde » sans clé.
- **Clé MapTiler ou Mapbox (facultatif)** : pour une photo détaillée hors des pays ci-dessus, créez un compte
  gratuit sur maptiler.com (ou mapbox.com), copiez la clé (Mapbox : jeton qui commence par `pk.`) et collez-la
  dans le champ prévu. Usage personnel uniquement, dans la limite de leur offre gratuite ; leurs conditions
  limitent le stockage des images, à vous de vérifier qu'elles conviennent.

Licences : Etalab 2.0 (IGN), données ouvertes swisstopo, CC BY 4.0 (IGN España, PDOK, Bavière, basemap.at),
licence ouverte flamande, SPW, dl-de/zero (NRW), domaine public (USGS), licence Copernicus (relief),
CC BY-NC-SA 4.0 pour Sentinel-2 cloudless (EOX, usage non commercial), ODbL (OpenStreetMap).
Les crédits des sources utilisées sont enregistrés dans chaque pack.

Les téléchargements sont gardés en cache (`%LOCALAPPDATA%\SimulateurVelo\cache`) : refaire le même
parcours est beaucoup plus rapide. Le bouton « Vider le cache » libère la place.

## Licence des parcours (version 1.16)

Le serveur signe l'empreinte de chaque parcours (format « SIMVELO3 » : licence + pack « SIMVELO2 »). Le simulateur (11.51 ou plus)
refuse les parcours sans licence fabriqués après l'allumage du verrou. Le fichier lui-même n'est pas envoyé pour être signé.

## Packs chiffrés

Depuis la version 1.6, les packs sont chiffrés (format « SIMVELO2 ») : seul le simulateur sait les ouvrir,
et un pack modifié est refusé. L'ancien format lisible (`--format 1`) n'est plus accepté par
l'appli depuis la version 10.52 : il ne sert plus qu'aux essais.

## En ligne de commande (facultatif)

`ConvertisseurGPX.exe --cli parcours.gpx [sortie.simvelo]` (journal dans `%LOCALAPPDATA%\SimulateurVelo\journal.txt`).
Plusieurs parcours : `--cli --lot dossier_ou_fichiers… [--vers dossier]`.
Depuis les sources : `pip install -r requirements.txt` puis `python ConvertisseurGPX.py`.
