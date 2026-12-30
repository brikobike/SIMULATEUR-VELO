// Une place libre au bord de la route pour ce qui y est planté : panneaux, bornes, balises, lampadaires, points d'eau, poteaux des
// banderoles (Patrick, 2026-12-30, Hilo : panneau du musée puis borne « Sommet 36 » au milieu de la route qui part à droite).
// Avant : distance fixe à l'axe du parcours, sans regarder ce qu'il y a là. Maintenant, chaque pied est vérifié : hors du parcours (tous
// ses passages), des routes voisines et de leurs carrefours, des voies ferrées, de l'eau, des ronds-points et des murs ; sinon l'objet
// glisse le long de la route jusqu'à la première place libre. Calculé dans l'appli : marche sur les parcours déjà convertis.
import { ROAD_HALF, TRACK_W } from './road.js';
import { sideRoadClear, roadClear } from './roads.js';
import { sampleAt, offBridge } from './route.js';
import { inChurch } from './churches.js';
import { BANK } from './trackshape.js';

const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbordure');   // essais : comme avant, sans vérifier
const inPoly = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };

// hauteur à l'écart l du bord de la chaussée (e : altitude de la route, y : sol) : sur le talus de la route (gravel.js), pas dedans
export function surTalus(e, y, l) { if (l >= BANK) return y; const h = e + 0.05, g = y - 0.1, k = l / BANK; return h > g ? Math.max(y, h - (h - g) * (k < 0.4 ? 0.85 * k : 0.34 + 1.1 * (k - 0.4))) : y; }
// demi-largeur de la chaussée ou de la piste au point i
export function demiChaussee(r, i) {
  const c = r.surf ? r.surf[i] : 0, w = r.surfW ? r.surfW[i] : 0;
  return c ? Math.max(w > 0.4 && w < 12 ? w : 0, TRACK_W[c] || 3) / 2 : w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF;
}
// distance à la chaussée du parcours, tous passages compris (< 0 : dessus)
export function auParcours(r, T, x, z) {
  let m = Infinity;
  for (const i of T.fine.near(x, z, 1)) {
    if (i + 1 >= r.n) continue; const vx = r.x[i + 1] - r.x[i], vz = r.z[i + 1] - r.z[i], q = Math.max(0, Math.min(1, ((x - r.x[i]) * vx + (z - r.z[i]) * vz) / (vx * vx + vz * vz || 1)));
    m = Math.min(m, Math.hypot(x - r.x[i] - vx * q, z - r.z[i] - vz * q) - Math.max(demiChaussee(r, i), demiChaussee(r, i + 1)));
  }
  return m;
}
// (x, z) est-il libre ? marge : m de sol autour du pied
export function libre(r, T, x, z, marge = 0.5, eau = true) {
  if (OLD) return true;
  if (auParcours(r, T, x, z) < marge || (eau ? sideRoadClear : roadClear)(x, z, T.axisDist(x, z)) < marge) return false;
  for (const t of r.turns || []) if (Math.hypot(x - t.x, z - t.z) < t.r + 0.4 + marge) return false;   // terre-plein du demi-tour
  return !dansMur(T, x, z);
}
const M = 0.3;   // m entre un pied et un mur
const auMur = (P, x, z) => { let m = 1e9; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], vx = b[0] - a[0], vz = b[1] - a[1], q = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / (vx * vx + vz * vz || 1))); m = Math.min(m, Math.hypot(x - a[0] - vx * q, z - a[1] - vz * q)); } return m; };
// dans un bâtiment ou une église, ou collé au mur ? (bâtiments rangés par cases de 160 m d'après leur centre : les cases voisines comptent aussi)
export function dansMur(T, x, z) {
  if (inChurch(x, z)) return true; if (!T.real?.bcell) return false; const C = T.murs ||= new Map(), ci = Math.floor(x / 160), cj = Math.floor(z / 160);
  for (let i = ci - 1; i <= ci + 1; i++) for (let j = cj - 1; j <= cj + 1; j++) {
    const k = i + ',' + j; let B = C.get(k);
    if (!B) C.set(k, B = T.real.buildingsIn((i + 0.5) * 160, (j + 0.5) * 160).map(b => { const X = b.pts.map(p => p[0]), Z = b.pts.map(p => p[1]); return { P: b.pts, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }));
    for (const b of B) if (x > b.x0 - M && x < b.x1 + M && z > b.z0 - M && z < b.z1 + M && (inPoly(b.P, x, z) || auMur(b.P, x, z) < M)) return true;
  }
  return false;
}
// première place libre au bord de la route pour un objet de 2 × demi de large, au plus près de s (vers l'arrière d'abord, jusqu'à
// « loin » m). off : écart à l'axe ; rend { s, x, z, st } ; à défaut, null : mieux vaut pas de panneau qu'un panneau sur la route.
export function placeAuBord(r, T, s, { off, demi = 0, cote = 1, marge = 0.5, loin = 120, eviter = null }) {
  for (let k = 0; k <= loin / 4; k++) for (const g of k ? [-1, 1] : [1]) {
    const a = s + g * k * 4; if (a < Math.min(s, 20) || a > Math.max(s, r.length - 10) || offBridge(r, a) !== a) continue;
    const st = sampleAt(r, a), rx = -Math.cos(st.head) * cote, rz = Math.sin(st.head) * cote, i = Math.min(r.n - 1, Math.round(a / r.step));
    const o = Math.max(off, demiChaussee(r, i) + off - ROAD_HALF), x = st.x + rx * o, z = st.z + rz * o;
    if (OLD) return { s: a, x, z, st };
    let ok = true; for (const d of demi ? [0, -demi / 2, demi / 2, -demi, demi] : [0]) if (!libre(r, T, x + rx * d, z + rz * d, d < 0 ? Math.min(marge, off - ROAD_HALF + d - 0.05) : marge)) { ok = false; break; }
    if (ok && !(eviter && eviter(x, z))) return { s: a, x, z, st };
  }
  return null;
}
// objets déjà posés sur ce parcours : 14 m au moins entre deux panneaux, sinon le premier cache le second
export function reserve(r, qui) {
  const Q = r.poses ||= new Map(), L = []; Q.set(qui, L);
  return { occupe: (x, z) => { for (const [q, A] of Q) for (const p of A) if ((x - p[0]) ** 2 + (z - p[1]) ** 2 < 196) return true; return false; }, prend: (p) => { L.push([p.x, p.z]); return p; } };
}
