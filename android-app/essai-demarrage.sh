# Installe l'APK de la version Google Play sur le téléphone simulé, l'ouvre, prend des captures et vérifie qu'elle tourne encore.
set -e
mkdir -p demarrage
P=com.brikobike.brikoride
adb install essai.apk
# le téléphone simulé n'a pas toujours Internet juste après son démarrage
for i in $(seq 1 60); do adb shell ping -c 1 -W 2 brikobike.github.io >/dev/null 2>&1 && break; sleep 2; done; echo "réseau prêt après $i essai(s)"
# écran de démarrage et icône, filmés comme si on touchait l'icône (téléphone en thème clair) ;
# avant.apk (facultatif) = appli déjà publiée, pour comparer
filmer() {
  adb shell am force-stop $1
  adb shell "screenrecord --time-limit 8 /sdcard/$2.mp4" & sleep 2
  adb shell am start --splashscreen-show-icon -n $1/com.brikobike.simulateurvelo.MainActivity
  wait $!; adb pull /sdcard/$2.mp4 demarrage/$2.mp4
}
adb shell cmd uimode night no
if [ -f avant.apk ]; then adb install avant.apk; filmer com.brikobike.simulateurvelo demarrage-avant; fi
filmer $P demarrage-apres
adb uninstall com.brikobike.simulateurvelo || true
adb shell input keyevent HOME; sleep 5; adb shell input swipe 540 1500 540 300 250; sleep 4
adb exec-out screencap -p > demarrage/icones.png
adb shell am force-stop $P
adb logcat -c
adb shell am start -W -n $P/com.brikobike.simulateurvelo.MainActivity
sleep 45; adb exec-out screencap -p > demarrage/1.png
sleep 45; adb exec-out screencap -p > demarrage/2.png
adb logcat -d > demarrage/journal.txt
adb shell pidof $P
grep -E 'ERR_|Capacitor' demarrage/journal.txt | tail -20 || true
! grep -E "FATAL EXCEPTION" demarrage/journal.txt
