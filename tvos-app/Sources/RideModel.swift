// État de la sortie : parcours, physique (JavaScript partagé), puissance (home-trainer ou télécommande), compteur.
import SwiftUI
import SceneKit

struct HudState {
    var power = 0, cadence = 0, hr = 0, climb = 0
    var speedKmh = 0.0, grade = 0.0, km = 0.0
    var paused = false
}

final class RideModel: NSObject, ObservableObject, SCNSceneRendererDelegate {
    @Published var riding = false
    @Published var hud = HudState()
    @Published var routeName = "Cap Corse"
    @Published var routeKm = 0
    var virtualPower = 180.0
    var paused = false

    private let core = Core()
    private(set) var route: Route?
    private var terrain: TerrainData?
    private(set) var world: World?
    private var lastT: TimeInterval = 0
    private var lastHud: TimeInterval = 0
    private let args = ProcessInfo.processInfo.arguments

    override init() {
        super.init()
        if let u = Bundle.main.url(forResource: "route", withExtension: "json"), let s = try? String(contentsOf: u, encoding: .utf8) {
            route = core.loadRoute(json: s)
        }
        if let r = route {
            routeKm = Int((r.length / 1000).rounded())
            routeName = "Cap Corse"
            print("parcours :", r.n, "points,", r.length, "m")
        } else { print("parcours introuvable") }
    }

    private func arg(_ name: String) -> String? {
        guard let i = args.firstIndex(of: name), i + 1 < args.count else { return nil }
        return args[i + 1]
    }

    func autoStartIfAsked() {
        if let p = arg("-power").flatMap(Double.init) { virtualPower = p }
        if let c = arg("-camera").flatMap(Int.init) { pendingCamera = c }
        if args.contains("-autoride") { start(atKm: arg("-startkm").flatMap(Double.init) ?? 0) }
    }
    private var pendingCamera = 0

    @Published var loading = false

    /// Le décor (relief + photos) se construit en tâche de fond : l'accueil reste réactif et affiche « Chargement… ».
    func start(atKm km: Double = 0) {
        guard let r = route, !loading else { return }
        if world != nil { go(km); return }
        loading = true
        DispatchQueue.global(qos: .userInitiated).async {
            let t0 = Date()
            var t: TerrainData? = nil
            if let u = Bundle.main.url(forResource: "terrain", withExtension: "gz"), let d = try? Data(contentsOf: u) {
                t = TerrainData(gz: d)
                if let first = (try? JSONSerialization.jsonObject(with: Data(contentsOf: Bundle.main.url(forResource: "route", withExtension: "json")!))) as? [String: Any],
                   let pts = first["pts"] as? [[Double]], let p0 = pts.first {
                    t?.bind(lat0: p0[0], lon0: p0[1])
                }
            }
            NSLog("BRIKO décor lu en %.1f s", Date().timeIntervalSince(t0))
            let w = World(route: r, terrain: t)
            NSLog("BRIKO scène construite en %.1f s", Date().timeIntervalSince(t0))
            DispatchQueue.main.async {
                self.terrain = t; self.world = w; self.loading = false
                self.go(km)
            }
        }
    }
    private func go(_ km: Double) {
        world?.cameraMode = pendingCamera
        core.setMass(83)
        core.setPos(km * 1000)
        lastT = 0
        paused = false
        riding = true
    }
    func stop() { riding = false }
    func cycleCamera() { if let w = world { w.cameraMode = (w.cameraMode + 1) % 3 } }

    // appelé par SceneKit à chaque image (fil de rendu)
    func renderer(_ renderer: SCNSceneRenderer, updateAtTime time: TimeInterval) {
        guard riding, let w = world else { return }
        let dt = lastT == 0 ? 1.0 / 60 : min(0.1, time - lastT)
        lastT = time
        let bt = Bluetooth.shared
        let power = bt.trainerConnected ? Double(bt.power) : virtualPower
        let st = core.step(dt: paused ? 0 : dt, power: paused ? 0 : power)
        bt.setGrade(st.grade)
        w.place(x: st.x, y: st.e, z: st.z, head: st.head, grade: st.grade)
        w.updateOrtho()
        if time - lastHud > 0.25 {
            lastHud = time
            let h = HudState(power: Int(power), cadence: bt.trainerConnected ? bt.cadence : 0, hr: bt.heartRate,
                             climb: Int(st.up), speedKmh: st.v * 3.6, grade: st.grade, km: st.s / 1000, paused: paused)
            DispatchQueue.main.async { self.hud = h }
        }
    }
}

/// Vue SceneKit dans SwiftUI.
struct SceneHost: UIViewRepresentable {
    let model: RideModel
    func makeUIView(context: Context) -> SCNView {
        let v = SCNView(frame: .zero)
        v.scene = model.world?.scene
        v.pointOfView = model.world?.camera
        v.delegate = model
        v.isPlaying = true
        v.rendersContinuously = true
        v.preferredFramesPerSecond = 60
        v.antialiasingMode = .multisampling4X
        v.backgroundColor = .black
        return v
    }
    func updateUIView(_ v: SCNView, context: Context) {}
}
