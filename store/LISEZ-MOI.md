# Paquets Microsoft Store (appli de bureau + convertisseur GPX)

But : installer BRIKO-RIDE ULTRA et le convertisseur sans l'avertissement SmartScreen
(« Windows a protégé votre ordinateur »). Un paquet MSIX publié sur le Store est signé par Microsoft,
gratuitement. Les installeurs .exe du site / des Releases ne changent pas et gardent l'avertissement.

## Ce que fait le workflow « Paquets Microsoft Store » (.github/workflows/store.yml)
- Ne publie rien : ni Release GitHub, ni envoi au Store. Les paquets sont dans les « artifacts » du run.
- Appli : code de `windows-app/` (branche `claude/project-thread-jm1am5` par défaut) + page de `main`,
  electron-builder cible `appx` (non signé), capacités internet + Bluetooth.
- Convertisseur : code de `convertisseur/` (branche `claude/project-thread-5nfuuz`, 1.16.0 avec verrou),
  PyInstaller puis `makeappx`. La mise à jour par GitHub (simvelo/maj.py) est coupée dans cette version :
  c'est le Store qui met à jour. Commande `convertisseur-gpx --cli` et « Ouvrir avec » pour les .gpx.
- Essai : une copie est signée avec un certificat d'essai, installée comme par le Store, puis lancée
  (appli 25 s ; convertisseur : vraie conversion du GPX de test + ouverture de la fenêtre).

## Avant le premier envoi au Store
Remplacer les valeurs d'essai de `store/identite.json` par celles de Partner Center
(Gestion du produit > Identité du produit, une fois chaque nom réservé), relancer le workflow,
puis envoyer le fichier .appx / .msix non signé dans la soumission Partner Center.

## Mises à jour
- Appli : la page du simulateur continue de se mettre à jour toute seule au démarrage (fichiers de main).
  Seul le programme Electron (rare) passe par une nouvelle soumission Store (version package.json + 1).
- Convertisseur : chaque nouvelle version = nouvelle soumission Store ; le Store l'installe chez tout le monde.
