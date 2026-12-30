// Photo aérienne IGN fine (tuiles WebP de 480 m à 2 m/pixel) près de la route, comme src/ortho.js de la page.
// Fichier Resources/ortho.bin (= window.ORTHO_B64 de data-ortho.js) :
//   u32 longueur de l'en-tête, en-tête JSON {lat0, lon0, OT, PX, n}, n × (i16 x, i16 z), n × u32 longueur, puis les WebP.
// Chaque tuile a sa géométrie (mêmes points que la grille fine du relief). Seules les tuiles proches de la caméra
// reçoivent leur photo (décodée en tâche de fond) ; les autres gardent les couleurs du relief, pour ménager la mémoire.
import Foundation
import SceneKit
import ImageIO
import UIKit

final class OrthoStore {
    struct Header: Decodable { let lat0: Double, lon0: Double, OT: Int, PX: Int, n: Int }
    final class Tile {
        let key: Int, ox: Int, oz: Int, off: Int, len: Int
        var node: SCNNode? = nil
        var colored: SCNGeometry? = nil, textured: SCNGeometry? = nil
        var loading = false, shown = false, bad = false
        init(key: Int, ox: Int, oz: Int, off: Int, len: Int) { self.key = key; self.ox = ox; self.oz = oz; self.off = off; self.len = len }
    }

    let H: Header
    private let data: Data
    private var tiles: [Int: Tile] = [:]
    private var usable = Set<Int>()
    private let queue = DispatchQueue(label: "ortho", qos: .userInitiated)
    private var lastUpdate = Date.distantPast
    private weak var terrain: TerrainData?
    /// rayon (m) autour de la caméra où la photo est affichée ; au-delà de `dropR`, elle est libérée
    var showR = 2600.0, dropR = 3200.0

    init?(url: URL) {
        guard let d = try? Data(contentsOf: url, options: .mappedIfSafe), d.count > 8 else { return nil }
        data = d
        let hl = Int(d.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 0, as: UInt32.self) })
        guard let h = try? JSONDecoder().decode(Header.self, from: d.subdata(in: 4..<(4 + hl))) else { return nil }
        H = h
        var o = 4 + hl
        var idx = [Int16](repeating: 0, count: h.n * 2), lens = [UInt32](repeating: 0, count: h.n)
        d.withUnsafeBytes { raw in
            idx.withUnsafeMutableBytes { _ = memcpy($0.baseAddress!, raw.baseAddress!.advanced(by: o), h.n * 4) }
            lens.withUnsafeMutableBytes { _ = memcpy($0.baseAddress!, raw.baseAddress!.advanced(by: o + h.n * 4), h.n * 4) }
        }
        o += h.n * 8
        for k in 0..<h.n {
            let ox = Int(idx[2 * k]), oz = Int(idx[2 * k + 1]), key = ox * 65536 + oz
            tiles[key] = Tile(key: key, ox: ox, oz: oz, off: o, len: Int(lens[k]))
            o += Int(lens[k])
        }
    }

    /// même repère que le décor ?
    func matches(_ t: TerrainData) -> Bool { abs(t.H.lat0 - H.lat0) < 1e-6 && abs(t.H.lon0 - H.lon0) < 1e-6 }

    /// le point (repère du décor) est-il couvert par une tuile de photo utilisable ?
    func covers(_ x: Double, _ z: Double) -> Bool {
        usable.contains(Int(floor(x / Double(H.OT))) * 65536 + Int(floor(z / Double(H.OT))))
    }

    /// Géométries de toutes les tuiles (avant fineNode, qui retire les carrés couverts).
    func build(_ t: TerrainData) -> SCNNode {
        terrain = t
        let root = SCNNode()
        for tile in tiles.values {
            guard let g = t.orthoParts(ox: tile.ox, oz: tile.oz, OT: H.OT) else { continue }
            tile.colored = g.colored; tile.textured = g.textured
            let n = SCNNode(geometry: g.colored); tile.node = n
            root.addChildNode(n); usable.insert(tile.key)
        }
        NSLog("BRIKO photo aérienne : %d tuiles sur %d", usable.count, tiles.count)
        return root
    }

    /// À appeler souvent (fil de rendu) avec la position de la caméra dans le repère du décor.
    func update(x: Double, z: Double) {
        let now = Date()
        guard now.timeIntervalSince(lastUpdate) > 0.4 else { return }
        lastUpdate = now
        DispatchQueue.main.async { self.refresh(x: x, z: z) }
    }
    private func refresh(x: Double, z: Double) {
        let OT = Double(H.OT)
        var want: [(Double, Tile)] = []
        for k in usable {
            guard let t = tiles[k] else { continue }
            let cx = (Double(t.ox) + 0.5) * OT - x, cz = (Double(t.oz) + 0.5) * OT - z
            let d = (cx * cx + cz * cz).squareRoot()
            if d < showR { if !t.shown && !t.loading && !t.bad { want.append((d, t)) } }
            else if d > dropR, t.shown { hide(t) }
        }
        // les plus proches d'abord, 4 décodages à la fois au plus
        for (_, t) in want.sorted(by: { $0.0 < $1.0 }).prefix(4) { load(t) }
    }

    private func hide(_ t: Tile) {
        t.shown = false
        if let tex = t.textured { tex.materials = [] }
        t.node?.geometry = t.colored
    }

    private func load(_ t: Tile) {
        t.loading = true
        let bytes = data.subdata(in: t.off..<(t.off + t.len))
        let OT = Double(H.OT), x0 = Double(t.ox) * OT, z0 = Double(t.oz) * OT
        let ter = terrain, road = ter?.road
        queue.async { [weak self] in
            // abords de la route : la chaussée de la photo ne tombe pas exactement sous la nôtre et la photo y est
            // étirée (terrain aplani) → couleur de bas-côté, comme la page
            let near: ((Double, Double) -> Float)? = (road != nil && ter != nil) ? { u, v in
                let (rx, rz) = ter!.fromD(x0 + u * OT, z0 + v * OT)
                guard let nr = road!.nearest(Float(rx), Float(rz)) else { return 0 }
                return 1 - smoothstep(5, 13, nr.0)
            } : nil
            let img = OrthoStore.decode(bytes, near: near)
            DispatchQueue.main.async {
                t.loading = false
                guard let img = img, let g = t.textured else { t.bad = true; return }
                guard self != nil else { return }
                let m = SCNMaterial()
                m.lightingModel = .lambert
                m.diffuse.contents = img
                m.diffuse.mipFilter = .linear; m.diffuse.minificationFilter = .linear; m.diffuse.magnificationFilter = .linear
                m.diffuse.maxAnisotropy = 16
                m.diffuse.wrapS = .clamp; m.diffuse.wrapT = .clamp
                g.materials = [m]
                t.node?.geometry = g; t.shown = true
            }
        }
    }

    /// WebP → image corrigée : voile retiré comme la page (3 % les plus sombres par couleur, blanc commun à 98,5 %),
    /// un peu plus de contraste et de couleur.
    static func decode(_ d: Data, near: ((Double, Double) -> Float)? = nil) -> CGImage? {
        guard let src = CGImageSourceCreateWithData(d as CFData, nil), let im = CGImageSourceCreateImageAtIndex(src, 0, nil) else { return nil }
        let w = im.width, h = im.height
        let px = UnsafeMutablePointer<UInt8>.allocate(capacity: w * h * 4)
        defer { px.deallocate() }
        let cs = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(data: px, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4, space: cs,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else { return nil }
        ctx.draw(im, in: CGRect(x: 0, y: 0, width: w, height: h))
        let n = w * h
        var hist = [[Int]](repeating: [Int](repeating: 0, count: 256), count: 3)
        for i in 0..<n { for k in 0..<3 { hist[k][Int(px[i * 4 + k])] += 1 } }
        func pc(_ hh: [Int], _ f: Double) -> Int { var t = 0, v = 0; while v < 255 { t += hh[v]; if Double(t) >= Double(n) * f { break }; v += 1 }; return v }
        let lo = (0..<3).map { Float(min(70, pc(hist[$0], 0.03))) }
        let hi = Float(max(120, (0..<3).map { pc(hist[$0], 0.985) }.max() ?? 255))
        var lut = [[UInt8]](repeating: [UInt8](repeating: 0, count: 256), count: 3)
        for k in 0..<3 { for v in 0..<256 {
            let c = max(0, min(1, (Float(v) - lo[k]) / (hi - lo[k]))) * 235 / 255
            lut[k][v] = UInt8(max(0, min(255, powf(c, 0.95) * 255)))
        } }
        for i in 0..<n {
            let r = Float(lut[0][Int(px[i * 4])]), g = Float(lut[1][Int(px[i * 4 + 1])]), b = Float(lut[2][Int(px[i * 4 + 2])])
            let l = (r + g + b) / 3, s: Float = 1.12   // couleurs un peu plus vives
            var cr = l + (r - l) * s, cg = l + (g - l) * s, cb = l + (b - l) * s
            if let f = near {
                let wt = f((Double(i % w) + 0.5) / Double(w), (Double(i / w) + 0.5) / Double(h))
                if wt > 0 {   // bas-côté 0x7b8a4a, un peu du grain de la photo gardé
                    let k = (l - 110) * 0.25
                    cr += (123 + k - cr) * wt; cg += (138 + k - cg) * wt; cb += (74 + k - cb) * wt
                }
            }
            px[i * 4] = UInt8(max(0, min(255, cr)))
            px[i * 4 + 1] = UInt8(max(0, min(255, cg)))
            px[i * 4 + 2] = UInt8(max(0, min(255, cb)))
            px[i * 4 + 3] = 255   // opaque : sinon les réductions (mipmaps) deviennent noires au loin
        }
        return ctx.makeImage()
    }
}
