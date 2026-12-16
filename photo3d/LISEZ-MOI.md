# BRIKO Photo 3D

Logiciel Windows : une photo -> un objet 3D (.glb) léger, prêt pour BRIKO-RIDE ULTRA.

- IA : TRELLIS.2 (Microsoft, licence MIT) exécutée chez Runware, payée à l'objet (≈ 0,02 à 0,08 $), sans abonnement.
  Clé API Runware collée dans Réglages, gardée chiffrée sur le PC (Windows DPAPI via safeStorage).
- Compression sur le PC (pas besoin de carte graphique) : faces (meshoptimizer, sans traverser les coutures de texture),
  textures WebP redimensionnées, géométrie compressée EXT_meshopt_compression (three.js : GLTFLoader.setMeshoptDecoder).
- Export : objet posé au sol (y = 0), centré, à l'échelle réelle (mètres). Infos pour l'appli dans
  `scenes[0].extras.briko` : { v, nom, categorie, hauteur, largeur, profondeur, faces }.
- Dossiers : Documents\BRIKO-RIDE\Objets 3D (exports) et ...\originaux (GLB payés, tels que reçus de l'IA).

Développement : `npm ci && node build.mjs && npx electron .` — construction Windows : `.github/workflows/photo3d.yml`.
