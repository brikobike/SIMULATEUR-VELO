#!/bin/bash
# Fabrique le projet Xcode de l'appli iPhone (sur un Mac, ou sur un Mac de GitHub).
# Usage : depuis ios-app/ : bash scripts/preparer-ios.sh
set -euo pipefail
cd "$(dirname "$0")/.."
LOGO=${LOGO:-icone-1024.png}

# page de secours + pont natif (repris de l'appli Android, SIMVELO_APP = 'iphone')
rm -rf www && mkdir -p www
cp ../android-app/www/index.html www/
sed "s/window.SIMVELO_APP = 'android';/window.SIMVELO_APP = 'iphone';/" ../android-app/www/simvelo-native.js > www/simvelo-native.js
grep -q "SIMVELO_APP = 'iphone'" www/simvelo-native.js

[ -d ios ] || npx cap add ios --packagemanager SPM
npx cap sync ios

APP=ios/App/App
# contrôleur qui injecte le pont (dans AppDelegate.swift : pas besoin de toucher au projet Xcode)
grep -q BrikoViewController $APP/AppDelegate.swift || cat scripts/BrikoViewController.swift >> $APP/AppDelegate.swift
sed -i '' 's/customClass="CAPBridgeViewController" customModule="Capacitor"/customClass="BrikoViewController" customModule="App" customModuleProvider="target"/' $APP/Base.lproj/Main.storyboard
grep -q BrikoViewController $APP/Base.lproj/Main.storyboard
# Capacitor 8 : c'est SceneDelegate.swift qui crée le contrôleur (le storyboard n'est pas utilisé) ;
# sans ce remplacement, le pont Bluetooth n'est jamais injecté et la page demande Bluefy
if [ -f $APP/SceneDelegate.swift ]; then
  sed -i '' 's/rootViewController = CAPBridgeViewController()/rootViewController = BrikoViewController()/' $APP/SceneDelegate.swift
  grep -q "BrikoViewController()" $APP/SceneDelegate.swift
fi

PL=$APP/Info.plist
pb() { /usr/libexec/PlistBuddy -c "$1" "$PL" 2>/dev/null || true; }
pb "Delete :NSBluetoothAlwaysUsageDescription"
pb "Add :NSBluetoothAlwaysUsageDescription string BRIKO-RIDE ULTRA se connecte à votre home-trainer, à votre ceinture cardio et à vos manettes en Bluetooth."
pb "Delete :NSLocationWhenInUseUsageDescription"
pb "Add :NSLocationWhenInUseUsageDescription string Votre position est ajoutée au message d'urgence (bouton SOS)."
pb "Delete :UIBackgroundModes"
pb "Add :UIBackgroundModes array"
pb "Add :UIBackgroundModes:0 string bluetooth-central"
pb "Delete :ITSAppUsesNonExemptEncryption"
pb "Add :ITSAppUsesNonExemptEncryption bool false"
pb "Delete :CFBundleDisplayName"
pb "Add :CFBundleDisplayName string BRIKO-RIDE ULTRA"

# icône (1024 px, sans transparence)
ICON=$(ls $APP/Assets.xcassets/AppIcon.appiconset/*.png | head -1)
sips -s format png -z 1024 1024 "$LOGO" --out /tmp/icone.png >/dev/null
python3 - "$ICON" <<'PY' || cp /tmp/icone.png "$ICON"
import sys
from PIL import Image
im=Image.open('/tmp/icone.png').convert('RGBA'); bg=Image.new('RGB',im.size,(12,20,24)); bg.paste(im,mask=im.split()[3]); bg.save(sys.argv[1])
PY

# écran de démarrage : fond sombre et logo, à la place de l'écran blanc livré avec Capacitor
for f in $APP/Assets.xcassets/Splash.imageset/*.png; do cp demarrage-2400.png "$f"; done
LS=$APP/Base.lproj/LaunchScreen.storyboard
sed -i '' 's|<color key="backgroundColor" systemColor="systemBackgroundColor"/>|<color key="backgroundColor" red="0.047" green="0.078" blue="0.094" alpha="1" colorSpace="custom" customColorSpace="sRGB"/>|' "$LS"
grep -q 'red="0.047"' "$LS"
# signature automatique : chacun choisit son équipe (compte Apple gratuit = « Personal Team »)
sed -i '' 's/CODE_SIGN_STYLE = Manual;/CODE_SIGN_STYLE = Automatic;/' ios/App/App.xcodeproj/project.pbxproj || true
echo "projet prêt : ios-app/ios/App/App.xcodeproj"
