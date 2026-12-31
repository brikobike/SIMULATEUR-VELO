# Essai « vraies façades » (2026-12-31), pas en ligne
Scripts d'essai, chemins /tmp/mour en dur. Ordre : batiments.cjs (emprises près de la route), photos.py (photos Panoramax autour),
redresse.py (façade de chaque bâtiment redressée d'après la photo 360 la mieux placée), lecture des couleurs/niveaux/enseignes à l'œil
par Claude (releve-toulon.py -> toulon-essai.json), vues.py et captures.cjs (photo réelle / avant / après, même point de vue).
Dans l'appli : src/facades.js, champ facultatif `facades` de l'en-tête du pack (window.__facades pour les essais).

## Suite du 2026-12-31
- `bas` dans un relevé : `pf` (portes-fenêtres au rez-de-chaussée), `boutique`, ou absent (fenêtres).
- `couleur-auto.py` : premier essai de lecture automatique de la couleur du mur, comparé à la lecture à l'œil. Teinte proche sur 7 façades sur 14 : soleil, ombre et véhicules faussent encore le reste. Pas utilisable tel quel. Lit les fichiers de travail de `redresse.py` dans /tmp.
- Pas de prise de vue par l'utilisateur : la méthode doit s'appuyer sur des photos et données existantes.
