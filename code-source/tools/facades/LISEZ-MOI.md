# Essai « vraies façades » (2026-12-31), pas en ligne
Scripts d'essai, chemins /tmp/mour en dur. Ordre : batiments.cjs (emprises près de la route), photos.py (photos Panoramax autour),
redresse.py (façade de chaque bâtiment redressée d'après la photo 360 la mieux placée), lecture des couleurs/niveaux/enseignes à l'œil
par Claude (releve-toulon.py -> toulon-essai.json), vues.py et captures.cjs (photo réelle / avant / après, même point de vue).
Dans l'appli : src/facades.js, champ facultatif `facades` de l'en-tête du pack (window.__facades pour les essais).

## Suite du 2026-12-31
- `bas` dans un relevé : `pf` (portes-fenêtres au rez-de-chaussée), `boutique`, ou absent (fenêtres).
- Lecture automatique (à copier dans /tmp/lec sans le préfixe `auto-`) : vues_multi.py (4 photos au plus par bâtiment, redressées), couleur.py (vote entre photos, blanc réglé sur la chaussée, s'abstient en cas de doute), volets.py, auto.py -> toulon-auto.json. Sur 44 façades lues à l'œil : 31 lues, 24 de la bonne teinte (écart Lab < 12) ; 10 sur 13 dans la moitié non réglée. Volets : 15 sur 17. Niveaux : hauteur / 3,7 m avant 1950, sinon / 3,0 m ; `nombre_d_etages` de l'IGN n'est pas fiable. Rez-de-chaussée et enseignes : pas lus.
- monde.py : photos Panoramax dans 20 lieux du monde.
- Pas de prise de vue par l'utilisateur : la méthode doit s'appuyer sur des photos et données existantes.

## Version automatique (convertisseur 1.20.0)
Les vraies façades photographiées sont faites par `convertisseur/simvelo/facades.py`, sans intervention, et rangées dans la section
`facades` du pack (lue par `src/facadesphoto.js`, essai `?nofacades` pour comparer). Photos Panoramax 360 en licence ouverte Etalab seulement.
Essais : `convertisseur/tests/essai_facades.py`, `tests/regression/facades-photo.mjs`. Les scripts de ce dossier restent des outils d'étude.
