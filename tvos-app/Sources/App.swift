// BRIKO-RIDE ULTRA pour Apple TV — version 0 (essai).
// Écrans en SwiftUI, décor en SceneKit, physique et parcours par le même code JavaScript que la page web
// (JavaScriptCore), home-trainer et ceinture cardio en CoreBluetooth.
import SwiftUI

@main
struct BrikoRideApp: App {
    @StateObject private var model = RideModel()
    var body: some Scene {
        WindowGroup {
            RootView().environmentObject(model)
        }
    }
}

struct RootView: View {
    @EnvironmentObject var model: RideModel
    var body: some View {
        Group {
            if model.riding { RideView() } else { HomeView() }
        }
        .onAppear { model.autoStartIfAsked() }
    }
}

struct HomeView: View {
    @EnvironmentObject var model: RideModel
    @ObservedObject var bt: Bluetooth = .shared
    var body: some View {
        ZStack {
            LinearGradient(colors: [Color(red: 0.05, green: 0.08, blue: 0.10), Color(red: 0.02, green: 0.20, blue: 0.24)],
                           startPoint: .top, endPoint: .bottom).ignoresSafeArea()
            VStack(spacing: 36) {
                Text("BRIKO-RIDE ULTRA").font(.system(size: 76, weight: .black)).foregroundColor(.white)
                Text("Apple TV — version d'essai \(Bundle.main.version)").font(.title3).foregroundColor(.white.opacity(0.7))
                Spacer().frame(height: 20)
                Button { model.start() } label: {
                    Label(model.loading ? "Chargement du décor…" : "Rouler : \(model.routeName) (\(model.routeKm) km)", systemImage: "bicycle")
                        .frame(width: 900)
                }
                Button { bt.connectTrainer() } label: {
                    Label("Home-trainer : \(bt.trainerStatus)", systemImage: "dot.radiowaves.left.and.right")
                        .frame(width: 900)
                }
                Button { bt.connectHeart() } label: {
                    Label("Ceinture cardio : \(bt.heartStatus)", systemImage: "heart.fill")
                        .frame(width: 900)
                }
                Text("Sans home-trainer : glisser vers le haut ou le bas sur la télécommande pour régler la puissance.")
                    .font(.callout).foregroundColor(.white.opacity(0.6))
                // Fermer l'appli : Apple interdit de quitter une appli tvOS par programme (refus à la validation).
                // La touche Retour (‹ / MENU) sur cet écran ramène à l'accueil de l'Apple TV, ce qui ferme l'appli.
                Text("Pour fermer l'appli : touche Retour (‹ ou MENU) de la télécommande sur cet écran.")
                    .font(.callout).foregroundColor(.white.opacity(0.6))
            }
        }
    }
}

struct RideView: View {
    @EnvironmentObject var model: RideModel
    var body: some View {
        ZStack(alignment: .top) {
            SceneHost(model: model).ignoresSafeArea()
            HUD(hud: model.hud)
                .padding(.top, 40)
        }
        .focusable()
        .onMoveCommand { dir in
            switch dir {
            case .up: model.virtualPower = min(1500, model.virtualPower + 10)
            case .down: model.virtualPower = max(0, model.virtualPower - 10)
            case .right: model.cycleCamera()
            default: break
            }
        }
        .onPlayPauseCommand { model.paused.toggle() }
        .onExitCommand { model.stop() }
    }
}

struct HUD: View {
    let hud: HudState
    var body: some View {
        HStack(spacing: 28) {
            tile("PUISSANCE", "\(hud.power)", "W")
            tile("VITESSE", String(format: "%.1f", hud.speedKmh), "km/h")
            tile("PENTE", String(format: "%.1f", hud.grade * 100), "%")
            tile("DISTANCE", String(format: "%.2f", hud.km), "km")
            tile("D+", "\(hud.climb)", "m")
            if hud.cadence > 0 { tile("CADENCE", "\(hud.cadence)", "tr/min") }
            if hud.hr > 0 { tile("CŒUR", "\(hud.hr)", "bpm") }
            if hud.paused { Text("PAUSE").font(.title2.bold()).foregroundColor(.yellow) }
        }
        .padding(.horizontal, 30).padding(.vertical, 16)
        .background(.black.opacity(0.45), in: RoundedRectangle(cornerRadius: 22))
    }
    func tile(_ t: String, _ v: String, _ u: String) -> some View {
        VStack(spacing: 2) {
            Text(t).font(.system(size: 18, weight: .semibold)).foregroundColor(.white.opacity(0.65))
            HStack(alignment: .firstTextBaseline, spacing: 4) {
                Text(v).font(.system(size: 44, weight: .bold).monospacedDigit()).foregroundColor(.white)
                Text(u).font(.system(size: 18)).foregroundColor(.white.opacity(0.7))
            }
        }
    }
}

extension Bundle {
    var version: String { (infoDictionary?["CFBundleShortVersionString"] as? String) ?? "?" }
}
