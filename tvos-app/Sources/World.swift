// Scène 3D : décor, route, cycliste (provisoire), ciel, caméra qui suit le cycliste.
import SceneKit
import UIKit

final class World {
    let scene = SCNScene()
    let camera = SCNNode()
    let rider = SCNNode()
    private let sun = SCNNode()
    var cameraMode = 0   // 0 derrière, 1 de côté, 2 drone
    private(set) var ortho: OrthoStore? = nil
    private var terrain: TerrainData? = nil
    /// photos aériennes autour de la caméra (appelé à chaque image)
    func updateOrtho() {
        guard let o = ortho, let t = terrain else { return }
        let p = camera.presentation.worldPosition
        let (x, z) = t.toD(Double(p.x), Double(p.z))
        o.update(x: x, z: z)
    }

    init(route: Route, terrain: TerrainData?) {
        let sky = UIColor(red: 0.62, green: 0.76, blue: 0.90, alpha: 1)
        scene.background.contents = World.skyImage()
        scene.fogColor = sky
        scene.fogStartDistance = 1500
        scene.fogEndDistance = 16000
        scene.fogDensityExponent = 1.4

        let cam = SCNCamera()
        cam.zNear = 0.5; cam.zFar = 22000; cam.fieldOfView = 62
        cam.wantsHDR = false
        camera.camera = cam
        scene.rootNode.addChildNode(camera)

        let l = SCNLight(); l.type = .directional; l.intensity = 1100; l.color = UIColor(white: 1, alpha: 1)
        l.castsShadow = false
        sun.light = l
        sun.eulerAngles = SCNVector3(-0.9, 0.6, 0)
        scene.rootNode.addChildNode(sun)
        let amb = SCNNode(); amb.light = SCNLight(); amb.light!.type = .ambient; amb.light!.intensity = 450
        amb.light!.color = UIColor(red: 0.75, green: 0.82, blue: 0.95, alpha: 1)
        scene.rootNode.addChildNode(amb)

        if let t = terrain {
            t.road = RoadIndex(route)
            self.terrain = t
            scene.rootNode.addChildNode(t.coarseNode())
            if !ProcessInfo.processInfo.arguments.contains("-noortho"),
               let url = Bundle.main.url(forResource: "ortho", withExtension: "bin"), let o = OrthoStore(url: url), o.matches(t) {
                ortho = o
                scene.rootNode.addChildNode(o.build(t))
            }
            scene.rootNode.addChildNode(t.fineNode(ortho: ortho))
            scene.rootNode.addChildNode(World.sea(t))
        }
        scene.rootNode.addChildNode(World.road(route))
        buildRider()
        scene.rootNode.addChildNode(rider)
    }

    /// Mer : plan au niveau 0 (le relief met la mer à -12 m), bleu avec reflets du soleil ; cache la mer sombre de la photo.
    static func sea(_ t: TerrainData) -> SCNNode {
        let c = t.H.coarse
        let w = Double(c.nx) * c.step + 20000, h = Double(c.nz) * c.step + 20000
        let (cx, cz) = t.fromD(c.x0 + Double(c.nx) * c.step / 2, c.z0 + Double(c.nz) * c.step / 2)
        let p = SCNPlane(width: w, height: h)
        let m = SCNMaterial()
        m.lightingModel = .blinn
        m.diffuse.contents = UIColor(red: 0.10, green: 0.33, blue: 0.50, alpha: 1)
        m.specular.contents = UIColor(white: 0.9, alpha: 1)
        m.shininess = 0.6
        m.isDoubleSided = false
        p.materials = [m]
        let n = SCNNode(geometry: p)
        n.eulerAngles = SCNVector3(-Float.pi / 2, 0, 0)
        n.position = SCNVector3(Float(cx), 0.05, Float(cz))
        return n
    }

    static func skyImage() -> UIImage {
        let size = CGSize(width: 8, height: 256)
        return UIGraphicsImageRenderer(size: size).image { ctx in
            let cs = CGColorSpaceCreateDeviceRGB()
            let g = CGGradient(colorsSpace: cs, colors: [UIColor(red: 0.27, green: 0.50, blue: 0.82, alpha: 1).cgColor,
                                                         UIColor(red: 0.62, green: 0.76, blue: 0.90, alpha: 1).cgColor,
                                                         UIColor(red: 0.80, green: 0.85, blue: 0.88, alpha: 1).cgColor] as CFArray,
                               locations: [0, 0.48, 0.52])!
            ctx.cgContext.drawLinearGradient(g, start: .zero, end: CGPoint(x: 0, y: size.height), options: [])
        }
    }

    /// Ruban de route (6 m), découpé en morceaux de 2 km.
    static func road(_ r: Route) -> SCNNode {
        let root = SCNNode()
        let W: Float = 3.0, step = 2, chunk = 400
        var i0 = 0
        let m = SCNMaterial()
        m.diffuse.contents = UIColor(white: 0.28, alpha: 1)
        m.lightingModel = .lambert
        m.isDoubleSided = true
        let line = SCNMaterial()
        line.diffuse.contents = UIColor(white: 0.92, alpha: 1)
        line.lightingModel = .constant
        line.isDoubleSided = true
        while i0 < r.n - 1 {
            let i1 = min(r.n - 1, i0 + chunk * step)
            var v = [SCNVector3](), nrm = [SCNVector3](), idx = [UInt32]()
            var lv = [SCNVector3](), lidx = [UInt32]()
            var i = i0
            while i <= i1 {
                let h = r.head[i], x = r.x[i], z = r.z[i], y = r.e[i] + 0.25
                let px = cosf(h), pz = -sinf(h)    // perpendiculaire au cap (sin h, cos h)
                v.append(SCNVector3(x - px * W, y, z - pz * W)); v.append(SCNVector3(x + px * W, y, z + pz * W))
                nrm.append(SCNVector3(0, 1, 0)); nrm.append(SCNVector3(0, 1, 0))
                lv.append(SCNVector3(x - px * 0.08, y + 0.02, z - pz * 0.08)); lv.append(SCNVector3(x + px * 0.08, y + 0.02, z + pz * 0.08))
                let k = UInt32(v.count - 2)
                if k >= 2 {
                    idx += [k - 2, k - 1, k, k, k - 1, k + 1]
                    if (i / step) % 3 != 0 { lidx += [k - 2, k - 1, k, k, k - 1, k + 1] }
                }
                i += step
            }
            let g = SCNGeometry(sources: [SCNGeometrySource(vertices: v), SCNGeometrySource(normals: nrm)],
                                elements: [SCNGeometryElement(indices: idx, primitiveType: .triangles)])
            g.materials = [m]
            let node = SCNNode(geometry: g)
            let lg = SCNGeometry(sources: [SCNGeometrySource(vertices: lv), SCNGeometrySource(normals: nrm)],
                                 elements: [SCNGeometryElement(indices: lidx, primitiveType: .triangles)])
            lg.materials = [line]
            node.addChildNode(SCNNode(geometry: lg))
            root.addChildNode(node)
            i0 = i1
        }
        return root
    }

    /// Cycliste provisoire (le vrai modèle 3D de la page arrive en version 1).
    private func buildRider() {
        func mat(_ c: UIColor) -> SCNMaterial { let m = SCNMaterial(); m.diffuse.contents = c; m.lightingModel = .blinn; return m }
        let wheelG = SCNTorus(ringRadius: 0.34, pipeRadius: 0.025); wheelG.materials = [mat(.black)]
        for zz in [-0.5, 0.5] {
            let w = SCNNode(geometry: wheelG)
            w.eulerAngles = SCNVector3(0, 0, Float.pi / 2)
            w.position = SCNVector3(0, 0.35, Float(zz))
            rider.addChildNode(w)
        }
        let frame = SCNBox(width: 0.05, height: 0.05, length: 1.0, chamferRadius: 0.02); frame.materials = [mat(.orange)]
        let f = SCNNode(geometry: frame); f.position = SCNVector3(0, 0.62, 0); rider.addChildNode(f)
        let body = SCNCapsule(capRadius: 0.17, height: 0.85); body.materials = [mat(UIColor(red: 0.95, green: 0.45, blue: 0.1, alpha: 1))]
        let b = SCNNode(geometry: body); b.position = SCNVector3(0, 1.15, -0.05); b.eulerAngles = SCNVector3(-1.0, 0, 0); rider.addChildNode(b)
        let head = SCNSphere(radius: 0.13); head.materials = [mat(UIColor(red: 0.95, green: 0.95, blue: 0.95, alpha: 1))]
        let hn = SCNNode(geometry: head); hn.position = SCNVector3(0, 1.42, 0.38); rider.addChildNode(hn)
        let legG = SCNCapsule(capRadius: 0.07, height: 0.8); legG.materials = [mat(.black)]
        for xx in [-0.12, 0.12] {
            let leg = SCNNode(geometry: legG); leg.position = SCNVector3(Float(xx), 0.8, -0.05); leg.eulerAngles = SCNVector3(0.35, 0, 0)
            rider.addChildNode(leg)
        }
    }

    /// Place le cycliste et la caméra. head = cap (rad), direction (sin h, cos h) dans le plan (x, z).
    func place(x: Double, y: Double, z: Double, head: Double, grade: Double) {
        let dx = Float(sin(head)), dz = Float(cos(head))
        let px = Float(x), py = Float(y) + 0.25, pz = Float(z)
        rider.position = SCNVector3(px, py, pz)
        rider.eulerAngles = SCNVector3(Float(-atan(grade)), Float(head), 0)
        let target: SCNVector3
        switch cameraMode {
        case 1:
            camera.position = SCNVector3(px + dz * 6, py + 1.6, pz - dx * 6)
            target = SCNVector3(px, py + 1.0, pz)
        case 2:
            camera.position = SCNVector3(px - dx * 35, py + 28, pz - dz * 35)
            target = SCNVector3(px + dx * 30, py, pz + dz * 30)
        default:
            camera.position = SCNVector3(px - dx * 6.5, py + 2.6, pz - dz * 6.5)
            target = SCNVector3(px + dx * 14, py + 1.0, pz + dz * 14)
        }
        // la caméra ne doit jamais entrer dans le relief (vue drone ou de côté dans une montée)
        if let t = terrain, let g = t.heightAt(Double(camera.position.x), Double(camera.position.z)) {
            let minY = Float(g) + (cameraMode == 2 ? 8 : 1.5)
            if camera.position.y < minY { camera.position.y = minY }
        }
        camera.look(at: target, up: SCNVector3(0, 1, 0), localFront: SCNVector3(0, 0, -1))
    }
}
