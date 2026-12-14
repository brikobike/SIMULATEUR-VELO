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
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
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
 *  - bouton URGENCE : SMS au proche envoyé directement (sans ouvrir Messages) puis appel.
 */
@CapacitorPlugin(name = "SimVelo", permissions = {
    @Permission(alias = "sms", strings = { Manifest.permission.SEND_SMS }),
    @Permission(alias = "call", strings = { Manifest.permission.CALL_PHONE }),
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION })
})
public class SimVeloPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());
    private Runnable watcher;

    @Override
    public void load() {
        getBridge().injectScriptBeforeLoad("simvelo-native.js");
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

    // ---------- URGENCE ----------
    private JSObject sosState() {
        JSObject r = new JSObject();
        r.put("sms", getPermissionState("sms") == PermissionState.GRANTED);
        r.put("call", getPermissionState("call") == PermissionState.GRANTED);
        r.put("location", getPermissionState("location") == PermissionState.GRANTED);
        return r;
    }

    // demandé à l'avance (onglet Urgence), jamais pendant l'urgence
    @PluginMethod
    public void sosPrepare(PluginCall call) {
        if (getPermissionState("sms") == PermissionState.GRANTED && getPermissionState("call") == PermissionState.GRANTED
            && getPermissionState("location") == PermissionState.GRANTED) { call.resolve(sosState()); return; }
        requestPermissionForAliases(new String[] { "sms", "call", "location" }, call, "sosPrepared");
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
}
