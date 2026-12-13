# Format « pack de parcours » (.simvelo), version 1

Un pack = **un seul fichier** `NomDuParcours.simvelo` qui contient le parcours et son décor réel.
Le simulateur (à partir de la version 8) le charge par le menu « Charger un autre parcours » et le
mémorise (IndexedDB) pour la prochaine ouverture. Lecteur de référence : `outils-pack/pack.js`.
Écrivain de référence : `outils-pack/make_pack.py`.

## Conteneur

| Position | Taille | Contenu |
|---|---|---|
| 0 | 8 | ASCII `SIMVELO1` |
| 8 | 4 | uint32 little-endian : longueur L de l'en-tête JSON |
| 12 | L | en-tête JSON, UTF-8 |
| … | … | sections binaires aux positions indiquées dans l'en-tête (alignées sur 4 octets, bourrage `\0`) |

En-tête JSON :

```json
{
  "version": 1,
  "name": "Nom affiché",
  "route": { "name": "…", "pts": [[lat, lon, alt_m], …] },
  "sections": {
    "terrain": { "offset": 1234, "length": 9000000 },
    "ortho":   { "offset": 9001236, "length": 14000000 }
  },
  "source": "IGN Géoplateforme : …"
}
```

- `offset` est compté depuis le **début du fichier**.
- `route.pts` : le tracé GPX, altitudes **ré-écrites avec le MNT** (build.py le fait : `terrain.bin.route.json`).
  Le repère local du décor est centré sur le **premier point** du tracé (lat0/lon0) : le tracé du pack et
  `lat0/lon0` des en-têtes terrain/ortho doivent concorder.
- `ortho` est facultatif (pas de photo aérienne fine → le sol utilise les couleurs du terrain).
- Champs en plus dans l'en-tête (km, dplus, created, sources…) : autorisés, ignorés par le simulateur.

## Section `terrain` (obligatoire)

Exactement le fichier `terrain.bin` produit par `build.py` (**compressé gzip**). Après décompression :
uint32 LE longueur de l'en-tête JSON, en-tête JSON (complété d'espaces à un multiple de 4), puis
sections alignées sur 4 octets :

En-tête : `{lat0, lon0, FT, FS, FN, ntiles, coarse: {x0, z0, nx, nz, step}, nb, source}`
(FT = taille tuile fine en m = 1000, FS = pas fin = 20 m, FN = FT/FS+1 = 51, coarse.step = 100 m).

| Section | Type | Nombre |
|---|---|---|
| index des tuiles fines (i, j) | int16 | ntiles × 2 |
| hauteurs fines | uint16 (dm + 20 m : h = v/10 − 20) | ntiles × FN × FN |
| couleurs fines (photo, sRGB) | uint8 RGB | ntiles × FN × FN × 3 |
| végétation fine (classe) | uint8 | ntiles × FN × FN |
| hauteurs grossières | uint16 (même codage) | nx × nz |
| couleurs grossières | uint8 RGB | nx × nz × 3 |
| bâtiments : nb de sommets | uint16 | nb |
| bâtiments : hauteur ×4 (m) | uint8 | nb |
| bâtiments : usage (0-6) | uint8 | nb |
| bâtiments : sommets x, z (m, repère local) | float32 | 2 × somme(nb sommets) |

Repère local : `x = (lon − lon0)·cos(lat0)·111320`, `z = −(lat − lat0)·110540` (mètres ; z vers le sud).
Tuile fine (i, j) : x ∈ [i·FT, (i+1)·FT], z ∈ [j·FT, (j+1)·FT].

## Section `ortho` (facultative)

Exactement le fichier `ortho.bin` produit par `ortho.py` (non compressé) :
uint32 LE L, en-tête JSON `{lat0, lon0, OT: 480, PX, n}` (complété à 4), puis
index int16 (i, j) × n, longueurs uint32 × n, puis les n images **WebP** concaténées
(tuile carrée de OT mètres, PX pixels, nord en haut, x vers l'est).

## Fabriquer un pack (chaîne actuelle, Python)

```
python3 build.py parcours.json terrain.bin         # parcours.json = {"name","pts":[[lat,lon,alt],...]} (pas encore de lecture GPX directe) ; relief, couleurs, végétation, bâtiments (IGN) + terrain.bin.route.json
python3 ortho.py terrain.bin.route.json ortho.bin  # photo aérienne 2 m le long de la route
python3 make_pack.py terrain.bin.route.json terrain.bin ortho.bin MonParcours.simvelo "Mon parcours"
```

## Champ `surface` de l'en-tête (facultatif, convertisseur ≥ 1.3)

`"surface": [[i, code], [i, code, largeur_m], …]` : tronçons triés, le premier commence à `i = 0` ;
`i` est un indice dans `route.pts` du pack ; un tronçon va jusqu'au début du suivant (le dernier jusqu'à la fin).
`largeur_m` (facultatif) : largeur de chaussée connue (BD TOPO `largeur_de_chaussee`, OSM `width`).

| code | revêtement |
|---|---|
| 0 | asphalte (défaut) |
| 1 | gravier, route empierrée |
| 2 | chemin de terre, piste |
| 3 | sentier (monotrace), escalier |
| 4 | pavés |

Sources : BD TOPO `troncon_de_route.nature` en France (Route empierrée → 1, Chemin → 2, Sentier/Escalier → 3),
OpenStreetMap ailleurs (`surface`, `highway=track` + `tracktype`, `highway=path/bridleway`).
Tronçons de moins de 60 m fusionnés avec leur voisin. Absent = tout en asphalte.
Pack d'essai : `convertisseur/tests/test-gravel-corse.simvelo` (7,3 km : asphalte, chemin, sentier).

## Packs signés « SIMVELO3 » (serveur 1.1, simulateur 10.17)
`SIMVELO3` (8 octets) | signature ECDSA P-256 / SHA-256 au format r‖s (64 octets) | uint32 LE `L` | `L` octets JSON
(licence : `{"c": compte, "d": date}`) | pack SIMVELO2 (ou SIMVELO1). La signature couvre tout ce qui suit les 72 premiers octets.
La clé privée n'existe que sur le serveur de conversion (`~/simvelo-serveur/cle-signature.pem`, jamais dans le dépôt) ;
la clé publique est dans `src/pack.js`. Quand le serveur est en mode payant, l'appli n'accepte plus de nouveau pack non signé
ni de GPX brut ; les parcours déjà gardés dans « Mes parcours » restent utilisables.
