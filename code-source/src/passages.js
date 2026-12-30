// Passages répétés sur la même route (aller-retour, boucle refaite, tours de circuit) : une seule chaussée.
// Patrick, 2026-12-30, Toulon, aller-retour du Mourillon au Cap Brun : « encore des bugs sur les routes, ne peut-on pas régler ce
// problème une bonne fois pour tous les parcours ? ». Le GPS dérive de 5 à 20 m d'un passage à l'autre. Avant, le 2e passage n'était
// posé sur le 1er que là où il en était à moins de 10 m : dès que la dérive dépassait, la même route était dessinée une 2e fois à
// côté, à une autre hauteur, sur son talus, et les deux se rejoignaient et se séparaient sans arrêt.
// Maintenant on suit la correspondance entre les deux passages d'un bout à l'autre : les endroits sûrs (à moins de 14 m, parallèles,
// même altitude, 100 m au moins) sont reliés entre eux à travers les endroits où le GPS a dérivé (jusqu'à 28 m), pourvu que les deux
// passages y avancent de la même longueur. Une vraie bifurcation, deux lacets voisins ou un pont restent séparés.
// Calculé à l'ouverture : convient aux parcours déjà convertis. Sans three : testable sous node.
const SUR = 14, LOIN = 28, CELL = 30, FONDU = 8;   // m, m, m, échantillons
const ECART = 60;                                  // échantillons : même sens, au moins 300 m plus tôt

// X, Z, E corrigés sur place ; copie(i, j) : l'échantillon i roule sur la chaussée de l'échantillon j. Rend dup[i] = 1 : posé sur un passage antérieur.
export function recaler(X, Z, E, n, copie = () => {}) {
  const dup = new Uint8Array(n);
  for (let tour = 0; tour < 3; tour++) if (!passe(X, Z, E, n, dup, copie)) break;   // 3e passage recalé sur le 2e, lui-même déplacé : on repasse
  return dup;
}

function passe(X, Z, E, n, dup, copie) {
  const DX = new Float64Array(n), DZ = new Float64Array(n), grid = new Map(), key = (a, b) => a * 100003 + b;
  for (let i = 0; i < n; i++) { const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z) || 1; DX[i] = x / l; DZ[i] = z / l; }
  // pied de la perpendiculaire du point i sur le passage antérieur, près de l'échantillon j : { u (rang, avec décimales), d }
  const pied = (i, j, w) => {
    let d = Infinity, u = j;
    for (let k = Math.max(0, j - w); k < Math.min(n - 1, j + w); k++) {
      const sx = X[k + 1] - X[k], sz = Z[k + 1] - Z[k], L = sx * sx + sz * sz, t = L ? Math.max(0, Math.min(1, ((X[i] - X[k]) * sx + (Z[i] - Z[k]) * sz) / L)) : 0, q = (X[k] + sx * t - X[i]) ** 2 + (Z[k] + sz * t - Z[i]) ** 2;
      if (q < d) { d = q; u = k + t; }
    }
    return { u, d: Math.sqrt(d) };
  };
  const at = (A, u) => { const k = Math.max(0, Math.min(n - 2, Math.floor(u))), t = u - k; return A[k] + (A[k + 1] - A[k]) * t; };
  // 1) endroits sûrs : le passage le plus proche (en plan et en altitude), le plus ancien à égalité
  const U = new Float64Array(n).fill(NaN), S = new Int8Array(n);
  for (let i = 0; i < n; i++) {
    const k0 = i - FONDU; if (k0 >= 0) { const k = key(Math.floor(X[k0] / CELL), Math.floor(Z[k0] / CELL)), c = grid.get(k); c ? c.push(k0) : grid.set(k, [k0]); }
    const cx = Math.floor(X[i] / CELL), cz = Math.floor(Z[i] / CELL); let best = -1, bd = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(key(cx + a, cz + b)) || []) {
      const cos = DX[i] * DX[j] + DZ[i] * DZ[j]; if (Math.abs(cos) < 0.8 || (cos > 0 && i - j < ECART)) continue;
      const e = Math.abs(E[j] - E[i]), q = Math.hypot(X[j] - X[i], Z[j] - Z[i]); if (q > SUR || e > 4) continue;   // pont, lacet voisin : pas la même route
      const d = q + 2 * e; if (best < 0 || (Math.abs(j - best) < 12 ? d < bd : j < best ? d < bd + 3 : d < bd - 3)) { best = j; bd = d; }
    }
    if (best >= 0) { U[i] = pied(i, best, 2).u; S[i] = DX[i] * DX[best] + DZ[i] * DZ[best] > 0 ? 1 : -1; }
  }
  // 2) morceaux où la correspondance avance régulièrement
  let R = [];
  for (let i = 0; i < n;) {
    if (!S[i]) { i++; continue; }
    let j = i; while (j + 1 < n && S[j + 1] === S[i] && Math.abs(U[j + 1] - U[j] - S[i]) < 4) j++;
    if (j - i >= 3) R.push({ a: i, b: j, s: S[i], sur: j - i + 1 }); i = j + 1;
  }
  // 3) relie deux morceaux du même passage à travers la dérive du GPS
  const relie = (p, q) => {
    const di = q.a - p.b, du = (U[q.a] - U[p.b]) * p.s; if (p.s !== q.s || di > 400 || du < -3 || Math.abs(du - di) > 6 + 0.2 * di) return null;
    const V = [];
    for (let i = p.b + 1; i < q.a; i++) { const f = pied(i, Math.round(U[p.b] + p.s * du * (i - p.b) / di), 8 + Math.round(di * 0.1)); if (f.d > LOIN || Math.abs(at(E, f.u) - E[i]) > 9) return null; V.push(f.u); }
    return V;
  };
  const C = [];
  for (const q of R) {
    let fait = false;
    for (let k = C.length - 1; k >= 0 && k >= C.length - 4 && !fait; k--) { const p = C[k]; if (q.a <= p.b) continue; const V = relie(p, q); if (!V) continue; V.forEach((u, m) => { U[p.b + 1 + m] = u; }); p.b = q.b; p.sur += q.sur; C.length = k + 1; fait = true; }
    if (!fait) C.push({ ...q });
  }
  // 4) bouts : la dérive va jusqu'au départ, à l'arrivée ou au demi-tour
  const L = C.filter(c => c.sur >= 20); let bouge = false;
  L.forEach((c, m) => {
    for (const g of [1, -1]) {
      const V = []; let u = g > 0 ? U[c.b] : U[c.a], i = g > 0 ? c.b : c.a, fin = false; const lim = g > 0 ? (L[m + 1] ? L[m + 1].a : n) : (L[m - 1] ? L[m - 1].b : -1);
      for (;;) {
        i += g; if (i < 0 || i >= n || u < 1.5 || Math.abs(i - u) < 10) { fin = true; break; } if (i === lim || V.length > 200) break;
        const f = pied(i, Math.round(u + g * c.s), 4); if (f.d > LOIN - 3 || Math.abs(at(E, f.u) - E[i]) > 9) break; u = f.u; V.push(u);
      }
      if (fin) { V.forEach((v, k) => { U[(g > 0 ? c.b + 1 + k : c.a - 1 - k)] = v; }); if (g > 0) { c.b += V.length; c.finB = true; } else { c.a -= V.length; c.finA = true; } }
    }
  });
  // 5) recalage : correspondance lissée (jamais deux points au même endroit dans un angle), fondu de 40 m aux vraies bifurcations
  const NX = Float64Array.from(X), NZ = Float64Array.from(Z), NE = Float64Array.from(E);
  for (const c of L) {
    const m = c.b - c.a + 1; let V = Array.from({ length: m }, (_, k) => U[c.a + k] - c.s * k);   // écart à une avance d'un échantillon par échantillon
    for (let p = 0; p < 30; p++) V = V.map((v, k) => k && k < m - 1 ? (V[k - 1] + 2 * v + V[k + 1]) / 4 : v);
    for (let k = 1; k < m; k++) { const d = V[k] - V[k - 1]; V[k] = V[k - 1] + Math.max(-0.45, Math.min(0.6, d)); }
    for (let k = 0; k < m; k++) {
      const i = c.a + k, u = Math.max(0, Math.min(n - 1.001, V[k] + c.s * k)); if (dup[i] && Math.hypot(at(X, u) - X[i], at(Z, u) - Z[i]) < 0.3) continue;
      const w = Math.min(1, (Math.min(c.finA && c.a < 12 ? 99 : k, m - 1 - k + (c.finB && c.b > n - 12 ? 99 : 0)) + 1) / FONDU), f = w * w * (3 - 2 * w), x = at(X, u), z = at(Z, u);
      NX[i] += (x - X[i]) * f; NZ[i] += (z - Z[i]) * f; NE[i] += (at(E, u) - E[i]) * f;
      if (Math.hypot(NX[i] - X[i], NZ[i] - Z[i]) > 0.3) bouge = true;
      if (w >= 1) { dup[i] = 1; copie(i, Math.round(u)); }
    }
  }
  X.set(NX); Z.set(NZ); E.set(NE);
  return bouge;
}
