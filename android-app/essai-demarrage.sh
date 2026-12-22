# Installe l'APK de la version Google Play sur le téléphone simulé, l'ouvre, prend des captures et vérifie qu'elle tourne encore.
set -e
mkdir -p demarrage
P=com.brikobike.brikoride
adb install essai.apk
# le téléphone simulé n'a pas toujours Internet juste après son démarrage
for i in $(seq 1 60); do adb shell ping -c 1 -W 2 brikobike.github.io >/dev/null 2>&1 && break; sleep 2; done; echo "réseau prêt après $i essai(s)"
adb logcat -c
adb shell am start -W -n $P/com.brikobike.simulateurvelo.MainActivity
sleep 45; adb exec-out screencap -p > demarrage/1.png
sleep 45; adb exec-out screencap -p > demarrage/2.png
adb logcat -d > demarrage/journal.txt
adb shell pidof $P
grep -E 'ERR_|Capacitor' demarrage/journal.txt | tail -20 || true
! grep -E "FATAL EXCEPTION" demarrage/journal.txt
