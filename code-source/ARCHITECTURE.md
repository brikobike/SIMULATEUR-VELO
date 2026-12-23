# Prototype v0 : architecture

- `route.js` : GPX -> pack de parcours (points tous les 5 m, altitude lissée 20 m, pente sur 80 m, cap). Indépendant du moteur : à porter tel quel en C# pour Unity.
- `terrain.js` : relief. Près de la route = altitude exacte de la route ; loin = relief inventé (bruit). v1 : remplacer `Terrain.sample()` par le MNT IGN (RGE ALTI) ; couleurs/arbres par OSM (landuse, natural=wood, buildings) et ortho IGN.
- `road.js` : ruban de route par tronçons de 1,5 km.
- `sim.js` : physique (P = v·(m·g·(Crr·cosθ + sinθ) + ½ρCdA·v²) + m·a·v) + sources de puissance. Interface commune : `power`, `cadence`, `setGrade(g)`, `update(dt)`. Étape 3 : `FtmsSource` (Bluetooth, Indoor Bike Data 0x2AD2 + Control Point 0x2AD9, opcode 0x11 simulation) et `AntFecSource` (clé USB ANT+, FE-C page 51 pente).
- `main.js` : scène three.js, tuiles de terrain (160 m détaillées + 800 m lointaines), caméra, tableau de bord.
- Build : `npm i && bash build.sh` -> `dist/` (index.html + app.js, s'ouvre par double-clic).

# Version 1 (décor réel)
- `tools/prep/build.py` (Python, dans le conteneur, accès data.geopf.fr) : pour le GPX donné, télécharge
  RGE ALTI (WMS-R, 10 m) + BD ORTHO sur un couloir de 1,6 km (tuiles de 1 km, grille 20 m) et une grille
  grossière 100 m (emprise + 6 km) ; végétation et bâtiments BD TOPO (WFS) ; altitude de la route par l'API
  altimétrie (RGE ALTI). Sortie : `data/terrain.bin` (gzip) + GPX ré-altitudé (-> src/defaultRoute.js).
- `build.sh` encode terrain.bin en base64 dans `dist/data.js` (fonctionne en double-clic, file://).
- `realdata.js` : décodage (DecompressionStream), échantillonnage hauteur/couleur/végétation, bâtiments par case de 160 m.
- `terrain.js` : `Terrain.sample()` utilise le relief réel, raccord à la route sur 4,5–24 m ; arbres : pin / feuillu / maquis.
- `buildings.js` : bâti (murs, étages, portes, choix du genre) à partir des emprises et hauteurs ; `batistyle.js` : aspect par région (`?bati=alsace` force un style) ; `batitex.js` : pile de textures et matériau unique (une image = un dessin par tuile) ; `batiroof.js` : toits à pans, débords, emprises en L.
- `rider.js` : cycliste + vélo détaillés, IK jambes/bras, danseuse.
- OpenStreetMap (overpass-api.de) : connexion refusée côté serveur depuis le conteneur le 2026-12-11 ; la BD TOPO couvre le besoin.

# Version 2 (rendu réaliste)
- `tools/prep/ortho.py` : BD ORTHO à 2 m/pixel en dalles WebP de 480 m sur un couloir de 420 m -> `data/ortho.bin` -> `dist/data-ortho.js`.
- `ortho.js` : décodage à la demande (createImageBitmap) et libération des dalles éloignées. Seulement pour le parcours d'origine (même repère).
- Sol : la photo est « dévoilée » (correction du voile bleuté) dans le shader ; sur les talus, pentes raides et abords de route (attribut `ow`), couleur de repli pour éviter l'étirement de la photo.
- `textures.js` : textures générées (grain du sol, normales de la mer, feuillages détourés, façades à volets, tuiles, asphalte, gravillons).
- Ciel physique (three/addons Sky) + éclairage d'ambiance PMREM ; mer réfléchissante animée ; arbres en plans croisés (alphaTest + alphaToCoverage) posés sur la surface exacte du maillage (`heightOnMesh`).
- Qualité : basse / moyenne / haute / ultra (distance, ombres 1024–4096, densité d'arbres, résolution).

# Version 3 (finitions)
- Route : tracé lissé (σ 12 m) et chaussée re-échantillonnée tous les 1,25 m par spline de Catmull-Rom (bords ronds dans les virages).
- Sol : textures de détail colorées (herbe, terre, rocher) mélangées selon la pente et la couleur de la photo ; rocher en projection latérale sur les pentes.
- `groundcover.js` : touffes d'herbe, cistes, buissons de maquis et cailloux par cases de 32 m autour du cycliste (rayon/densité selon la qualité).
- `scatterClumps` : bosquets au-delà des arbres détaillés et sur les tuiles lointaines (jusqu'à 1,2–5 km selon la qualité), masqués par shader là où les tuiles détaillées existent.

## v4 — home-trainer et cardio (src/bluetooth.js)
- FtmsSource : Web Bluetooth, service FTMS 0x1826. Lecture Indoor Bike Data 0x2AD2 (vitesse, cadence, puissance, FC selon flags). Control Point 0x2AD9 : 0x00 demande de contrôle, 0x07 start, 0x11 simulation (vent, pente en 0,01 %, Crr, Cw). Pente envoyée = pente × difficulté, bornée ±20 %, au plus 1 fois/s.
- HeartRate : service 0x180D, caractéristique 0x2A37.
- main.js : src = clavier par défaut, remplacé par le home-trainer une fois connecté ; la vitesse reste calculée par sim.js à partir de la puissance mesurée (poids lu dans #mass).
- Web Bluetooth : uniquement Chrome/Edge, page ouverte en local (zip) ; refusé dans l'iframe de l'artifact.
- Pas d'ANT+ (demanderait WebUSB + pilote WinUSB).
