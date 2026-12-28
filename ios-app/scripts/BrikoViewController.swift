
// ---- BRIKO-RIDE ULTRA (ajouté par scripts/preparer-ios.sh) ----
// Injecte simvelo-native.js (le même que l'APK Android) avant la page : navigator.bluetooth imité avec le
// Bluetooth natif (plugin bluetooth-le), export .tcx par le partage iPhone. Écran toujours allumé.
import WebKit

class BrikoViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        super.capacitorDidLoad()
        UIApplication.shared.isIdleTimerDisabled = true
        if let url = Bundle.main.url(forResource: "simvelo-native", withExtension: "js", subdirectory: "public"),
           let js = try? String(contentsOf: url, encoding: .utf8) {
            webView?.configuration.userContentController.addUserScript(
                WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
            NSLog("BRIKO pont : simvelo-native.js injecté (%d caractères)", js.count)
        } else {
            NSLog("BRIKO pont : simvelo-native.js INTROUVABLE dans le paquet de l'appli")
        }
        // diagnostic (journal de l'appareil) : le pont est-il actif dans la page ?
        for t in [30.0, 90.0, 180.0] {
            DispatchQueue.main.asyncAfter(deadline: .now() + t) { [weak self] in
                let q = "JSON.stringify({app:window.SIMVELO_APP||null,pont:!!window.__simveloNative,cap:typeof window.Capacitor,plugins:(window.Capacitor&&window.Capacitor.Plugins)?Object.keys(window.Capacitor.Plugins).join(','):null,bt:!!(navigator.bluetooth&&navigator.bluetooth.requestDevice),page:location.href})"
                self?.webView?.evaluateJavaScript(q) { r, e in NSLog("BRIKO diag %.0f s : %@", t, String(describing: r ?? e)) }
            }
        }
        // la page demande « viewport-fit=cover » (plein écran sous l'encoche) : sur iPhone on le retire pour que
        // tout le contenu reste dans la zone sûre (barre d'état, encoche, Dynamic Island)
        let noCover = "(function(){var f=function(){var m=document.querySelector('meta[name=viewport]');if(m)m.content=m.content.replace(/,?\\s*viewport-fit=cover/,'');};f();document.addEventListener('DOMContentLoaded',f);})();"
        webView?.configuration.userContentController.addUserScript(
            WKUserScript(source: noCover, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        if #available(iOS 16.4, *) { webView?.isInspectable = true }
        webView?.scrollView.bounces = false
    }
}
