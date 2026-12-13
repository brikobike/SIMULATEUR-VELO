package com.brikobike.simulateurvelo;

import android.os.Bundle;
import android.view.WindowManager;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(SimVeloPlugin.class);   // avant super.onCreate : le pont Bluetooth doit être prêt au chargement de la page
        super.onCreate(savedInstanceState);
        // l'écran reste allumé pendant qu'on roule
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        immersive();
        // la page ne passe jamais sous la barre d'état, la barre de navigation, l'encoche ni le clavier :
        // on réserve leur place autour de la WebView (zéro quand le plein écran les cache)
        getWindow().getDecorView().setBackgroundColor(0xFF0C1418);   // fond sombre derrière les barres
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightStatusBars(false);
        WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView()).setAppearanceLightNavigationBars(false);
        final int types = WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout();
        ViewCompat.setOnApplyWindowInsetsListener(getWindow().getDecorView(), (v, insets) -> {
            Insets bars = insets.getInsets(types), ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            v.setPadding(bars.left, bars.top, bars.right, Math.max(bars.bottom, ime.bottom));
            return new WindowInsetsCompat.Builder(insets)
                .setInsets(types, Insets.NONE)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build();
        });
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) immersive();
    }

    // plein écran : barres d'Android cachées, un glissement du bord les fait revenir
    // jamais pendant que le clavier est ouvert : ça relancerait la saisie (curseur remis au début, texte à l'envers)
    private void immersive() {
        WindowInsetsCompat in = ViewCompat.getRootWindowInsets(getWindow().getDecorView());
        if (in != null && (in.isVisible(WindowInsetsCompat.Type.ime()) || !in.isVisible(WindowInsetsCompat.Type.systemBars()))) return;
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }
}
