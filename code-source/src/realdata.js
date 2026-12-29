// Décor réel pré-calculé (IGN Géoplateforme) : relief RGE ALTI, couleurs BD ORTHO,
// végétation et bâtiments BD TOPO. Le fichier data.js définit window.TERRAIN_B64
// (binaire gzip en base64) ; voir tools/prep/build.py pour le format.
import * as THREE from 'three';

async function gunzip(b64) {
  const bin = atob(b64), n = bin.length, u8 = new Uint8Array(n);
  for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return gunzipBytes(u8);
}
async function gunzipBytes(u8) {
  const ds = new Blob([u8]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(ds).arrayBuffer();
}

export async function loadRealData(gzBytes) {
  let buf;
  if (gzBytes) buf = await gunzipBytes(gzBytes);
  else { const b64 = window.TERRAIN_B64; if (!b64) return null; buf = await gunzip(b64); window.TERRAIN_B64 = null; }
  const dv = new DataView(buf);
  const hl = dv.getUint32(0, true);
  const H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, hl)));
  let o = 4 + hl;
  const take = (Ctor, n) => { const a = new Ctor(buf, o, n); o += a.byteLength; o += (4 - o % 4) % 4; return a; };
  const nt = H.ntiles, FN = H.FN, c = H.coarse;
  const d = { H };
  d.tl = take(Int16Array, nt * 2);
  d.fh = take(Uint16Array, nt * FN * FN);
  d.fc = take(Uint8Array, nt * FN * FN * 3);
  d.fv = take(Uint8Array, nt * FN * FN);
  d.ch = take(Uint16Array, c.nx * c.nz);
  d.cc = take(Uint8Array, c.nx * c.nz * 3);
  d.bn = take(Uint16Array, H.nb);
  d.bh = take(Uint8Array, H.nb);
  d.bu = take(Uint8Array, H.nb);
  let tot = 0; for (let i = 0; i < H.nb; i++) tot += d.bn[i];
  d.bxy = take(Float32Array, tot * 2);
  return new RealData(d);
}

// conversion sRGB -> linéaire (table)
const LIN = new Float32Array(256);
for (let i = 0; i < 256; i++) { const c = i / 255; LIN[i] = c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

export class RealData {
  constructor(d) {
    Object.assign(this, d);
    const H = d.H;
    this.FT = H.FT; this.FS = H.FS; this.FN = H.FN; this.c = H.coarse;
    this.tileIdx = new Map();
    for (let k = 0; k < H.ntiles; k++) this.tileIdx.set(d.tl[2 * k] * 65536 + d.tl[2 * k + 1], k);
    this.bstart = new Uint32Array(H.nb + 1);
    for (let i = 0; i < H.nb; i++) this.bstart[i + 1] = this.bstart[i] + d.bn[i];
    this.ax = 1; this.bx = 0; this.bz = 0;
  }
  // Rattache les données au repère local d'un parcours (lat0/lon0 du parcours)
  bind(route) {
    const H = this.H, kz = 110540;
    const kxR = Math.cos(route.lat0 * Math.PI / 180) * 111320, kxD = Math.cos(H.lat0 * Math.PI / 180) * 111320;
    this.ax = kxD / kxR; this.bx = (route.lon0 - H.lon0) * kxD; this.bz = -(route.lat0 - H.lat0) * kz;
    // couverture : le parcours doit être dans la zone (au moins 80 % des points dans la grille grossière)
    let inside = 0, fine = 0;
    for (let i = 0; i < route.n; i += 50) {
      const [x, z] = this.toD(route.x[i], route.z[i]);
      if (this.inCoarse(x, z)) inside++;
      if (this.tileOf(x, z) >= 0) fine++;
    }
    const tot = Math.ceil(route.n / 50);
    this.coverage = fine / tot;
    // bâtiments : regroupés par case de 160 m dans le repère du parcours
    this.bcell = new Map();
    for (let b = 0; b < H.nb; b++) {
      const s = this.bstart[b], n = this.bn[b];
      let cx = 0, cz = 0;
      for (let k = 0; k < n; k++) { cx += this.bxy[2 * (s + k)]; cz += this.bxy[2 * (s + k) + 1]; }
      const [x, z] = this.fromD(cx / n, cz / n);
      const key = Math.floor(x / 160) + ',' + Math.floor(z / 160);
      let a = this.bcell.get(key); if (!a) this.bcell.set(key, a = []);
      a.push(b);
    }
    return inside / tot > 0.8;
  }
  toD(x, z) { return [x * this.ax + this.bx, z + this.bz]; }
  fromD(x, z) { return [(x - this.bx) / this.ax, z - this.bz]; }
  inCoarse(x, z) { const c = this.c; return x >= c.x0 && z >= c.z0 && x < c.x0 + (c.nx - 1) * c.step && z < c.z0 + (c.nz - 1) * c.step; }
  tileOf(x, z) { const k = this.tileIdx.get(Math.floor(x / this.FT) * 65536 + Math.floor(z / this.FT)); return k === undefined ? -1 : k; }

  // hauteur (m) au point (x,z) du repère du parcours ; col optionnel : THREE.Color (linéaire) ; renvoie aussi la végétation
  sample(x0, z0, col) {
    const [x, z] = this.toD(x0, z0);
    const k = this.tileOf(x, z);
    let h, i, j, fx, fz, N, base, arrH, arrC, veg = 0;
    if (k >= 0) {
      N = this.FN; const FS = this.FS;
      const u = (x - Math.floor(x / this.FT) * this.FT) / FS, v = (z - Math.floor(z / this.FT) * this.FT) / FS;
      i = Math.min(N - 2, Math.floor(u)); j = Math.min(N - 2, Math.floor(v)); fx = u - i; fz = v - j;
      base = k * N * N; arrH = this.fh; arrC = this.fc;
      veg = this.fv[base + Math.round(v) * N + Math.round(u)];
    } else {
      const c = this.c;
      const u = Math.min(c.nx - 1.001, Math.max(0, (x - c.x0) / c.step)), v = Math.min(c.nz - 1.001, Math.max(0, (z - c.z0) / c.step));
      N = c.nx; i = Math.floor(u); j = Math.floor(v); fx = u - i; fz = v - j;
      base = 0; arrH = this.ch; arrC = this.cc;
    }
    const a = base + j * N + i, b = a + 1, cc = a + N, d = cc + 1;
    const w0 = (1 - fx) * (1 - fz), w1 = fx * (1 - fz), w2 = (1 - fx) * fz, w3 = fx * fz;
    h = (arrH[a] * w0 + arrH[b] * w1 + arrH[cc] * w2 + arrH[d] * w3) / 10 - 20;
    if (col) {
      const ch = (q) => LIN[arrC[a * 3 + q]] * w0 + LIN[arrC[b * 3 + q]] * w1 + LIN[arrC[cc * 3 + q]] * w2 + LIN[arrC[d * 3 + q]] * w3;
      col.setRGB(ch(0), ch(1), ch(2));
    }
    this.lastVeg = veg; this.lastFine = k >= 0;
    if (this.shift && h > 1) h += this.shift(x0, z0) * Math.min(1, (h - 1) / 6);   // fausses bosses de la route (relief-route.js) ; jamais la mer
    return h;
  }

  // bâtiments dont le centre est dans la case de 160 m (ox,oz) : liste de {pts:[[x,z]...], h, use}
  buildingsIn(ox, oz) {
    const a = this.bcell.get(Math.floor(ox / 160) + ',' + Math.floor(oz / 160));
    if (!a) return [];
    return a.map(b => {
      const s = this.bstart[b], n = this.bn[b], pts = [];
      for (let k = 0; k < n; k++) pts.push(this.fromD(this.bxy[2 * (s + k)], this.bxy[2 * (s + k) + 1]));
      return { pts, h: this.bh[b] / 4, use: this.bu[b], id: b };
    });
  }

  // bâti autour d'un point (repère du parcours) : distance du bâtiment le plus proche, nombre et surface au sol dans le rayon R,
  // nombre de vrais bâtiments (40 m² et plus, sans les cabanons) et présence d'une église ou d'une chapelle
  builtAround(x, z, R) {
    if (!this.bcell) return { near: 1e9, n: 0, area: 0, big: 0, church: false };
    let near = 1e9, n = 0, area = 0, big = 0, church = false;
    for (let i = Math.floor((x - R) / 160); i <= Math.floor((x + R) / 160); i++) for (let j = Math.floor((z - R) / 160); j <= Math.floor((z + R) / 160); j++) {
      for (const b of this.bcell.get(i + ',' + j) || []) {
        const s = this.bstart[b], m = this.bn[b]; let d = 1e9, A = 0;
        for (let k = 0; k < m; k++) {
          const p = 2 * (s + k), q = 2 * (s + (k + 1) % m); const [px, pz] = this.fromD(this.bxy[p], this.bxy[p + 1]);
          d = Math.min(d, Math.hypot(px - x, pz - z)); A += this.bxy[p] * this.bxy[q + 1] - this.bxy[q] * this.bxy[p + 1];
        }
        if (d < near) near = d; if (d < R) { n++; area += Math.abs(A) / 2; if (Math.abs(A) >= 80) big++; if (this.bu[b] === 3) church = true; }
      }
    }
    return { near, n, area, big, church };
  }

  // image de fond pour la mini-carte (photo aérienne grossière), sur l'emprise donnée (repère parcours)
  mapImage(minX, minZ, span, S) {
    S = Math.max(1, Math.round(S));   // une taille à virgule décalait chaque ligne de l'image
    const cv = document.createElement('canvas'); cv.width = cv.height = S;
    const g = cv.getContext('2d'), img = g.createImageData(S, S), c = this.c;
    for (let py = 0; py < S; py++) for (let px = 0; px < S; px++) {
      const [x, z] = this.toD(minX + px / S * span, minZ + py / S * span);
      const i = Math.round((x - c.x0) / c.step), j = Math.round((z - c.z0) / c.step), o = (py * S + px) * 4;
      if (i < 0 || j < 0 || i >= c.nx || j >= c.nz) { img.data[o + 3] = 0; continue; }
      const q = (j * c.nx + i) * 3;
      img.data[o] = this.cc[q]; img.data[o + 1] = this.cc[q + 1]; img.data[o + 2] = this.cc[q + 2]; img.data[o + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return cv;
  }
}
