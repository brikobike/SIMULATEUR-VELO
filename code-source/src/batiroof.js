// Toits du bâti (11.71) : de vrais toits à deux ou quatre pans, avec débord, rives épaisses et sous-face.
// Emprise rectangulaire : un toit ; emprise en L, T, U… : un corps principal et des ailes dont les faîtages se rejoignent ;
// emprise quelconque : quatre pans ou plus (convexe), sinon versants sur le pourtour. Repère : [x, z], contour d'aire positive.

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]);
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
export function polyArea(P) { let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; } return A / 2; }

// contour simplifié : points en double, pointes aller-retour et points presque alignés retirés
export function tidy(P, tol = 0.25) {
  P = P.slice();
  for (let again = true; again && P.length > 3;) {
    again = false;
    for (let i = 0; i < P.length && P.length > 3; i++) {
      const a = P[(i + P.length - 1) % P.length], b = P[i], c = P[(i + 1) % P.length], ac = sub(c, a), L = len(ac);
      const h = L < 0.05 ? 0 : Math.abs(ac[0] * (b[1] - a[1]) - ac[1] * (b[0] - a[0])) / L;
      if (len(sub(b, a)) < 0.35 || h < (Math.min(len(sub(b, a)), len(sub(c, b))) < 1 ? tol : tol * 0.6)) { P.splice(i, 1); again = true; i--; }
    }
  }
  return P;
}
// contour décalé vers l'extérieur (d > 0) ou l'intérieur ; null si le résultat est tordu
export function offset(P, d) {
  const n = P.length, out = [];
  for (let i = 0; i < n; i++) {
    const a = P[(i + n - 1) % n], b = P[i], c = P[(i + 1) % n], u = sub(b, a), v = sub(c, b), lu = len(u) || 1, lv = len(v) || 1;
    const n1 = [u[1] / lu, -u[0] / lu], n2 = [v[1] / lv, -v[0] / lv];
    let k = 1 + n1[0] * n2[0] + n1[1] * n2[1]; k = Math.max(0.35, k);
    out.push([b[0] + (n1[0] + n2[0]) / k * d, b[1] + (n1[1] + n2[1]) / k * d]);
  }
  for (let i = 0; i < n; i++) { const e = sub(P[(i + 1) % n], P[i]), f = sub(out[(i + 1) % n], out[i]); if (e[0] * f[0] + e[1] * f[1] <= 0) return null; }
  return out;
}
function inside(P, x, z) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if (a[1] > z !== b[1] > z && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

// emprise à angles droits → rectangles { p: [4 coins], ax: 0|1 côté du faîtage, in0, in1 : bout caché dans le corps principal }
export function rects(P) {
  let A = 0, B = 0;
  for (let i = 0; i < P.length; i++) { const e = sub(P[(i + 1) % P.length], P[i]), L = len(e), a = Math.atan2(e[1], e[0]) * 4; A += Math.cos(a) * L; B += Math.sin(a) * L; }
  const th = Math.atan2(B, A) / 4, co = Math.cos(th), si = Math.sin(th);
  const R = P.map(([x, z]) => [x * co + z * si, z * co - x * si]), n = R.length, vx = [], vz = [];
  let bad = 0, tot = 0;
  for (let i = 0; i < n; i++) {
    const a = R[i], b = R[(i + 1) % n], dx = Math.abs(b[0] - a[0]), dz = Math.abs(b[1] - a[1]), L = Math.hypot(dx, dz); tot += L;
    if (Math.min(dx, dz) > Math.max(0.27 * L, 0.5)) { bad += L; continue; }
    if (dx < dz) vx.push([(a[0] + b[0]) / 2, L]); else vz.push([(a[1] + b[1]) / 2, L]);
  }
  if (bad > tot * 0.12) return null;
  const merge = (V) => { V.sort((a, b) => a[0] - b[0]); const o = []; for (const [v, w] of V) { const q = o[o.length - 1]; if (q && v - q[0] < 0.8) { q[0] = (q[0] * q[1] + v * w) / (q[1] + w); q[1] += w; } else o.push([v, w]); } return o.map(v => v[0]); };
  const X = merge(vx), Z = merge(vz), nx = X.length - 1, nz = Z.length - 1;
  if (nx < 1 || nz < 1 || nx > 14 || nz > 14) return null;
  const cell = []; let need = 0;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const v = inside(R, (X[i] + X[i + 1]) / 2, (Z[j] + Z[j + 1]) / 2); cell.push(v); if (v) need += (X[i + 1] - X[i]) * (Z[j + 1] - Z[j]); }
  if (!need || Math.abs(need / Math.abs(polyArea(P)) - 1) > 0.15) return null;
  // rectangles pleins les plus grands, un par un, jusqu'à couvrir l'emprise
  const cov = cell.map(v => !v), out = []; let left = need;
  while (left > need * 0.03 && out.length < 7) {
    let best = null, bs = 0;
    for (let j0 = 0; j0 < nz; j0++) for (let i0 = 0; i0 < nx; i0++) {
      let i1 = nx;
      for (let j1 = j0; j1 < nz && i1 > i0; j1++) {
        let i = i0; while (i < i1 && cell[j1 * nx + i]) i++; i1 = i; if (i1 === i0) break;
        let nw = 0; for (let j = j0; j <= j1; j++) for (let k = i0; k < i1; k++) if (!cov[j * nx + k]) nw += (X[k + 1] - X[k]) * (Z[j + 1] - Z[j]);
        const w = X[i1] - X[i0], h = Z[j1 + 1] - Z[j0], s = nw + w * h * 0.05;
        if (nw > 0.01 && s > bs) { bs = s; best = [i0, i1, j0, j1 + 1, nw]; }
      }
    }
    if (!best) break;
    const [i0, i1, j0, j1, nw] = best; left -= nw;
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) cov[j * nx + i] = true;
    out.push([X[i0], X[i1], Z[j0], Z[j1]]);
  }
  if (left > need * 0.06) return null;
  // ailes : le bout pris dans un corps déjà posé s'arrête sous son faîtage
  const res = [];
  for (const r0 of out) {
    const r = r0.slice(); let ax = r[1] - r[0] >= r[3] - r[2] ? 0 : 1, cut = [false, false], forced = false;
    for (const m of res) for (const a of [0, 1]) {
      if (forced && a !== ax) continue;
      const lo = a ? 2 : 0, o = a ? 0 : 2, q = m.r;
      if (q[o] > r[o] + 0.6 || q[o + 1] < r[o + 1] - 0.6) continue;         // le corps ne couvre pas toute la largeur de l'aile
      const mid = (q[lo] + q[lo + 1]) / 2;
      if (r[lo] >= q[lo] - 0.3 && r[lo] < q[lo + 1] - 0.2 && r[lo + 1] > q[lo + 1] + 0.3) { r[lo] = m.ax === a ? q[lo + 1] - 0.3 : Math.max(r[lo], mid); cut[0] = forced = true; ax = a; }
      else if (r[lo + 1] <= q[lo + 1] + 0.3 && r[lo + 1] > q[lo] + 0.2 && r[lo] < q[lo] - 0.3) { r[lo + 1] = m.ax === a ? q[lo] + 0.3 : Math.min(r[lo + 1], mid); cut[1] = forced = true; ax = a; }
    }
    if (r[1] - r[0] < 0.5 || r[3] - r[2] < 0.5) continue;
    res.push({ r, ax, in0: cut[0], in1: cut[1] });
  }
  const back = (x, z) => [x * co - z * si, z * co + x * si];
  for (const q of res) {
    const [x0, x1, z0, z1] = q.r; q.w = q.ax ? x1 - x0 : z1 - z0; q.l = q.ax ? z1 - z0 : x1 - x0;
    // coins rangés pour que le côté 0→1 soit le long du faîtage
    q.p = (q.ax ? [[x1, z0], [x1, z1], [x0, z1], [x0, z0]] : [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]).map(c => back(c[0], c[1]));
    if (q.ax) { /* 0→1 va de z0 vers z1 */ }
  }
  // un simple quadrilatère : ses vrais coins, pour que le toit suive exactement les murs
  if (P.length === 4 && res.length === 1) { const a = len(sub(P[1], P[0])) + len(sub(P[3], P[2])), b = len(sub(P[2], P[1])) + len(sub(P[0], P[3])); res[0].p = a >= b ? P.slice() : [P[1], P[2], P[3], P[0]]; }
  return res;
}
export const convex = (P) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], c = P[(i + 2) % P.length]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) < -0.02 * len(sub(b, a)) * len(sub(c, b))) return false; } return true; };

// Un toit = { faces: [[ [x,y,z]…, … ]], bords: [[a, b] …] (rives), pignons: [[a, b, sommet]] , faite: [a, b] } ; y relatif au haut des murs
export function rectRoof(q, o) {   // o : { tan, max, gable, over, verge }
  const [p0, p1, p2, p3] = q.p, w = (len(sub(p3, p0)) + len(sub(p2, p1))) / 2, half = w / 2;
  let tan = o.tan; if (half * tan > o.max) tan = o.max / half;
  const rise = half * tan, d = sub(p1, p0), L = len(d) || 1, dir = [d[0] / L, d[1] / L], nx = [dir[1], -dir[0]];   // nx : vers l'extérieur côté 0→1
  const v0 = q.in0 ? 0 : o.gable ? o.verge : o.over, v1 = q.in1 ? 0 : o.gable ? o.verge : o.over, ov = o.over, y0 = -ov * tan;
  const mv = (p, a, b) => [p[0] + dir[0] * a + nx[0] * b, p[1] + dir[1] * a + nx[1] * b];
  const E0 = mv(p0, -v0, ov), E1 = mv(p1, v1, ov), E2 = mv(p2, v1, -ov), E3 = mv(p3, -v0, -ov);
  const m0 = lerp(p3, p0, 0.5), m1 = lerp(p1, p2, 0.5), V = (p, y) => [p[0], y, p[1]];
  const e0 = V(E0, y0), e1 = V(E1, y0), e2 = V(E2, y0), e3 = V(E3, y0), out = { faces: [], bords: [[e0, e1], [e2, e3]], pignons: [], rise };
  const hip0 = !o.gable && !q.in0, hip1 = !o.gable && !q.in1, run = L - (q.in0 ? 0 : 0);
  const in_ = Math.min(half, run / (hip0 && hip1 ? 2 : 1) * 0.999);
  const A = V(mv(m0, hip0 ? in_ : -v0, 0), rise), B = V(mv(m1, hip1 ? -in_ : v1, 0), rise);
  out.faces.push([e0, e1, B, A], [e2, e3, A, B]); out.faite = [A, B];
  if (hip0) { out.faces.push([e3, e0, A]); out.bords.push([e3, e0]); } else if (!q.in0) { out.bords.push([e3, A], [A, e0]); out.pignons.push([p3, p0, V(m0, rise)]); }
  if (hip1) { out.faces.push([e1, e2, B]); out.bords.push([e1, e2]); } else if (!q.in1) { out.bords.push([e1, B], [B, e2]); out.pignons.push([p1, p2, V(m1, rise)]); }
  return out;
}
// emprise convexe quelconque : chaque pan = zone la plus proche de son mur
export function convexRoof(P, o) {
  const E = offset(P, o.over); if (!E) return null;
  const n = E.length, N = E.map((a, i) => { const e = sub(E[(i + 1) % n], a), L = len(e) || 1; return [-e[1] / L, e[0] / L]; });   // vers l'intérieur
  const D = (i, p) => (p[0] - E[i][0]) * N[i][0] + (p[1] - E[i][1]) * N[i][1], cells = []; let dm = 0;
  for (let i = 0; i < n; i++) {
    let C = E.slice();
    for (let j = 0; j < n && C.length; j++) if (j !== i) {
      const K = []; for (let k = 0; k < C.length; k++) { const a = C[k], b = C[(k + 1) % C.length], fa = D(j, a) - D(i, a), fb = D(j, b) - D(i, b); if (fa >= -1e-6) K.push(a); if ((fa > 1e-6 && fb < -1e-6) || (fa < -1e-6 && fb > 1e-6)) K.push(lerp(a, b, fa / (fa - fb))); } C = K;
    }
    if (C.length > 2) { cells.push([i, C]); for (const p of C) dm = Math.max(dm, D(i, p)); }
  }
  const tan = Math.min(o.tan, (o.max + 0.4) / dm);
  return { faces: cells.map(([i, C]) => C.map(p => [p[0], (D(i, p) - o.over) * tan, p[1]])), bords: E.map((a, i) => { const b = E[(i + 1) % n], y = -o.over * tan; return [[a[0], y, a[1]], [b[0], y, b[1]]]; }), pignons: [], rise: (dm - o.over) * tan };
}
// emprise quelconque : versants de 1,6 m sur le pourtour, terrasse au centre
export function skirtRoof(P, o) {
  const E = offset(P, o.over), I = offset(P, -Math.min(1.8, Math.sqrt(Math.abs(polyArea(P))) * 0.16)); if (!E || !I || polyArea(I) < 2) return null;
  const n = P.length, y0 = -o.over * o.tan, y1 = Math.min(1.5, 1.8 * o.tan), V = (p, y) => [p[0], y, p[1]];
  return { faces: E.map((a, i) => [V(a, y0), V(E[(i + 1) % n], y0), V(I[(i + 1) % n], y1), V(I[i], y1)]), bords: E.map((a, i) => [V(a, y0), V(E[(i + 1) % n], y0)]), pignons: [], rise: y1, dessus: I };
}
