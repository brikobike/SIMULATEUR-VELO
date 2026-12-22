# Installe l'APK de la version Google Play sur le téléphone simulé, l'ouvre, prend des captures et vérifie qu'elle tourne encore.
set -e
mkdir -p demarrage
P=com.brikobike.brikoride
adb install essai.apk
adb logcat -c
adb shell am start -W -n $P/com.brikobike.simulateurvelo.MainActivity
sleep 45; adb exec-out screencap -p > demarrage/1.png
sleep 45; adb exec-out screencap -p > demarrage/2.png
adb logcat -d > demarrage/journal.txt
adb shell pidof $P
! grep -E "FATAL EXCEPTION" demarrage/journal.txt
