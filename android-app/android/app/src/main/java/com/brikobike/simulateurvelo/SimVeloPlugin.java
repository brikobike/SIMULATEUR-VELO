package com.brikobike.simulateurvelo;

import android.Manifest;
import android.app.ActivityManager;
import android.content.pm.PackageManager;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.telephony.PhoneNumberUtils;
import android.telephony.SmsManager;
import android.telephony.SubscriptionManager;
import java.util.ArrayList;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.media.MediaScannerConnection;
import android.os.Environment;
import android.provider.MediaStore;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.Voice;
import android.speech.RecognizerIntent;
import android.app.Activity;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.annotation.ActivityCallback;
import java.util.Locale;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Petit plugin maison :
 *  - injecte simvelo-native.js (Web Bluetooth imité, téléchargements) avant chaque chargement de la page ;
 *  - ouvre les liens « intent: » (boutons Spotify / Deezer / YouTube Music) ;
 *  - quand la musique démarre dans l'autre appli, remet le simulateur au premier plan ;
 *  - photos et vidéos de la sortie enregistrées dans la galerie (album BRIKO-RIDE ULTRA), sans passer par le partage ;
 *  - bouton URGENCE : SMS au proche envoyé directement (sans ouvrir Messages) puis appel ;
 *  - reçoit une sortie partagée par une autre appli (Garmin Connect, Wahoo, COROS…) : menu Partager > BRIKO-RIDE ULTRA ;
 *  - 🎤 répondre aux copains du café en parlant (dictée Google du téléphone).
 */
@CapacitorPlugin(name = "SimVelo", permissions = {
    @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS }),
    @Permission(alias = "call", strings = { Manifest.permission.CALL_PHONE }),
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    // Android 9 et moins seulement : écrire dans Images / Vidéos / Téléchargements
    @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
})
public class SimVeloPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable watcher;

    @Override
    public void load() {
        getBridge().injectScriptBeforeLoad("simvelo-native.js");
        if (getActivity() != null) recevoir(getActivity().getIntent());
    }

    // ---------- sortie partagée (.fit, .gpx, .tcx, .zip) par une autre appli ----------
    private static final int FICHIER_MAXI = 30000000;
    private JSObject recu;

    @Override
    protected void handleOnNewIntent(Intent i) {
        super.handleOnNewIntent(i);
        recevoir(i);
    }

    private void recevoir(final Intent i) {
        if (i == null || i.getBooleanExtra("simveloLu", false) || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        final Uri uri;
        if (Intent.ACTION_SEND.equals(i.getAction())) uri = i.getParcelableExtra(Intent.EXTRA_STREAM);
        else if (Intent.ACTION_VIEW.equals(i.getAction())) uri = i.getData();
        else return;
        // Strava et Garmin Connect ne partagent qu'un lien (Patrick, 2026-12-26 : « l'icône n'apparaît pas dans les propositions »)
        final String texte = i.getStringExtra(Intent.EXTRA_TEXT);
        if (uri == null && Intent.ACTION_SEND.equals(i.getAction()) && texte != null) {
            i.putExtra("simveloLu", true);
            new Thread(() -> {
                JSObject r = lienSortie(texte.length() > 4000 ? texte.substring(0, 4000) : texte);
                // 12.13 (Patrick : « beaucoup trop de manipulations ») : le navigateur s'ouvre tout de suite sur l'export de la sortie partagée ;
                // le cycliste y touche « Ouvrir » à la fin du téléchargement et le fichier arrive ici (filtre VIEW)
                String id = r.getString("id", "");
                if ("strava".equals(r.getString("site")) && id.matches("\\d+")) r.put("ouvert", ouvrir("https://www.strava.com/activities/" + id + "/export_gpx"));
                synchronized (this) { recu = r; }
                notifyListeners("fichier", new JSObject());
            }).start();
            return;
        }
        // « content » seulement : jamais un chemin de fichier donné par une autre appli
        if (uri == null || !ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) return;
        i.putExtra("simveloLu", true);
        new Thread(() -> {
            JSObject r = new JSObject();
            try {
                r.put("nom", nomFichier(uri));
                java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                try (InputStream in = getContext().getContentResolver().openInputStream(uri)) {
                    byte[] b = new byte[65536]; int n;
                    while ((n = in.read(b)) > 0) {
                        o.write(b, 0, n);
                        if (o.size() > FICHIER_MAXI) throw new java.io.IOException("Ce fichier est trop gros.");
                    }
                }
                r.put("b64", android.util.Base64.encodeToString(o.toByteArray(), android.util.Base64.NO_WRAP));
            } catch (Exception e) {
                r.put("erreur", e.getMessage() == null ? "fichier illisible" : e.getMessage());
            }
            synchronized (this) { recu = r; }
            notifyListeners("fichier", new JSObject());   // la page vient chercher le fichier avec fichierRecu()
        }).start();
    }

    private static final java.util.regex.Pattern LIEN = java.util.regex.Pattern.compile("https://[^\\s\"'<>]+");
    private static final java.util.regex.Pattern STRAVA = java.util.regex.Pattern.compile("strava\\.com/activities/(\\d+)");
    private static final java.util.regex.Pattern GARMIN = java.util.regex.Pattern.compile("connect\\.garmin\\.com/(?:modern/|app/)?activity/(\\d+)");

    private static boolean hoteDe(String url, String... noms) {
        String h = Uri.parse(url).getHost();
        if (h == null) return false;
        h = h.toLowerCase(Locale.ROOT);
        for (String n : noms) if (h.equals(n) || h.endsWith("." + n)) return true;
        return false;
    }

    // lien de sortie dans le texte partagé -> { site, id, lien } ; id vide si le lien court n'a pas pu être suivi
    private JSObject lienSortie(String texte) {
        JSObject r = new JSObject();
        r.put("site", "");
        java.util.regex.Matcher m = LIEN.matcher(texte);
        while (m.find()) {
            String url = m.group();
            boolean strava = hoteDe(url, "strava.com", "strava.app.link");
            if (!strava && !hoteDe(url, "connect.garmin.com")) continue;
            java.util.regex.Pattern p = strava ? STRAVA : GARMIN;
            r.put("site", strava ? "strava" : "garmin");
            r.put("lien", url);
            java.util.regex.Matcher n = p.matcher(url);
            String id = n.find() ? n.group(1) : strava ? suivreStrava(url) : "";
            r.put("id", id);
            return r;
        }
        return r;
    }

    // lien court strava.app.link : on suit les redirections, sur les adresses de Strava seulement, jusqu'au numéro de la sortie
    private String suivreStrava(String url) {
        try {
            for (int k = 0; k < 5 && url.startsWith("https://") && hoteDe(url, "strava.com", "strava.app.link"); k++) {
                java.net.HttpURLConnection c = (java.net.HttpURLConnection) new java.net.URL(url).openConnection();
                c.setInstanceFollowRedirects(false); c.setConnectTimeout(8000); c.setReadTimeout(8000);
                c.setRequestProperty("User-Agent", "Mozilla/5.0 (X11; Linux x86_64)");   // ordinateur : Strava renvoie vers la page web
                try {
                    String vers = c.getHeaderField("Location");
                    if (vers == null) {
                        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
                        try (InputStream in = c.getInputStream()) {
                            byte[] b = new byte[16384]; int n;
                            while (o.size() < 400000 && (n = in.read(b)) > 0) o.write(b, 0, n);
                        }
                        java.util.regex.Matcher m = STRAVA.matcher(o.toString("UTF-8"));
                        return m.find() ? m.group(1) : "";
                    }
                    url = new java.net.URL(new java.net.URL(url), vers).toString();
                    java.util.regex.Matcher m = STRAVA.matcher(Uri.decode(url));
                    if (m.find()) return m.group(1);
                } finally { c.disconnect(); }
            }
        } catch (Exception ignored) {}
        return "";
    }

    // ouvre une page de Strava ou de Garmin Connect dans le navigateur (sinon l'appli Strava attrape l'adresse et n'exporte rien)
    @PluginMethod
    public void ouvrirWeb(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("https://") || !hoteDe(url, "strava.com", "strava.app.link", "connect.garmin.com")) { call.reject("adresse refusée"); return; }
        if (ouvrir(url)) call.resolve(); else call.reject("aucun navigateur");
    }

    private boolean ouvrir(String url) {
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        PackageManager pm = getContext().getPackageManager();
        android.content.pm.ResolveInfo nav = pm.resolveActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://example.com")).addCategory(Intent.CATEGORY_BROWSABLE), PackageManager.MATCH_DEFAULT_ONLY);
        String pkg = nav == null || nav.activityInfo == null || "android".equals(nav.activityInfo.packageName) ? "com.android.chrome" : nav.activityInfo.packageName;
        try { getContext().startActivity(new Intent(i).setPackage(pkg)); }
        catch (ActivityNotFoundException e) {
            try { getContext().startActivity(i); } catch (Exception x) { return false; }
        }
        return true;
    }

    private String nomFichier(Uri uri) {
        try (android.database.Cursor c = getContext().getContentResolver().query(uri, new String[] { android.provider.OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) {}
        String s = uri.getLastPathSegment();
        return s == null ? "" : s;
    }

    @PluginMethod
    public void fichierRecu(PluginCall call) {
        JSObject r;
        synchronized (this) { r = recu; recu = null; }
        call.resolve(r == null ? new JSObject() : r);
    }

    @Override
    public Boolean shouldOverrideLoad(Uri url) {
        if (!"intent".equals(url.getScheme())) return null;
        String s = url.toString();
        try {
            Intent i = Intent.parseUri(s, Intent.URI_INTENT_SCHEME);
            String pkg = i.getPackage();
            Intent launch = pkg != null ? getContext().getPackageManager().getLaunchIntentForPackage(pkg) : null;
            if (launch == null) launch = i;
            launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            launch.addCategory(Intent.CATEGORY_LAUNCHER);
            getContext().startActivity(launch);
            if (pkg != null) watchMusic();
        } catch (ActivityNotFoundException | java.net.URISyntaxException | NullPointerException e) {
            // appli absente : page du Play Store
            String fb = null;
            try { fb = Intent.parseUri(s, Intent.URI_INTENT_SCHEME).getStringExtra("browser_fallback_url"); } catch (Exception ignored) {}
            if (fb != null) {
                try { getContext().startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(fb)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); } catch (Exception ignored) {}
            }
        }
        return true;
    }

    // surveille la musique pendant 3 minutes : dès qu'elle joue, retour au simulateur
    private void watchMusic() {
        if (watcher != null) handler.removeCallbacks(watcher);
        final AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
        final boolean wasPlaying = am.isMusicActive();
        final long t0 = System.currentTimeMillis();
        watcher = new Runnable() {
            int playingFor = 0;
            @Override
            public void run() {
                long dt = System.currentTimeMillis() - t0;
                if (dt > 180000) return;
                boolean playing = am.isMusicActive();
                // si la musique jouait déjà avant, on attend 6 s pour laisser choisir une autre playlist
                playingFor = playing ? playingFor + 1 : 0;
                if (playing && (!wasPlaying || dt > 6000) && playingFor >= 2) { bringBack(); return; }
                handler.postDelayed(this, 1000);
            }
        };
        handler.postDelayed(watcher, 2500);
    }

    private void bringBack() {
        try {
            ActivityManager am = (ActivityManager) getContext().getSystemService(Context.ACTIVITY_SERVICE);
            am.moveTaskToFront(getActivity().getTaskId(), 0);
        } catch (Exception ignored) {}
        try {
            Intent i = new Intent(getContext(), MainActivity.class);
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            getContext().startActivity(i);
        } catch (Exception ignored) {}
    }

    // ---------- PHOTOS / VIDÉOS DE LA SORTIE → GALERIE ----------
    // La page écrit le fichier dans le cache de l'appli (Filesystem), puis on le copie dans la galerie :
    // photos → Images/BRIKO-RIDE ULTRA, vidéos → Films/BRIKO-RIDE ULTRA, autre → Téléchargements/BRIKO-RIDE ULTRA.
    static final String ALBUM = "BRIKO-RIDE ULTRA";

    @PluginMethod
    public void saveMedia(PluginCall call) {
        if (Build.VERSION.SDK_INT < 29 && getPermissionState("storage") != PermissionState.GRANTED) {
            requestPermissionForAlias("storage", call, "saveMediaAllowed");
            return;
        }
        doSaveMedia(call);
    }

    @PermissionCallback
    private void saveMediaAllowed(PluginCall call) {
        if (getPermissionState("storage") != PermissionState.GRANTED) { call.reject("Autorisation de stockage refusée"); return; }
        doSaveMedia(call);
    }

    private void doSaveMedia(final PluginCall call) {
        final String src = call.getString("uri", ""), name = call.getString("name", "briko-ride");
        final String mime = call.getString("mime", "application/octet-stream");
        new Thread(() -> {
            File in = new File(Uri.parse(src).getPath());
            try {
                if (!in.isFile()) throw new java.io.IOException("fichier introuvable");
                boolean img = mime.startsWith("image/"), vid = mime.startsWith("video/");
                String dir = img ? Environment.DIRECTORY_PICTURES : vid ? Environment.DIRECTORY_MOVIES : Environment.DIRECTORY_DOWNLOADS;
                JSObject r = new JSObject();
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentResolver cr = getContext().getContentResolver();
                    Uri coll = img ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : vid ? MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                        : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
                    ContentValues v = new ContentValues();
                    v.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                    v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    v.put(MediaStore.MediaColumns.RELATIVE_PATH, dir + "/" + ALBUM);
                    v.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri out = cr.insert(coll, v);
                    if (out == null) throw new java.io.IOException("la galerie refuse le fichier");
                    try (InputStream is = new FileInputStream(in); OutputStream os = cr.openOutputStream(out)) {
                        if (os == null) throw new java.io.IOException("écriture impossible");
                        copy(is, os);
                    } catch (Exception e) { cr.delete(out, null, null); throw e; }
                    v.clear(); v.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(out, v, null, null);
                    r.put("uri", out.toString());
                } else {
                    File folder = new File(Environment.getExternalStoragePublicDirectory(dir), ALBUM);
                    if (!folder.isDirectory() && !folder.mkdirs()) throw new java.io.IOException("dossier impossible à créer");
                    File out = new File(folder, name);
                    try (InputStream is = new FileInputStream(in); OutputStream os = new FileOutputStream(out)) { copy(is, os); }
                    MediaScannerConnection.scanFile(getContext(), new String[] { out.getAbsolutePath() }, new String[] { mime }, null);
                    r.put("uri", Uri.fromFile(out).toString());
                }
                r.put("folder", dir + "/" + ALBUM);
                call.resolve(r);
            } catch (Exception e) {
                call.reject(e.getMessage() != null ? e.getMessage() : e.getClass().getSimpleName());
            } finally {
                try { in.delete(); } catch (Exception ignored) {}
            }
        }).start();
    }

    private static void copy(InputStream is, OutputStream os) throws java.io.IOException {
        byte[] buf = new byte[65536];
        int n;
        while ((n = is.read(buf)) > 0) os.write(buf, 0, n);
    }

    // ---------- URGENCE ----------
    // version Google Play : SEND_SMS n'est pas dans le manifeste, on ne le demande donc jamais
    private boolean smsDeclared() {
        try {
            String[] p = getContext().getPackageManager()
                .getPackageInfo(getContext().getPackageName(), PackageManager.GET_PERMISSIONS).requestedPermissions;
            return p != null && java.util.Arrays.asList(p).contains(Manifest.permission.SEND_SMS);
        } catch (PackageManager.NameNotFoundException e) { return false; }
    }

    private JSObject sosState() {
        JSObject r = new JSObject();
        r.put("smsPossible", smsDeclared());
        r.put("sms", getPermissionState("sms") == PermissionState.GRANTED);
        r.put("call", getPermissionState("call") == PermissionState.GRANTED);
        r.put("location", getPermissionState("location") == PermissionState.GRANTED);
        return r;
    }

    // demandé à l'avance (onglet Urgence), jamais pendant l'urgence
    @PluginMethod
    public void sosPrepare(PluginCall call) {
        boolean smsPossible = smsDeclared();
        if ((!smsPossible || getPermissionState("sms") == PermissionState.GRANTED) && getPermissionState("call") == PermissionState.GRANTED
            && getPermissionState("location") == PermissionState.GRANTED) { call.resolve(sosState()); return; }
        requestPermissionForAliases(smsPossible ? new String[] { "sms", "call", "location" } : new String[] { "call", "location" }, call, "sosPrepared");
    }

    @PermissionCallback
    private void sosPrepared(PluginCall call) { call.resolve(sosState()); }

    @PluginMethod
    public void sosStatus(PluginCall call) { call.resolve(sosState()); }

    // dernière position connue du téléphone (rapide, sans attendre le GPS)
    @PluginMethod
    public void lastLocation(PluginCall call) {
        JSObject r = new JSObject();
        if (getPermissionState("location") == PermissionState.GRANTED) {
            try {
                LocationManager lm = (LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE);
                Location best = null;
                for (String p : lm.getProviders(true)) {
                    Location l = lm.getLastKnownLocation(p);
                    if (l != null && (best == null || l.getTime() > best.getTime() + 120000 || (Math.abs(l.getTime() - best.getTime()) <= 120000 && l.getAccuracy() < best.getAccuracy()))) best = l;
                }
                if (best != null) {
                    r.put("lat", best.getLatitude()); r.put("lon", best.getLongitude());
                    r.put("acc", best.getAccuracy()); r.put("age", (System.currentTimeMillis() - best.getTime()) / 1000);
                }
            } catch (SecurityException ignored) {}
        }
        call.resolve(r);
    }

    // SMS au proche (envoyé tout de suite) puis appel du numéro d'urgence.
    // Android ouvre toujours le composeur pour le 112/15/18/17 (règle du système) : un appui sur le bouton vert reste nécessaire.
    @PluginMethod
    public void sos(PluginCall call) {
        String num = call.getString("num", "112"), kin = call.getString("kin", ""), text = call.getString("text", "");
        JSObject r = new JSObject();
        boolean smsOk = false;
        if (kin != null && !kin.trim().isEmpty() && getPermissionState("sms") == PermissionState.GRANTED) {
            try {
                // téléphones à 2 SIM : la SIM « SMS par défaut », sinon la SIM par défaut, sinon le gestionnaire général
                int sub = SubscriptionManager.getDefaultSmsSubscriptionId();
                if (sub == SubscriptionManager.INVALID_SUBSCRIPTION_ID) sub = SubscriptionManager.getDefaultSubscriptionId();
                SmsManager sm;
                if (Build.VERSION.SDK_INT >= 31) {
                    SmsManager base = getContext().getSystemService(SmsManager.class);
                    sm = sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID ? base.createForSubscriptionId(sub) : base;
                } else {
                    sm = sub != SubscriptionManager.INVALID_SUBSCRIPTION_ID ? SmsManager.getSmsManagerForSubscriptionId(sub) : SmsManager.getDefault();
                }
                ArrayList<String> parts = sm.divideMessage(text);
                sm.sendMultipartTextMessage(kin.trim(), null, parts, null, null);
                smsOk = true;
            } catch (Exception e) { r.put("smsErr", e.getClass().getSimpleName() + ": " + e.getMessage()); }
        }
        r.put("sms", smsOk);
        boolean emergency = false;
        try { emergency = PhoneNumberUtils.isEmergencyNumber(num); } catch (Exception ignored) {}
        boolean direct = !emergency && getPermissionState("call") == PermissionState.GRANTED;
        if (call.getBoolean("call", true) && num != null && !num.trim().isEmpty()) {
            try {
                Intent i = new Intent(direct ? Intent.ACTION_CALL : Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(num.trim())));
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(i);
                r.put("call", direct ? "direct" : "dialer");
            } catch (Exception e) { r.put("call", "error"); }
        }
        call.resolve(r);
    }

    // ---------- TV : ouvre la recopie d'écran du système (liste des TV du Wi-Fi), quelle que soit la marque ----------
    @PluginMethod
    public void castScreen(PluginCall call) {
        JSObject r = new JSObject();
        Context c = getContext();
        // mode "cast" : Google Cast (TV avec Chromecast intégré : Sony, Philips, TCL, Google TV…)
        // mode "mirror" : recopie Miracast (Smart View sur Samsung : TV Samsung, LG, et la plupart des autres)
        String mode = call.getString("mode", "cast");
        String sm = "com.samsung.android.smartmirroring";
        Intent[] tries = "mirror".equals(mode) ? new Intent[] {
            new Intent().setClassName(sm, sm + ".CastingDialog"),
            new Intent().setClassName(sm, sm + ".CastingActivity"),
            c.getPackageManager().getLaunchIntentForPackage(sm),
            new Intent("android.settings.WIFI_DISPLAY_SETTINGS"),
        } : new Intent[] {
            new Intent("android.settings.CAST_SETTINGS"),
            new Intent("android.settings.WIFI_DISPLAY_SETTINGS"),
        };
        for (Intent i : tries) {
            if (i == null) continue;
            try {
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                c.startActivity(i);
                r.put("ok", true); r.put("via", String.valueOf(i.getAction() != null ? i.getAction() : i.getComponent()));
                call.resolve(r); return;
            } catch (Exception ignored) {}
        }
        r.put("ok", false);
        call.resolve(r);
    }

    // petit mot d'un cycliste virtuel qui nous double, dit par la synthèse vocale du téléphone
    // (la WebView d'Android n'a pas la synthèse vocale du navigateur)
    private TextToSpeech tts;
    private boolean ttsReady = false;

    @PluginMethod
    public void say(PluginCall call) {
        final String text = call.getString("text", "");
        final String lang = call.getString("lang", "fr-FR");
        final float pitch = call.getFloat("pitch", 1f), rate = call.getFloat("rate", 1f), volume = call.getFloat("volume", 0.8f);
        final String gender = call.getString("gender", "");
        final int seed = call.getInt("seed", 0);
        final Runnable speak = () -> {
            try {
                Locale loc = Locale.forLanguageTag(lang);
                tts.setLanguage(loc);
                // voix d'homme pour un cycliste, de femme pour une cycliste (sinon la voix par défaut, souvent féminine)
                float pt = pitch;
                Voice v = gender.isEmpty() ? null : voiceFor(loc, gender, seed);
                if (v != null) tts.setVoice(v);
                else if (!gender.isEmpty()) {
                    String g0 = tts.getVoice() != null ? genreVoix(tts.getVoice().getName()) : "f";
                    if (!gender.equals(g0)) pt = gender.equals("m") ? Math.min(pitch, 0.7f) : Math.max(pitch, 1.3f);   // aucune voix du bon sexe : on force la hauteur
                }
                tts.setPitch(pt); tts.setSpeechRate(rate);
                Bundle p = new Bundle(); p.putFloat(TextToSpeech.Engine.KEY_PARAM_VOLUME, Math.max(0f, Math.min(1f, volume)));
                tts.speak(text, TextToSpeech.QUEUE_FLUSH, p, "simvelo");
            } catch (Exception ignored) {}
        };
        if (tts != null && ttsReady) { speak.run(); call.resolve(); return; }
        if (tts == null) {
            tts = new TextToSpeech(getContext(), status -> {
                ttsReady = status == TextToSpeech.SUCCESS;
                if (ttsReady) speak.run();
            });
        }
        call.resolve();
    }

    // 🎤 (demande Patrick) : répondre aux bulles du café en parlant pendant la sortie, écran recopié sur la TV.
    // La WebView d'Android n'a pas la dictée du navigateur : on ouvre la dictée Google du téléphone (« Parlez maintenant »),
    // qui ne demande aucune autorisation à l'appli, et on rend le texte reconnu à la page.
    @PluginMethod
    public void ecouter(PluginCall call) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("lang", "fr-FR"));
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, call.getString("invite", "Parlez…"));
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
        try { startActivityForResult(call, i, "ecouterFin"); }
        catch (ActivityNotFoundException e) { call.reject("dictée indisponible sur ce téléphone"); }
        catch (Exception e) { call.reject(e.getMessage()); }
    }

    @ActivityCallback
    private void ecouterFin(PluginCall call, ActivityResult result) {
        if (call == null) return;
        JSObject r = new JSObject();
        String texte = "";
        if (result.getResultCode() == Activity.RESULT_OK && result.getData() != null) {
            ArrayList<String> l = result.getData().getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            if (l != null && !l.isEmpty() && l.get(0) != null) texte = l.get(0);
        }
        r.put("texte", texte);
        call.resolve(r);
    }

    // sexe d'une voix d'après son nom : Samsung (SMTf / SMTm), Google (fr-fr-x-frb-local…), noms courants
    private static final String[][] GOOGLE = {
        {"fra","f"},{"frb","m"},{"frc","f"},{"frd","m"},{"vlf","f"},
        {"gba","f"},{"gbb","m"},{"gbc","f"},{"gbd","m"},{"gbg","f"},{"rjs","m"},
        {"iob","f"},{"iog","f"},{"iol","m"},{"iom","m"},{"sfg","f"},{"tpc","f"},{"tpd","m"},{"tpf","f"},
        {"dea","f"},{"deb","f"},{"dec","f"},{"ded","m"},{"dee","f"},{"deg","m"},{"nfh","f"},
        {"ita","f"},{"itb","f"},{"itc","m"},{"itd","m"},
        {"eea","f"},{"eec","f"},{"eed","m"},{"eef","m"}
    };
    static String genreVoix(String name) {
        String n = name == null ? "" : name.toLowerCase(Locale.ROOT);
        if (n.contains("female") || n.contains("smtf") || n.contains("#female")) return "f";
        if (n.contains("male") || n.contains("smtm")) return "m";
        java.util.regex.Matcher m = java.util.regex.Pattern.compile("-x-([a-z]{3})").matcher(n);
        if (m.find()) { String c = m.group(1); for (String[] g : GOOGLE) if (g[0].equals(c)) return g[1]; }
        if (n.endsWith("-language")) return "f";   // voix par défaut de Google : féminine
        return "";
    }
    private Voice voiceFor(Locale loc, String gender, int seed) {
        try {
            java.util.Set<Voice> all = tts.getVoices(); if (all == null) return null;
            ArrayList<Voice> ok = new ArrayList<>(), net = new ArrayList<>();
            for (Voice v : all) {
                Locale l = v.getLocale(); if (l == null || !l.getLanguage().equals(loc.getLanguage())) continue;
                java.util.Set<String> f = v.getFeatures();
                if (f != null && f.contains(TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED)) continue;
                if (!gender.equals(genreVoix(v.getName()))) continue;
                boolean sameCountry = loc.getCountry().isEmpty() || loc.getCountry().equalsIgnoreCase(l.getCountry());
                if (!sameCountry) continue;
                (v.isNetworkConnectionRequired() ? net : ok).add(v);
            }
            if (ok.isEmpty()) ok = net;
            if (ok.isEmpty()) return null;
            java.util.Collections.sort(ok, (a, b) -> a.getName().compareTo(b.getName()));
            return ok.get(Math.abs(seed) % ok.size());
        } catch (Exception e) { return null; }
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) { try { tts.shutdown(); } catch (Exception ignored) {} tts = null; }
        super.handleOnDestroy();
    }
}
