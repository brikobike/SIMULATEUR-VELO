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

    private func mesh(nx: Int, nz: Int, pos: (Int, Int) -> (Float, Float, Float), col: (Int, Int) -> (UInt8, UInt8, UInt8)) -> SCNGeometry {
        var v = [SCNVector3](), nrm = [SCNVector3](), cols = [Float]()
        v.reserveCapacity(nx * nz); nrm.reserveCapacity(nx * nz); cols.reserveCapacity(nx * nz * 4)
        var P = [(Float, Float, Float)](); P.reserveCapacity(nx * nz)
        for j in 0..<nz { for i in 0..<nx { P.append(pos(i, j)) } }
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
                cols.append(L[Int(q.0)]); cols.append(L[Int(q.1)]); cols.append(L[Int(q.2)]); cols.append(1)
            }
        }
        var idx = [UInt32](); idx.reserveCapacity((nx - 1) * (nz - 1) * 6)
        for j in 0..<(nz - 1) {
            for i in 0..<(nx - 1) {
                let a = UInt32(j * nx + i), b = a + 1, c = a + UInt32(nx), d = c + 1
                idx += [a, c, b, b, c, d]
            }
        }
        let colData = cols.withUnsafeBufferPointer { Data(buffer: $0) }
        let colSrc = SCNGeometrySource(data: colData, semantic: .color, vectorCount: nx * nz, usesFloatComponents: true,
                                       componentsPerVector: 4, bytesPerComponent: 4, dataOffset: 0, dataStride: 16)
        let g = SCNGeometry(sources: [SCNGeometrySource(vertices: v), SCNGeometrySource(normals: nrm), colSrc],
                            elements: [SCNGeometryElement(indices: idx, primitiveType: .triangles)])
        let m = SCNMaterial()
        m.lightingModel = .lambert
        m.diffuse.contents = UIColor.white
        m.isDoubleSided = false
        g.materials = [m]
        return g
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
                let g = mesh(nx: nxB, nz: nzB, pos: { i, j in
                    let (x, z) = self.fromD(c.x0 + Double(ii + i) * c.step, c.z0 + Double(jj + j) * c.step)
                    let h = Double(self.ch[(jj + j) * c.nx + ii + i]) / 10 - 20
                    return (Float(x), Float(h - 1.5), Float(z))
                }, col: { i, j in
                    let q = ((jj + j) * c.nx + ii + i) * 3
                    return (self.cc[q], self.cc[q + 1], self.cc[q + 2])
                })
                root.addChildNode(SCNNode(geometry: g))
                i0 += B
            }
            j0 += B
        }
        return root
    }

    /// Tuiles fines (1 km, pas de 20 m) : une géométrie par tuile.
    func fineNode() -> SCNNode {
        let root = SCNNode()
        let N = H.FN, FT = H.FT, FS = H.FS
        for k in 0..<H.ntiles {
            let ti = Double(tl[2 * k]), tj = Double(tl[2 * k + 1]), base = k * N * N
            let g = mesh(nx: N, nz: N, pos: { i, j in
                let (x, z) = self.fromD(ti * FT + Double(i) * FS, tj * FT + Double(j) * FS)
                let h = Double(self.fh[base + j * N + i]) / 10 - 20
                return (Float(x), Float(h), Float(z))
            }, col: { i, j in
                let q = (base + j * N + i) * 3
                return (self.fc[q], self.fc[q + 1], self.fc[q + 2])
            })
            root.addChildNode(SCNNode(geometry: g))
        }
        return root
    }
}
