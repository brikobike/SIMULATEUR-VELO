// Mobilier urbain posé sur les trottoirs (trottoirs.js) : bancs, abribus, corbeilles, jardinières fleuries, potelets, arceaux à vélos,
// et en France boîtes aux lettres jaunes et poteaux d'incendie. Emplacements vraisemblables, tirés au sort une fois pour toutes selon
// l'endroit (toujours les mêmes sur un parcours), pas relevés sur le terrain. Tout est fondu dans un seul maillage par morceau.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { inFrance } from './region.js';
import { auParcours } from './bord.js';
import { sideRoadClear } from './roads.js';

const hash = (n) => { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const paint = (g, col) => { if (g.index) g = g.toNonIndexed(); const n = g.attributes.position.count, a = new Float32Array(n * 3), c = new THREE.Color(col); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; };
const box = (col, x, y, z, w, h, d, rx = 0) => { const g = new THREE.BoxGeometry(w, h, d); if (rx) g.rotateX(rx); g.translate(x, y, z); return paint(g, col); };
const cyl = (col, x, y, z, r0, r1, h, n = 10) => { const g = new THREE.CylinderGeometry(r0, r1, h, n); g.translate(x, y, z); return paint(g, col); };
const tube = (col, P, r, seg = 10, n = 6) => paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P.map(p => new THREE.Vector3(...p))), seg, r, n), col);
const fusion = (L) => { const g = mergeGeometries(L); L.forEach(q => q.dispose()); return g; };
const FER = '#1f2624', BOIS = ['#8a5c34', '#7d5230', '#94673c'];

// avant = +z (vers la chaussée), posé à y = 0
function banc() {
  const L = [];
  for (let k = 0; k < 4; k++) L.push(box(BOIS[k % 3], 0, 0.45, -0.18 + k * 0.115, 1.8, 0.035, 0.095));
  for (let k = 0; k < 3; k++) L.push(box(BOIS[(k + 1) % 3], 0, 0.60 + k * 0.125, -0.27 - k * 0.032, 1.8, 0.095, 0.03, -0.25));
  for (const x of [-0.72, 0.72]) { L.push(tube(FER, [[x, 0.01, 0.24], [x, 0.22, 0.17], [x, 0.42, 0.20]], 0.022), tube(FER, [[x, 0.01, -0.36], [x, 0.20, -0.24], [x, 0.44, -0.23], [x, 0.90, -0.36]], 0.022, 12), box(FER, x, 0.425, 0, 0.04, 0.03, 0.46), tube(FER, [[x, 0.44, 0.20], [x, 0.62, 0.20], [x, 0.66, 0.05], [x, 0.66, -0.27]], 0.016, 10)); }
  return fusion(L);
}
function corbeille() {
  const L = [cyl('#2d4438', 0, 0.50, 0, 0.21, 0.18, 0.62, 16), cyl('#1c2a23', 0, 0.815, 0, 0.225, 0.225, 0.03, 16), cyl('#0c0f0d', 0, 0.832, 0, 0.17, 0.17, 0.01, 14), cyl('#1c2a23', 0, 0.10, 0, 0.05, 0.05, 0.2, 8), cyl('#1c2a23', 0, 0.01, 0, 0.16, 0.16, 0.02, 12)];
  for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2; L.push(box('#395546', Math.sin(a) * 0.205, 0.5, Math.cos(a) * 0.205, 0.025, 0.58, 0.012)); L[L.length - 1].translate(0, 0, 0); }
  return fusion(L);
}
function jardiniere(v) {
  const F = [['#c8324a', '#e8dfe4', '#d9577a'], ['#e7b52c', '#d8702a', '#f0e6c4'], ['#7a4fa8', '#c9a6dc', '#efe8ee']][v % 3], pot = ['#a9a196', '#6f6a62', '#9a5f45'][v % 3], L = [];
  L.push(box(pot, 0, 0.26, 0, 1.25, 0.46, 0.50), box(pot, 0, 0.50, 0, 1.33, 0.06, 0.58), box(pot, 0, 0.03, 0, 1.15, 0.06, 0.42), box('#33261b', 0, 0.532, 0, 1.2, 0.01, 0.46));
  for (let k = 0; k < 34; k++) { const r = (n) => hash(k * 31 + n + v * 977), g = new THREE.IcosahedronGeometry(0.07 + r(1) * 0.055, 0), fl = k % 5 > 1; g.scale(1, 0.75, 1); g.rotateY(r(2) * 3); g.translate((r(3) - 0.5) * 1.18, 0.57 + r(4) * 0.13 + (fl ? 0.07 : 0), (r(5) - 0.5) * 0.44); L.push(paint(g, fl ? F[k % 3] : ['#3f6b2f', '#55823c', '#345a2a'][k % 3])); }
  return fusion(L);
}
const potelet = () => fusion([cyl('#23282b', 0, 0.45, 0, 0.038, 0.038, 0.9, 10), cyl('#c9ccca', 0, 0.80, 0, 0.040, 0.040, 0.06, 10), (() => { const g = new THREE.SphereGeometry(0.052, 10, 7); g.translate(0, 0.93, 0); return paint(g, '#23282b'); })()]);
function arceaux() { const L = []; for (const x of [-0.8, 0, 0.8]) L.push(tube('#9aa0a3', [[x, 0, 0.36], [x, 0.62, 0.36], [x, 0.80, 0.24], [x, 0.80, -0.24], [x, 0.62, -0.36], [x, 0, -0.36]], 0.024, 20)); return fusion(L); }
function boiteLettres() { const J = '#e9b400'; return fusion([box('#3a3d3f', 0, 0.28, 0, 0.12, 0.56, 0.12), box('#3a3d3f', 0, 0.02, 0, 0.34, 0.04, 0.3), box(J, 0, 0.98, 0, 0.52, 0.84, 0.40), (() => { const g = new THREE.CylinderGeometry(0.20, 0.20, 0.52, 14, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); g.scale(1, 0.45, 1); g.translate(0, 1.40, 0); return paint(g, J); })(), box('#16181a', 0, 1.24, 0.202, 0.36, 0.045, 0.01), box('#1f3f7a', 0, 0.98, 0.203, 0.30, 0.16, 0.008), box('#f4f1e6', 0, 0.76, 0.203, 0.24, 0.14, 0.008)]); }
function incendie() { const R = '#b3201c'; return fusion([cyl(R, 0, 0.44, 0, 0.085, 0.10, 0.88, 14), cyl(R, 0, 0.90, 0, 0.115, 0.115, 0.05, 14), (() => { const g = new THREE.SphereGeometry(0.11, 14, 8, 0, 6.3, 0, 1.57); g.translate(0, 0.92, 0); return paint(g, R); })(), cyl('#8c1714', 0, 0.04, 0, 0.15, 0.16, 0.08, 14), ...[-1, 1].map(s => { const g = new THREE.CylinderGeometry(0.05, 0.05, 0.10, 10); g.rotateZ(Math.PI / 2); g.translate(s * 0.13, 0.58, 0); return paint(g, '#c9ccca'); }), (() => { const g = new THREE.CylinderGeometry(0.065, 0.065, 0.10, 10); g.rotateX(Math.PI / 2); g.translate(0, 0.50, 0.13); return paint(g, '#c9ccca'); })()]); }
function abribus(v) {
  const A = '#3b4246', W = 3.7, L = [], V = []; const T = ['#cfd6d8', '#3b4246'][v % 2];
  for (const x of [-W / 2, 0, W / 2]) L.push(box(A, x, 1.2, -0.62, 0.07, 2.4, 0.07)); for (const x of [-W / 2]) L.push(box(A, x, 1.2, 0.42, 0.06, 2.4, 0.06));
  L.push(box(T, 0, 2.46, -0.02, W + 0.35, 0.09, 1.55), box(A, 0, 2.40, -0.02, W + 0.2, 0.05, 1.42), box('#e9ecea', 0, 2.37, -0.1, 2.6, 0.02, 0.12));
  for (const y of [0.18, 2.28]) L.push(box(A, 0, y, -0.62, W, 0.05, 0.05), box(A, -W / 2, y, -0.1, 0.05, 0.05, 1.0));
  // banc de l'abri
  L.push(box('#8c6238', -0.5, 0.46, -0.36, 1.9, 0.04, 0.34)); for (const x of [-1.25, 0.25]) L.push(box(A, x, 0.23, -0.36, 0.05, 0.46, 0.28));
  // panneau d'affichage au bout : cadre et affiche
  const x = W / 2; L.push(box(A, x, 1.18, -0.06, 0.13, 1.95, 1.25)); const c = [['#2f6f8f', '#e8c15a', '#f3efe4'], ['#a8432f', '#f0e2c6', '#2d3b45']][v % 2]; for (const s of [-1, 1]) L.push(box(c[2], x + s * 0.068, 1.2, -0.06, 0.008, 1.72, 1.08), box(c[0], x + s * 0.073, 1.42, -0.06, 0.006, 1.12, 0.96), box(c[1], x + s * 0.077, 1.55, -0.18, 0.006, 0.42, 0.42), box(c[0], x + s * 0.073, 0.60, -0.06, 0.006, 0.10, 0.70), box(c[1], x + s * 0.073, 0.46, -0.06, 0.006, 0.05, 0.50));
  L.push(box('#f2f2ec', -1.35, 1.45, -0.585, 0.42, 0.60, 0.01), box('#2456a0', -1.35, 1.70, -0.578, 0.42, 0.10, 0.01));   // horaires
  const vit = (x, y, z, w, h, d) => V.push(box('#ffffff', x, y, z, w, h, d)); vit(-W / 4, 1.23, -0.62, W / 2 - 0.1, 2.0, 0.012); vit(W / 4, 1.23, -0.62, W / 2 - 0.1, 2.0, 0.012); vit(-W / 2, 1.23, -0.1, 0.012, 2.0, 0.95);
  // poteau d'arrêt : panneau bleu et silhouette de bus
  const px = -W / 2 - 0.75, B = '#1f5fae', b = '#f5f6f4'; L.push(cyl('#8f9598', px, 1.3, 0.35, 0.03, 0.03, 2.6, 8), box(B, px, 2.45, 0.35, 0.03, 0.5, 0.5)); for (const s of [-1, 1]) { const q = px + s * 0.018; L.push(box(b, q, 2.48, 0.35, 0.006, 0.20, 0.34), box(B, q + s * 0.004, 2.52, 0.35, 0.006, 0.075, 0.28), box(b, q, 2.35, 0.25, 0.006, 0.05, 0.06), box(b, q, 2.35, 0.45, 0.006, 0.05, 0.06)); }
  return [fusion(L), fusion(V)];
}
let G = null;
const geos = () => G ||= { banc: banc(), corbeille: corbeille(), jard: [0, 1, 2].map(jardiniere), potelet: potelet(), arceaux: arceaux(), boite: boiteLettres(), incendie: incendie(), abri: [0, 1].map(abribus) };
export const vitres = () => new THREE.MeshStandardMaterial({ color: 0xa9c4c8, vertexColors: true, transparent: true, opacity: 0.24, roughness: 0.08, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });

// objets du morceau c (N points) : { type, s, sd, l (écart à l'axe), x, y, z, ry, geo, verre }
export function* meubler(T, c, N) {
  const pc = T.passage(c), r = T.route, g = geos(), out = [], p = r.step, graine = Math.round(r.lat0 * 1e4) + c * 7919, fr = inFrance(r.lat0, r.lon0), HAUTEUR = 0.16;
  for (const sd of [1, -1]) {
    let h = graine * 2 + (sd > 0), n = 0; const R = () => hash(h * 131 + n++ * 17 + 5);
    const mettre = (type, s, recul, geo, verre, long = 0) => {   if (T.nu(s)) return false;   // recul : du bord extérieur (> 0) ou de la chaussée (< 0) au centre de l'objet
      const w = Math.min(T.large(s, sd), T.large(s - long, sd), T.large(s + long, sd)); if (!w) return false;
      const f = Math.max(0, Math.min(r.n - 1.001, s / p)), i = Math.floor(f), t = f - i, H = T.demi(i), l = H + (recul > 0 ? w - recul : -recul);
      let dh = r.head[i + 1] - r.head[i]; if (dh > Math.PI) dh -= 2 * Math.PI; if (dh < -Math.PI) dh += 2 * Math.PI; const hd = r.head[i] + dh * t, px = -Math.cos(hd) * sd, pz = Math.sin(hd) * sd, m = (A) => A[i] + (A[i + 1] - A[i]) * t;
      const x = m(r.x) + px * l, z = m(r.z) + pz * l; if (T.gene?.(x, z, type) || (recul < 0 && auParcours(r, T.terrain, x, z) < 0.06) || sideRoadClear(x, z, l) < 0.2) return false; for (const k of [-long, 0, long]) if (T.dansMaison(x + Math.sin(hd) * k, z + Math.cos(hd) * k)) return false;
      out.push({ type, i, s, sd, l, x, z, y: m(r.e) + HAUTEUR, ry: Math.atan2(-px, -pz), geo, verre, long }); return true;
    };
    const libre = (s, d) => !out.some(o => o.sd === sd && Math.abs(o.s - s) < d + o.long) && Math.abs(s / 32 - Math.round(s / 32)) * 32 > Math.min(d, 6) * 0.55 && !(T.obstacles || []).some(q => Math.abs(q - s) < d + 1) && !(pc && Math.abs(pc.s - s) < d + 3.2);
    const s0 = c * N * p, L = N * p, z = T.zone(s0 + L / 2); if (!z) continue; const imp = z.imp, w0 = (s) => T.large(s, sd);
    // un abribus de loin en loin (surtout à droite), dans les grandes villes seulement (aucun dans les villages)
    if (z.grande && c % 3 === (sd > 0 ? 1 : 2) && hash(graine + 3) < 0.95 * (sd > 0 ? 1 : 0.6)) for (let k = 0; k < 10; k++) { const s = s0 + 12 + R() * (L - 24); if (w0(s) > 2.45 && libre(s, 3.2)) { const a = g.abri[c % 2]; if (mettre('abri', s, 0.75, a[0], a[1], 3)) break; } }
    const essais = imp <= 2 ? 9 : 6;
    for (let k = 0; k < essais; k++) {
      yield;
      const s = s0 + (k + 0.15 + R() * 0.7) * L / essais, u = R(), w = w0(s); if (!w) continue;
      if (w > 2.1 && u < 0.34) { if (libre(s, 2) && mettre('banc', s, 0.42, g.banc, null, 1) && R() < 0.65 && libre(s + 1.6, 0.4)) mettre('corbeille', s + 1.6, 0.35, g.corbeille); }
      else if (w > 1.9 && u < 0.60) { if (libre(s, 1.6)) mettre('jard', s, 0.34, g.jard[Math.floor(R() * 3)], null, 0.7); }
      else if (w > 2.1 && u < 0.66) { if (libre(s, 2)) mettre('arceaux', s, 0.45, g.arceaux, null, 1); }
      else if (w > 1.7 && u < 0.71 && fr) { if (libre(s, 0.6)) mettre('boite', s, 0.28, g.boite); }
      else if (w > 1.6 && u < 0.77 && fr) { if (libre(s, 0.5)) mettre('incendie', s, 0.25, g.incendie); }
      else if (u < 0.86) { for (let j = 0; j < 7; j++) if (libre(s + j * 1.5, 0.3)) mettre('potelet', s + j * 1.5, -0.13, g.potelet); }
      else if (w > 1.7 && libre(s, 0.5)) mettre('corbeille', s, 0.3, g.corbeille);
    }
  }
  return out;
}
