// Lecture du décor réel (même format que terrain.bin de la page web / section « terrain » des packs)
// et construction des maillages SceneKit : grille grossière (100 m) + tuiles fines (20 m) le long du parcours.
import Foundation
import Compression
import SceneKit

func gunzip(_ d: Data) -> Data? {
    guard d.count > 18, d[0] == 0x1f, d[1] == 0x8b else { return nil }
    let flg = d[3]
    var i = 10
    if flg & 4 != 0 { i += 2 + (Int(d[10]) | Int(d[11]) << 8) }
    if flg & 8 != 0 { while d[i] != 0 { i += 1 }; i += 1 }
    if flg & 16 != 0 { while d[i] != 0 { i += 1 }; i += 1 }
    if flg & 2 != 0 { i += 2 }
    let n = d.count
    let isize = Int(d[n - 4]) | Int(d[n - 3]) << 8 | Int(d[n - 2]) << 16 | Int(d[n - 1]) << 24
    let out = UnsafeMutablePointer<UInt8>.allocate(capacity: max(isize, 1))
    let got = d.withUnsafeBytes { (raw: UnsafeRawBufferPointer) -> Int in
        let src = raw.baseAddress!.advanced(by: i).assumingMemoryBound(to: UInt8.self)
        return compression_decode_buffer(out, isize, src, n - i - 8, nil, COMPRESSION_ZLIB)
    }
    guard got > 0 else { out.deallocate(); return nil }
    return Data(bytesNoCopy: out, count: got, deallocator: .custom({ p, _ in p.deallocate() }))
}

/// Index des points du parcours (cases de 50 m) : distance à la route pour aplanir le terrain sous la chaussée.
struct RoadIndex {
    let cell: Float = 50
    var grid: [Int: [Int32]] = [:]
    let x: [Float], z: [Float], e: [Float]
    init(_ r: Route) {
        x = r.x; z = r.z; e = r.e
        for i in Swift.stride(from: 0, to: r.n, by: 2) {
            grid[key(Int(floorf(r.x[i] / cell)), Int(floorf(r.z[i] / cell))), default: []].append(Int32(i))
        }
    }
    @inline(__always) func key(_ i: Int, _ j: Int) -> Int { (i + 100000) * 200003 + (j + 100000) }
    /// (distance m, altitude de la route) du point le plus proche, ou nil au-delà de ~50 m
    func nearest(_ px: Float, _ pz: Float) -> (Float, Float)? {
        let ci = Int(floorf(px / cell)), cj = Int(floorf(pz / cell))
        var best: Float = .greatestFiniteMagnitude, be: Float = 0
        for a in -1...1 { for b in -1...1 {
            guard let l = grid[key(ci + a, cj + b)] else { continue }
            for k in l { let i = Int(k); let dx = x[i] - px, dz = z[i] - pz, d2 = dx * dx + dz * dz; if d2 < best { best = d2; be = e[i] } }
        } }
        return best == .greatestFiniteMagnitude ? nil : (sqrtf(best), be)
    }
}

@inline(__always) func smoothstep(_ a: Float, _ b: Float, _ x: Float) -> Float {
    let t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)
}

/// Corrige le voile bleuté de la photo aérienne (mêmes réglages que dehaze() de terrain.js), couleurs linéaires.
@inline(__always) func dehaze(_ r0: Float, _ g0: Float, _ b0: Float) -> (Float, Float, Float) {
    var r = max(0, r0 - 0.012) * 1.75, g = max(0, g0 - 0.013) * 1.8, b = max(0, b0 - 0.024) * 1.55
    let l = r * 0.3 + g * 0.55 + b * 0.15
    r = max(0, l + (r - l) * 1.7); g = max(0, l + (g - l) * 1.7); b = max(0, l + (b - l) * 1.7)
    return (r * 1.3 / (1 + r * 1.1), g * 1.3 / (1 + g * 1.1), b * 1.3 / (1 + b * 1.1))
}

final class TerrainData {
    struct Coarse: Decodable { let x0: Double, z0: Double, nx: Int, nz: Int, step: Double }
    struct Header: Decodable { let lat0: Double, lon0: Double, FT: Double, FS: Double, FN: Int, ntiles: Int, coarse: Coarse, nb: Int }

    let H: Header
    var tl: [Int16] = [], fh: [UInt16] = [], fc: [UInt8] = [], fv: [UInt8] = [], ch: [UInt16] = [], cc: [UInt8] = []
    var tileIdx: [Int: Int] = [:]
    // passage repère du décor <-> repère du parcours
    var ax = 1.0, bx = 0.0, bz = 0.0

    init?(gz: Data) {
        guard let buf = gunzip(gz) else { print("décor : gzip illisible"); return nil }
        let hl = Int(buf.withUnsafeBytes { $0.loadUnaligned(fromByteOffset: 0, as: UInt32.self) })
        guard let h = try? JSONDecoder().decode(Header.self, from: buf.subdata(in: 4..<(4 + hl))) else { print("décor : en-tête illisible"); return nil }
        H = h
        var o = 4 + hl
        func take<T>(_ t: T.Type, _ n: Int) -> [T] {
            let bytes = n * MemoryLayout<T>.size
            let start = o
            let a = [T](unsafeUninitializedCapacity: n) { p, count in
                if n > 0, let dst = p.baseAddress {
                    buf.withUnsafeBytes { raw in _ = memcpy(dst, raw.baseAddress!.advanced(by: start), bytes) }
                }
                count = n
            }
            o += bytes; o += (4 - o % 4) % 4
            return a
        }
        let nt = h.ntiles, FN = h.FN, c = h.coarse
        tl = take(Int16.self, nt * 2)
        fh = take(UInt16.self, nt * FN * FN)
        fc = take(UInt8.self, nt * FN * FN * 3)
        fv = take(UInt8.self, nt * FN * FN)
        ch = take(UInt16.self, c.nx * c.nz)
        cc = take(UInt8.self, c.nx * c.nz * 3)
        for k in 0..<nt { tileIdx[Int(tl[2 * k]) * 65536 + Int(tl[2 * k + 1])] = k }
    }

    func bind(lat0: Double, lon0: Double) {
        let kz = 110540.0
        let kxR = cos(lat0 * .pi / 180) * 111320, kxD = cos(H.lat0 * .pi / 180) * 111320
        ax = kxD / kxR; bx = (lon0 - H.lon0) * kxD; bz = -(lat0 - H.lat0) * kz
    }
    @inline(__always) func fromD(_ x: Double, _ z: Double) -> (Double, Double) { ((x - bx) / ax, z - bz) }
    @inline(__always) func toD(_ x: Double, _ z: Double) -> (Double, Double) { (x * ax + bx, z + bz) }

    // ---------- maillages ----------
    private static let lin: [Float] = (0..<256).map { i in
        let c = Float(i) / 255
        return c <= 0.04045 ? c / 12.92 : powf((c + 0.055) / 1.055, 2.4)
    }

    var road: RoadIndex?
    private static let verge: (Float, Float, Float) = (0.198, 0.254, 0.063)   // 0x7b8a4a en linéaire

    struct Parts { let v: SCNGeometrySource, n: SCNGeometrySource, c: SCNGeometrySource, uv: SCNGeometrySource?, e: SCNGeometryElement? }

    private func mesh(nx: Int, nz: Int, drop: Float = 0, pos: (Int, Int) -> (Float, Float, Float), col: (Int, Int) -> (UInt8, UInt8, UInt8),
                      skip: ((Int, Int) -> Bool)? = nil, flatten: Bool = true) -> SCNGeometry? {
        let p = meshParts(nx: nx, nz: nz, drop: drop, pos: pos, col: col, skip: skip, flatten: flatten)
        guard let e = p.e else { return nil }
        let g = SCNGeometry(sources: [p.v, p.n, p.c], elements: [e])
        let m = SCNMaterial()
        m.lightingModel = .lambert
        m.diffuse.contents = UIColor.white
        m.isDoubleSided = false
        g.materials = [m]
        return g
    }

    func meshParts(nx: Int, nz: Int, drop: Float = 0, pos: (Int, Int) -> (Float, Float, Float), col: (Int, Int) -> (UInt8, UInt8, UInt8),
                   skip: ((Int, Int) -> Bool)? = nil, uv: Bool = false, flatten: Bool = true) -> Parts {
        var v = [SCNVector3](), nrm = [SCNVector3](), cols = [Float]()
        v.reserveCapacity(nx * nz); nrm.reserveCapacity(nx * nz); cols.reserveCapacity(nx * nz * 4)
        var P = [(Float, Float, Float)](); P.reserveCapacity(nx * nz)
        var D = [Float](); D.reserveCapacity(nx * nz)
        for j in 0..<nz { for i in 0..<nx {
            var p = pos(i, j); var dist: Float = 999
            // terrain aplani sous la route (comme la page : altitude de la route - 0,45 m jusqu'à 5,5 m, fondu jusqu'à 45 m)
            if flatten, let rd = road, let nr = rd.nearest(p.0, p.2) {
                let d = nr.0, re = nr.1
                dist = d
                let nearE = re - 0.45 - drop, t = smoothstep(5.5, 45, d)
                p.1 = nearE + (p.1 - nearE) * t
            }
            P.append(p); D.append(dist)
        } }
        let L = TerrainData.lin
        for j in 0..<nz {
            for i in 0..<nx {
                let p = P[j * nx + i]
                v.append(SCNVector3(p.0, p.1, p.2))
                let a = P[j * nx + max(0, i - 1)], b = P[j * nx + min(nx - 1, i + 1)]
                let c = P[max(0, j - 1) * nx + i], d = P[min(nz - 1, j + 1) * nx + i]
                // normale = (b - a) x (d - c) retournée vers le haut
                let ux = b.0 - a.0, uy = b.1 - a.1, uz = b.2 - a.2
                let wx = d.0 - c.0, wy = d.1 - c.1, wz = d.2 - c.2
                var nx_ = uy * wz - uz * wy, ny_ = uz * wx - ux * wz, nz_ = ux * wy - uy * wx
                if ny_ < 0 { nx_ = -nx_; ny_ = -ny_; nz_ = -nz_ }
                let l = max(1e-6, sqrtf(nx_ * nx_ + ny_ * ny_ + nz_ * nz_))
                nrm.append(SCNVector3(nx_ / l, ny_ / l, nz_ / l))
                let q = col(i, j)
                let hz = dehaze(L[Int(q.0)], L[Int(q.1)], L[Int(q.2)])
                var cr = hz.0, cg = hz.1, cb = hz.2
                if D[j * nx + i] < 9 {
                    let k: Float = 0.35, V = TerrainData.verge
                    cr += (V.0 - cr) * k
                    cg += (V.1 - cg) * k
                    cb += (V.2 - cb) * k
                }
                cols.append(cr); cols.append(cg); cols.append(cb); cols.append(1)
            }
        }
        var idx = [UInt32](); idx.reserveCapacity((nx - 1) * (nz - 1) * 6)
        for j in 0..<(nz - 1) {
            for i in 0..<(nx - 1) {
                if let sk = skip, sk(i, j) { continue }
                let a = UInt32(j * nx + i), b = a + 1, c = a + UInt32(nx), d = c + 1
                idx += [a, c, b, b, c, d]
            }
        }
        let colData = cols.withUnsafeBufferPointer { Data(buffer: $0) }
        let colSrc = SCNGeometrySource(data: colData, semantic: .color, vectorCount: nx * nz, usesFloatComponents: true,
                                       componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0, dataStride: 16)
        var uvSrc: SCNGeometrySource? = nil
        if uv {
            var t = [CGPoint](); t.reserveCapacity(nx * nz)
            for j in 0..<nz { for i in 0..<nx { t.append(CGPoint(x: Double(i) / Double(nx - 1), y: Double(j) / Double(nz - 1))) } }
            uvSrc = SCNGeometrySource(textureCoordinates: t)
        }
        return Parts(v: SCNGeometrySource(vertices: v), n: SCNGeometrySource(normals: nrm), c: colSrc, uv: uvSrc,
                     e: idx.isEmpty ? nil : SCNGeometryElement(indices: idx, primitiveType: .triangles))
    }

    /// Grille grossière (100 m), un peu abaissée pour passer sous les tuiles fines.
    func coarseNode() -> SCNNode {
        let c = H.coarse
        // découpe en blocs de 128 x 128 points pour que SceneKit écarte ce qui est hors champ
        let root = SCNNode()
        let B = 128
        var j0 = 0
        while j0 < c.nz - 1 {
            var i0 = 0
            let nzB = min(B + 1, c.nz - j0)
            while i0 < c.nx - 1 {
                let nxB = min(B + 1, c.nx - i0)
                let ii = i0, jj = j0
                if let g = mesh(nx: nxB, nz: nzB, drop: 1.5, pos: { i, j in
                    let (x, z) = self.fromD(c.x0 + Double(ii + i) * c.step, c.z0 + Double(jj + j) * c.step)
                    var h = Double(self.ch[(jj + j) * c.nx + ii + i]) / 10 - 20
                    // sous les tuiles fines : point grossier sous le plus bas point fin à ±100 m (sinon il perce le relief fin)
                    let dx = c.x0 + Double(ii + i) * c.step, dz = c.z0 + Double(jj + j) * c.step
                    let gx = Int((dx / Double(self.H.FS)).rounded()), gz = Int((dz / Double(self.H.FS)).rounded())
                    let r = Int((c.step / Double(self.H.FS)).rounded())
                    var lo = Double.infinity
                    for b in -r...r { for a in -r...r { if let q = self.fineIndex(gx + a, gz + b) { lo = min(lo, Double(self.fh[q]) / 10 - 20) } } }
                    if lo.isFinite { h = min(h, lo - 1.5) }
                    return (Float(x), Float(h - 1.5), Float(z))
                }, col: { i, j in
                    let q = ((jj + j) * c.nx + ii + i) * 3
                    return (self.cc[q], self.cc[q + 1], self.cc[q + 2])
                }, flatten: false) { root.addChildNode(SCNNode(geometry: g)) }
                i0 += B
            }
            j0 += B
        }
        return root
    }

    /// Tuiles fines (1 km, pas de 20 m) : une géométrie par tuile. Les carrés couverts par une photo aérienne
    /// (`ortho`) sont retirés : la photo a sa propre géométrie, posée exactement sur les mêmes points.
    func fineNode(ortho: OrthoStore? = nil) -> SCNNode {
        let root = SCNNode()
        let N = H.FN, FT = H.FT, FS = H.FS
        for k in 0..<H.ntiles {
            let ti = Double(tl[2 * k]), tj = Double(tl[2 * k + 1]), base = k * N * N
            let skip: ((Int, Int) -> Bool)? = ortho.map { o in { i, j in
                o.covers(ti * FT + (Double(i) + 0.5) * FS, tj * FT + (Double(j) + 0.5) * FS) } }
            if let g = mesh(nx: N, nz: N, pos: { i, j in
                let (x, z) = self.fromD(ti * FT + Double(i) * FS, tj * FT + Double(j) * FS)
                let h = Double(self.fh[base + j * N + i]) / 10 - 20
                return (Float(x), Float(h), Float(z))
            }, col: { i, j in
                let q = (base + j * N + i) * 3
                return (self.fc[q], self.fc[q + 1], self.fc[q + 2])
            }, skip: skip) { root.addChildNode(SCNNode(geometry: g)) }
        }
        return root
    }

    /// Altitude du relief (grille fine, sinon grille grossière) en un point du repère du parcours.
    func heightAt(_ rx: Double, _ rz: Double) -> Double? {
        let (x, z) = toD(rx, rz)
        let FS = H.FS, gx = x / FS, gz = z / FS, ix = Int(floor(gx)), iz = Int(floor(gz))
        if let a = fineIndex(ix, iz), let b = fineIndex(ix + 1, iz), let c = fineIndex(ix, iz + 1), let d = fineIndex(ix + 1, iz + 1) {
            let fx = gx - Double(ix), fz = gz - Double(iz)
            func h(_ q: Int) -> Double { Double(fh[q]) / 10 - 20 }
            return (h(a) * (1 - fx) + h(b) * fx) * (1 - fz) + (h(c) * (1 - fx) + h(d) * fx) * fz
        }
        let C = H.coarse, ci = Int(((x - C.x0) / C.step).rounded()), cj = Int(((z - C.z0) / C.step).rounded())
        guard ci >= 0, cj >= 0, ci < C.nx, cj < C.nz else { return nil }
        return Double(ch[cj * C.nx + ci]) / 10 - 20
    }

    /// Point de la grille fine (multiples de 20 m, repère du décor) : index (tuile, point) ou nil hors tuiles.
    func fineIndex(_ gx: Int, _ gz: Int) -> Int? {
        let N = H.FN, per = N - 1   // 50 pas de 20 m par tuile
        var ti = Int(floor(Double(gx) / Double(per))), tj = Int(floor(Double(gz) / Double(per)))
        var i = gx - ti * per, j = gz - tj * per
        if let k = tileIdx[ti * 65536 + tj] { return k * N * N + j * N + i }
        // bord commun : le point existe aussi dans la tuile voisine (i = 50)
        if i == 0, let k = tileIdx[(ti - 1) * 65536 + tj] { ti -= 1; i = per; return k * N * N + j * N + i }
        if j == 0, let k = tileIdx[ti * 65536 + tj - 1] { tj -= 1; j = per; return k * N * N + j * N + i }
        if i == 0, j == 0, let k = tileIdx[(ti - 1) * 65536 + tj - 1] { return k * N * N + per * N + per }
        return nil
    }

    /// Géométrie d'une tuile de photo (480 m, 25 x 25 points de la grille fine) : avec couleurs (en attendant la photo)
    /// et sans couleurs, avec coordonnées de texture (photo chargée).
    func orthoParts(ox: Int, oz: Int, OT: Int) -> (colored: SCNGeometry, textured: SCNGeometry)? {
        let FS = Int(H.FS), n = OT / FS + 1, gx0 = ox * OT / FS, gz0 = oz * OT / FS
        // points absents (bord des tuiles fines) : altitude de la grille grossière, et carrés qui les touchent non dessinés
        var ids = [Int](); ids.reserveCapacity(n * n)
        // tuile entière seulement (les tuiles partielles faisaient apparaître des plaques au bord du relief fin)
        for j in 0..<n { for i in 0..<n { guard let q = fineIndex(gx0 + i, gz0 + j) else { return nil }; ids.append(q) } }
        let p0 = meshParts(nx: n, nz: n, pos: { i, j in
            let (x, z) = self.fromD(Double((gx0 + i) * FS), Double((gz0 + j) * FS))
            let q = ids[j * n + i]
            let h = q >= 0 ? Double(self.fh[q]) / 10 - 20 : (self.heightAt(x, z) ?? 0)
            return (Float(x), Float(h), Float(z))
        }, col: { i, j in
            let q = ids[j * n + i]
            return q >= 0 ? (self.fc[q * 3], self.fc[q * 3 + 1], self.fc[q * 3 + 2]) : (120, 130, 90)
        }, skip: { i, j in ids[j * n + i] < 0 || ids[j * n + i + 1] < 0 || ids[(j + 1) * n + i] < 0 || ids[(j + 1) * n + i + 1] < 0 }, uv: true)
        guard let e = p0.e, let uv = p0.uv else { return nil }
        let a = SCNGeometry(sources: [p0.v, p0.n, p0.c], elements: [e])
        let ma = SCNMaterial(); ma.lightingModel = .lambert; ma.diffuse.contents = UIColor.white; a.materials = [ma]
        let b = SCNGeometry(sources: [p0.v, p0.n, uv], elements: [e])
        return (a, b)
    }
}
