# Essai décor Google Photorealistic 3D Tiles

Page de test séparée de l'appli (aucun lien avec index.html / app.js).

- Construction : `npm i 3d-tiles-renderer@0.5.5 three@0.170.0 esbuild@0.24.0`, copier `../../code-source/src/defaultRoute.js` à côté de `essai.js`, puis
  `npx esbuild essai.js --bundle --minify --format=iife --outfile=../essai.js`.
- `draco/` = décodeur Draco de three.js (les tuiles Google sont compressées en Draco).
- La clé API n'est JAMAIS dans le dépôt : l'utilisateur la colle dans la page, elle reste dans son navigateur (localStorage).
- Règles Google : logo/attributions affichés, pas de cache ni de stockage des tuiles, pas d'extraction du relief
  (le lancer de rayon sert seulement à poser la caméra au sol, rien n'est mesuré ni gardé).
