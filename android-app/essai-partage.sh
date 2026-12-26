# Sur le téléphone simulé : partage d'un lien Strava (le navigateur doit s'ouvrir), puis « Ouvrir » un .gpx téléchargé (il doit arriver dans l'appli).
mkdir -p partage; P=com.brikobike.simulateurvelo; ko=0
adb install essai.apk || exit 1
for i in $(seq 1 60); do adb shell ping -c 1 -W 2 brikobike.github.io >/dev/null 2>&1 && break; sleep 2; done
devant() { adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity'; }
adb logcat -c
adb shell "am start -W -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT 'Ma sortie https://www.strava.com/activities/123456' -n $P/.MainActivity"
sleep 12; devant | tee partage/devant-1.txt; adb exec-out screencap -p > partage/1-partage.png
grep -qi chrome partage/devant-1.txt && echo "OK navigateur ouvert" || { echo "ECHEC navigateur"; ko=1; }
printf '<?xml version="1.0"?><gpx version="1.1" creator="essai" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>Essai</name><trkseg><trkpt lat="43.10" lon="5.90"><ele>10</ele></trkpt><trkpt lat="43.11" lon="5.91"><ele>20</ele></trkpt></trkseg></trk></gpx>' > essai.gpx
adb push essai.gpx /sdcard/Download/essai.gpx
adb shell content call --uri content://media --method scan_volume --arg external_primary >/dev/null 2>&1; sleep 4
ID=$(adb shell content query --uri content://media/external/file --projection _id:_display_name | tr -d '\r' | grep essai.gpx | sed -E 's/.*_id=([0-9]+).*/\1/' | head -1); echo "fichier $ID"
for T in application/gpx+xml application/octet-stream; do
  adb shell cmd package query-activities --brief -a android.intent.action.VIEW -c android.intent.category.DEFAULT -t $T -d content://media/external/file/$ID | tee partage/types.txt
  grep -q $P partage/types.txt && echo "OK proposée pour $T" || { echo "ECHEC $T"; ko=1; }
done
adb shell am start -W -a android.intent.action.VIEW -t application/octet-stream -d content://media/external/file/$ID --grant-read-uri-permission $P | tail -5
sleep 40; devant; adb exec-out screencap -p > partage/2-ouvrir.png
adb logcat -d > partage/journal.txt
grep -E "FATAL EXCEPTION|SimVelo" partage/journal.txt | tail -20
grep -q "FATAL EXCEPTION" partage/journal.txt && ko=1
exit $ko
