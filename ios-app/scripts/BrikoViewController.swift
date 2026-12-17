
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
        } else {
            print("simvelo-native.js introuvable")
        }
        if #available(iOS 16.4, *) { webView?.isInspectable = true }
        webView?.scrollView.bounces = false
    }
}
