# BRIKO-RIDE ULTRA pour Windows (test)

Appli Windows (Electron) qui fait tourner le simulateur en local, pour les essais sur PC sans passer par GitHub Pages.

- **Installeur** : https://github.com/brikobike/SIMULATEUR-VELO/releases/download/windows-test/Installer-BRIKO-RIDE-ULTRA.exe
- **Page du simulateur** : copiée depuis la racine de la branche `main` à la compilation (`preparer-web.js`), puis mise à jour
  au démarrage de l'appli si `main` a changé (fichiers de la racine seulement, rangés dans `%APPDATA%\BRIKO-RIDE ULTRA\web`).
  Recompiler seulement quand `windows-app/` change.
- **Mode test** (menu) : « Ne pas compter mes sorties » (coché par défaut) bloque `/api/presence` ; « Hors ligne » bloque
  tout `convertir.briko-bike.com` (conversion en ligne et groupe par le serveur compris).
- **Bluetooth** : Web Bluetooth de Chromium + fenêtre de choix (`choix-bluetooth.html`). `window.SIMVELO_APP === 'windows'`.
- Journal et réglages : `%APPDATA%\BRIKO-RIDE ULTRA\` (menu Aide > Ouvrir le dossier de l'appli).
- Compilation : `.github/workflows/windows.yml` (runner Windows, electron-builder NSIS + zip portable).
