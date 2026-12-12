package com.brikobike.simulateurvelo;

import android.app.ActivityManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Petit plugin maison :
 *  - injecte simvelo-native.js (Web Bluetooth imité, téléchargements) avant chaque chargement de la page ;
 *  - ouvre les liens « intent: » (boutons Spotify / Deezer / YouTube Music) ;
 *  - quand la musique démarre dans l'autre appli, remet le simulateur au premier plan.
 */
@CapacitorPlugin(name = "SimVelo")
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
}
