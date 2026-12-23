// Bord de mer réel (11.68, Patrick : « moins anguleux et avec des plages où elles sont réellement »).
// Le relief IGN (un point tous les 20 m) ne dit pas où passe le rivage : la côte dessinée suivait les carrés du
// maillage. Ici, le trait de côte et les plages de la BD TOPO donnent, près de l'eau, la distance signée au rivage ;
// la hauteur du sol en découle (pente régulière, qui coupe la mer en une ligne lisse) ainsi que la couleur du sol.
export const SEA = 0.2;          // niveau du plan de mer (main.js)
const CELL = 40, BAND = 60;      // cases de l'index ; largeur (m) traitée de part et d'autre du rivage
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const key = (i, j) => i * 100003 + j;

export class Coast {
  // data : { lat0, lon0, lines: [[dx, dz, …]…], beaches: [[type, dx, dz, …]…] } en quarts de mètre ; route : parcours chargé
  // height(x, z) : relief, pour les traits de côte dont le sens est inconnu (data.free, IGN) : la terre est du côté haut
  constructor(data, route, height) {
    const D = Math.PI / 180, kD = Math.cos(data.lat0 * D) * 111320, kR = Math.cos(route.lat0 * D) * 111320;
    const px = (x) => (data.lon0 + x / kD - route.lon0) * kR, pz = (z) => z + (route.lat0 - data.lat0) * 110540;
    const dec = (a, from) => { const out = []; let x = 0, z = 0; for (let i = from; i + 1 < a.length; i += 2) { x += a[i]; z += a[i + 1]; out.push([px(x / 4), pz(z / 4)]); } return out; };
    this.S = []; this.grid = new Map(); this.memo = { x: NaN, z: NaN, r: null };
    // segments : [ax, az, bx, bz, normale du segment (vers la terre), normales moyennes aux deux bouts]
    for (const l of data.lines) {
      let p = dec(l, 0); const n = p.length - 1, N = [];
      if (data.free) {
        let v = 0, k = 0;
        for (let i = 0, w = Infinity; i < n; i++) {
          const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], L = Math.hypot(dx, dz); w += L; if (L < 1 || w < 25) continue; w = 0;
          const mx = (p[i][0] + p[i + 1][0]) / 2, mz = (p[i][1] + p[i + 1][1]) / 2, ex = dz / L * 35, ez = -dx / L * 35;
          v += Math.max(-4, Math.min(4, height(mx + ex, mz + ez) - height(mx - ex, mz - ez))); k++;
        }
        if (!k || Math.abs(v / k) < 0.25) continue;   // relief trop plat pour trancher : on garde l'ancien rivage plutôt que d'inonder la terre
        if (v < 0) p = p.reverse();
      }
      for (let i = 0; i < n; i++) { const dx = p[i + 1][0] - p[i][0], dz = p[i + 1][1] - p[i][1], L = Math.hypot(dx, dz) || 1; N.push([dz / L, -dx / L]); }
      const ring = n > 2 && Math.hypot(p[0][0] - p[n][0], p[0][1] - p[n][1]) < 0.5;
      for (let i = 0; i < n; i++) {
        const a = N[i > 0 ? i - 1 : ring ? n - 1 : 0], b = N[i < n - 1 ? i + 1 : ring ? 0 : n - 1], c = N[i];
        this.put(p[i], p[i + 1], this.S.push([...p[i], ...p[i + 1], ...c, c[0] + a[0], c[1] + a[1], c[0] + b[0], c[1] + b[1]]) - 1);
      }
    }
    this.B = data.beaches.map(b => { const p = dec(b, 1), xs = p.map(q => q[0]), zs = p.map(q => q[1]); return { k: b[0], p, box: [Math.min(...xs) - 15, Math.max(...xs) + 15, Math.min(...zs) - 15, Math.max(...zs) + 15] }; });
    this.BG = new Map();
    this.B.forEach((b, n) => { for (let i = Math.floor(b.box[0] / CELL); i <= Math.floor(b.box[1] / CELL); i++) for (let j = Math.floor(b.box[2] / CELL); j <= Math.floor(b.box[3] / CELL); j++) { const k = key(i, j), a = this.BG.get(k); a ? a.push(n) : this.BG.set(k, [n]); } });
  }
  put(a, b, n) {   // le segment est rangé dans toutes les cases à moins de BAND : une seule case à lire ensuite
    const i0 = Math.floor((Math.min(a[0], b[0]) - BAND) / CELL), i1 = Math.floor((Math.max(a[0], b[0]) + BAND) / CELL);
    const j0 = Math.floor((Math.min(a[1], b[1]) - BAND) / CELL), j1 = Math.floor((Math.max(a[1], b[1]) + BAND) / CELL);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = key(i, j), g = this.grid.get(k); g ? g.push(n) : this.grid.set(k, [n]); }
  }
  // distance au rivage : > 0 sur la terre, < 0 en mer ; null à plus de BAND
  dist(x, z) {
    const g = this.grid.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); if (!g) return null;
    let best = BAND * BAND, s = null, bt = 0;
    for (const n of g) {
      const S = this.S[n], vx = S[2] - S[0], vz = S[3] - S[1], ll = vx * vx + vz * vz;
      const t = ll ? Math.max(0, Math.min(1, ((x - S[0]) * vx + (z - S[1]) * vz) / ll)) : 0, dx = x - S[0] - vx * t, dz = z - S[1] - vz * t, d = dx * dx + dz * dz;
      if (d < best) { best = d; s = S; bt = t; }
    }
    if (!s) return null;
    const o = bt <= 0 ? 6 : bt >= 1 ? 8 : 4, ex = bt >= 1 ? s[2] : s[0] + (s[2] - s[0]) * bt, ez = bt >= 1 ? s[3] : s[1] + (s[3] - s[1]) * bt;
    return ((x - ex) * s[o] + (z - ez) * s[o + 1] >= 0 ? 1 : -1) * Math.sqrt(best);
  }
  // plage ici ? { k: 1 sable | 2 galets, w: 1 dedans → 0 à 12 m du bord }
  beach(x, z) {
    const L = this.BG.get(key(Math.floor(x / CELL), Math.floor(z / CELL))); let out = null;
    if (L) for (const n of L) {
      const b = this.B[n], p = b.p; if (x < b.box[0] || x > b.box[1] || z < b.box[2] || z > b.box[3]) continue;
      let c = false, d = 1e9;
      for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
        const [xi, zi] = p[i], [xj, zj] = p[j];
        if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
        const vx = xj - xi, vz = zj - zi, ll = vx * vx + vz * vz, t = ll ? Math.max(0, Math.min(1, ((x - xi) * vx + (z - zi) * vz) / ll)) : 0;
        d = Math.min(d, Math.hypot(x - xi - vx * t, z - zi - vz * t));
      }
      const w = c ? 1 : 1 - smooth(0, 12, d); if (w > 0 && (!out || w > out.w)) out = { k: b.k, w };
    }
    return out;
  }
  // hauteur du sol corrigée près du rivage ; null si le rivage est loin. { h, d, k, w }
  shape(x, z, h) {
    const d = this.dist(x, z); if (d === null) return null;
    const b = this.beach(x, z), w = b ? b.w : 0;
    if (d < 0) return { h: SEA - Math.min(9, -d * (0.45 - 0.3 * w)), d, k: b ? b.k : 0, w };
    const land = Math.max(h, SEA + Math.min(1.3, d * 0.3));                        // le relief à 20 m descend parfois sous l'eau à terre
    const rock = SEA + d * 0.45 + (land - SEA - d * 0.45) * smooth(2, 16, d);      // rive rocheuse : talus court puis vrai relief
    const sand = SEA + Math.min(d * 0.075, 2.2);                                   // plage : pente douce
    return { h: rock + (Math.min(sand, rock) - rock) * w, d, k: b ? b.k : 0, w };
  }
}
