# BRIKO-RIDE ULTRA pour Windows et Mac (test)

Appli Electron qui fait tourner le simulateur en local, pour les essais sur PC et sur Mac sans passer par GitHub Pages.
Le même dossier sert aux deux systèmes.

- **Windows** : https://github.com/brikobike/SIMULATEUR-VELO/releases/download/windows-test/Installer-BRIKO-RIDE-ULTRA.exe
  (`.github/workflows/windows.yml`, runner Windows, electron-builder NSIS + zip portable).
- **Mac** : https://github.com/brikobike/SIMULATEUR-VELO/releases/download/mac-test/BRIKO-RIDE-ULTRA-Mac.dmg
  (`.github/workflows/mac.yml`, runner macOS, .dmg + .zip universels Intel/Apple Silicon, macOS 12 ou plus récent).
- **Signature Apple** : Apple ne laisse créer le certificat « Developer ID Application » qu’au titulaire du compte. `.github/workflows/mac-certificat.yml` (commit contenant `[csr-mac]`) fait la clé (rangée chiffrée : `build/developer-id-cle.pem.enc`, mot de passe tiré du secret `ASC_KEY_P8`, `outils/mot-de-passe.js`) et la demande `build/developer-id.csr` ; Patrick la dépose sur developer.apple.com et le certificat reçu va dans `build/developer-id.cer`. `mac.yml` assemble alors clé + certificat, signe avec exécution renforcée (`build/entitlements.mac.plist`) et fait notariser l’appli (secrets `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_P8`) ; sans certificat, signature ad hoc comme avant.
- **Publication** : seulement à la demande (Run workflow avec « Publier » coché, ou un commit dont le message contient
  `[publier-windows]` / `[publier-mac]`). Un envoi de code ordinaire compile et garde le résultat dans l'onglet Actions.
- **Page du simulateur** : copiée depuis la racine de la branche `main` à la compilation (`preparer-web.js`), puis mise à jour
  au démarrage de l'appli si `main` a changé (fichiers de la racine seulement). Recompiler seulement quand `windows-app/` change.
- **Ouverture** : plein écran (case Fichier > « Ouvrir en plein écran », F11 ne la change pas) avec le menu d’accueil étalé sur toute la largeur (CSS injecté par main.js, `CSS_MENU_PLEINE_PAGE`, menu Fichier > « Menu d’accueil en pleine page » pour revenir au panneau). Sortir du plein écran : F11 (Windows) ou Ctrl+Cmd+F (Mac).
- **Bouton « Fermer l’appli »** (preload.js) : en haut au milieu quand le menu d’accueil est affiché, confirmation avant de quitter (5 langues). Seulement dans les applis PC/Mac (demande de Patrick), pas sur le site ni Android.
- **Mode test** (menu) : « Ne pas compter mes sorties » (décoché par défaut depuis la 1.5 ; à cocher sur les appareils de Patrick) bloque `/api/presence` ; « Hors ligne » bloque
  tout `convertir.briko-bike.com` (conversion en ligne et groupe par le serveur compris).
- **Bluetooth** : Web Bluetooth de Chromium + fenêtre de choix (`choix-bluetooth.html`). `window.SIMVELO_APP` vaut
  `'windows'` ou `'mac'`.
- **Appareils mémorisés** (`preload.js`) : Electron ne garde pas les autorisations Bluetooth (getDevices vide, identifiant
  différent à chaque lancement). L'appli retient chaque appareil choisi (adresse + demande d'origine), lui donne un
  identifiant stable et refait `getDevices()` : courte recherche (6 s) sans fenêtre, puis l'appareil est choisi d'office.
  La reconnexion automatique de la page (10.92 et suivantes) marche donc aussi dans l'appli.
- Journal et réglages : `%APPDATA%\BRIKO-RIDE ULTRA\` sous Windows, `~/Library/Application Support/BRIKO-RIDE ULTRA/` sur Mac
  (menu Aide > Ouvrir le dossier de l'appli).

## Ouvrir l'appli sur un Mac (sans compte développeur Apple)

L'appli est signée « ad hoc » (gratuit) mais pas certifiée par Apple. Au premier lancement, macOS la bloque une fois :

1. Ouvrir `BRIKO-RIDE-ULTRA-Mac.dmg` et glisser BRIKO-RIDE ULTRA dans le dossier Applications.
2. Double-cliquer sur l'appli : macOS dit qu'il ne peut pas vérifier le développeur. Cliquer sur « OK » (ou « Terminé »).
3. Ouvrir Réglages système > Confidentialité et sécurité, descendre jusqu'à « BRIKO-RIDE ULTRA a été bloquée »,
   cliquer sur « Ouvrir quand même », puis confirmer avec le mot de passe du Mac.
   (Sur macOS 14 ou plus ancien, clic droit sur l'appli > Ouvrir > Ouvrir suffit.)
4. Au premier home-trainer, macOS demande l'accès au Bluetooth : répondre « Autoriser ».

Si macOS dit que l'appli « est endommagée », dans Terminal :
`xattr -dr com.apple.quarantine "/Applications/BRIKO-RIDE ULTRA.app"`

Dernière publication : 1.2.0, le 17/12/2026 (accord de Patrick), Windows et Mac.
Dernière publication : 1.3.0, le 17/12/2026 (accord de Patrick), Windows et Mac.
Dernière publication : 1.4.0, le 17/12/2026 (accord de Patrick), Windows et Mac (bouton Fermer + nouveau logo).
- 1.5.0 (2026-12-19) : « Ne pas compter mes sorties » décoché par défaut (les cyclistes sur Mac/PC apparaissent dans le compteur).
Dernière publication : 1.6.0, le 21/12/2026 (accord de Patrick), Windows et Mac (Mac signé Developer ID + notarisé).
