
// ---- BRIKO-RIDE ULTRA (ajouté par scripts/preparer-ios.sh) ----
// Injecte simvelo-native.js (le même que l'APK Android) avant la page : navigator.bluetooth imité avec le
// Bluetooth natif (plugin bluetooth-le), export .tcx par le partage iPhone. Écran toujours allumé.
import WebKit

class BrikoViewController: CAPBridgeViewController {
    // la page commence sous l'encoche / la barre d'état : la WebView est posée dans un cadre qui suit la zone sûre
    override func loadView() {
        super.loadView()
        guard let web = view else { return }
        let box = UIView(frame: web.frame)
        box.backgroundColor = UIColor(red: 12 / 255, green: 20 / 255, blue: 24 / 255, alpha: 1)
        web.translatesAutoresizingMaskIntoConstraints = false
        box.addSubview(web)
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: box.safeAreaLayoutGuide.topAnchor),
            web.bottomAnchor.constraint(equalTo: box.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: box.safeAreaLayoutGuide.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: box.safeAreaLayoutGuide.trailingAnchor),
        ])
        view = box
    }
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
