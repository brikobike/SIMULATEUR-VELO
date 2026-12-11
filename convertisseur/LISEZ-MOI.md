# Convertisseur GPX → Simulateur vélo (Windows)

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

## Utiliser

1. Récupérez le GPX de votre sortie : sur strava.com, ouvrez l'activité → menu « … » → **Exporter le GPX**
   (ou un itinéraire → « Exporter GPX »).
2. Ouvrez le Convertisseur, **glissez le fichier GPX** dans le grand cadre (ou cliquez dessus pour le choisir).
3. Cliquez **Créer le pack**. Comptez environ 1 minute pour 20 km et 5 à 10 minutes pour 200 km
   (selon la connexion). Le pack est enregistré à côté du GPX, avec le même nom et l'extension `.simvelo`.
4. Dans le simulateur : **Charger un autre parcours** → choisissez le fichier `.simvelo`.
   Sur Android, copiez d'abord le fichier sur le téléphone (câble USB, Google Drive, e-mail…).

Le logiciel parle français, anglais, allemand, italien et espagnol (choix en haut à gauche).

## D'où viennent les données

- **En France** : IGN Géoplateforme (relief RGE ALTI, photo aérienne BD ORTHO 20 cm ramenée à 2 m,
  forêts et bâtiments BD TOPO). Licence ouverte Etalab 2.0.
- **Hors de France** : relief **Copernicus DEM** 30 m (programme européen Copernicus), photo satellite
  mondiale moins détaillée, bâtiments et forêts **OpenStreetMap** quand le service répond
  (sinon les bois sont devinés sur la photo). Le relief étranger est un peu moins précis.

Les téléchargements sont gardés en cache (`%LOCALAPPDATA%\SimulateurVelo\cache`) : refaire le même
parcours est beaucoup plus rapide. Le bouton « Vider le cache » libère la place.

## En ligne de commande (facultatif)

`ConvertisseurGPX.exe --cli parcours.gpx [sortie.simvelo]` (journal dans `%LOCALAPPDATA%\SimulateurVelo\journal.txt`).
Depuis les sources : `pip install -r requirements.txt` puis `python ConvertisseurGPX.py`.
