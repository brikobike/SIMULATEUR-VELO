// Routes voisines arrondies (Patrick, 2026-12-29, Maroc : « corriger les routes anguleuses »).
// Les cartes (IGN, OpenStreetMap) ne donnent qu'un point de temps en temps : reliés par des lignes droites, les virages étaient
// anguleux. Ici la route passe toujours par les points de la carte, mais tourne en courbe. Sans three : testable sous node.
//  - les points alignés à moins de 0,6 m (arrondi des coordonnées à 1 m près) sont retirés, sinon la route tremblait ;
//  - carrefours et bouts de tronçon ne bougent jamais ; deux tronçons qui se suivent gardent la même direction au passage ;
//  - la courbe ne s'écarte pas de plus de BULGE mètres des lignes droites de la carte.
const TOL = 0.6, BULGE = 2.5, STEP = 4;
export const nodeKey = (p) => Math.round(p[0] * 4) * 4000037 + Math.round(p[1] * 4);
const unit = (a, b) => { const x = b[0] - a[0], z = b[1] - a[1], l = Math.hypot(x, z) || 1; return [x / l, z / l, l]; };

// garde les points utiles entre i0 et i1 (Douglas-Peucker)
function keep(P, i0, i1, out) {
  const st = [[i0, i1]];
  while (st.length) {
    const [a, b] = st.pop(); if (b - a < 2) continue;
    const A = P[a], vx = P[b][0] - A[0], vz = P[b][1] - A[1], ll = vx * vx + vz * vz; let m = TOL, k = -1;
    for (let i = a + 1; i < b; i++) {
      const t = ll ? Math.max(0, Math.min(1, ((P[i][0] - A[0]) * vx + (P[i][1] - A[1]) * vz) / ll)) : 0, d = Math.hypot(P[i][0] - A[0] - vx * t, P[i][1] - A[1] - vz * t);
      if (d > m) { m = d; k = i; }
    }
    if (k >= 0) { out[k] = 1; st.push([a, k], [k, b]); }
  }
}

// lines : [[[x, z], …], …] en mètres ; rend les mêmes lignes, arrondies
export function roundLines(lines) {
  const seen = new Map();   // sommets partagés : carrefours et raccords
  for (const P of lines) for (const p of P) { const k = nodeKey(p); seen.set(k, (seen.get(k) || 0) + 1); }
  const Q = lines.map(P0 => {
    const P = P0.filter((p, i) => !i || p[0] !== P0[i - 1][0] || p[1] !== P0[i - 1][1]), n = P.length; if (n < 2) return P;
    const k = new Uint8Array(n); let last = 0; k[0] = k[n - 1] = 1;
    for (let i = 1; i < n; i++) if (i === n - 1 || seen.get(nodeKey(P[i])) > 1) { k[i] = 1; keep(P, last, i, k); last = i; }
    return P.filter((_, i) => k[i]);
  });
  // bouts : à chaque nœud, les deux tronçons les plus dans le prolongement l'un de l'autre partagent leur direction
  const at = new Map(), tan = Q.map(() => [null, null]);
  Q.forEach((P, li) => { if (P.length > 1) for (const e of [0, 1]) { const p = e ? P[P.length - 1] : P[0], q = e ? P[P.length - 2] : P[1], k = nodeKey(p); let a = at.get(k); if (!a) at.set(k, a = []); a.push({ li, e, d: unit(q, p) }); } });   // d : vers le nœud
  const join = (a, b) => { const g = a.e ? -1 : 1; tan[a.li][a.e] = [g * b.d[0], g * b.d[1], b.d[2]]; };   // sens de parcours du tronçon a
  for (const [k, L] of at) {
    const pairs = [], lone = L.length === 2 && seen.get(k) === 2;   // simple coupure de la même route : virage quelconque
    for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) { const c = -(L[a].d[0] * L[b].d[0] + L[a].d[1] * L[b].d[1]); if (c > (lone ? -0.9 : 0.7)) pairs.push([c, L[a], L[b]]); }
    pairs.sort((p, q) => q[0] - p[0]); const used = new Set();
    for (const [, a, b] of pairs) if (!used.has(a) && !used.has(b)) { used.add(a); used.add(b); join(a, b); join(b, a); }
  }
  return Q.map((P, li) => curve(P, tan[li]));
}

// courbe de p (direction tp) à q (direction tq), ajoutée à out
function arc(out, p, tp, q, tq) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]), sx = (q[0] - p[0]) / (L || 1), sz = (q[1] - p[1]) / (L || 1), w = (t) => Math.acos(Math.max(-1, Math.min(1, t[0] * sx + t[1] * sz)));
  const k = Math.max(1, Math.min(Math.ceil(L / 0.6), Math.max(Math.ceil(L / STEP), Math.ceil((w(tp) + w(tq)) / 0.085))));   // moins de 20° entre deux morceaux
  for (let j = 1; j < k; j++) {
    const t = j / k, t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = (t3 - 2 * t2 + t) * L, c = 3 * t2 - 2 * t3, d = (t3 - t2) * L;
    out.push([a * p[0] + b * tp[0] + c * q[0] + d * tq[0], a * p[1] + b * tp[1] + c * q[1] + d * tq[1]]);
  }
  out.push(q);
};
// raccord au parcours : de p, dans le sens d, jusqu'à q où l'on arrive droit ; points intermédiaires seulement
export function joinCurve(p, d, q) {
  const l = Math.hypot(d[0], d[1]) || 1, u = unit(p, q), t = [d[0] / l, d[1] / l]; if (t[0] * u[0] + t[1] * u[1] > 0.97) return [];
  const out = []; arc(out, p, t, q, u); out.pop(); return out;
}

function curve(P, [t0, t1]) {
  const n = P.length; if (n < 2) return P;
  const S = []; for (let i = 0; i + 1 < n; i++) S.push(unit(P[i], P[i + 1]));
  // direction de la route au sommet i, et longueur d'approche de la courbe de part et d'autre
  const T = [], D = [];
  for (let i = 0; i < n; i++) {
    const a = i ? S[i - 1] : t0, b = i < n - 1 ? S[i] : t1;   // aux bouts : direction du tronçon qui prolonge celui-ci
    if (!a || !b) { T.push(a || b); D.push(0); continue; }
    // le côté court pèse plus : la courbe y tourne davantage
    const wa = 1 / Math.min(a[2], 40), wb = 1 / Math.min(b[2], 40); let x = a[0] * wa + b[0] * wb, z = a[1] * wa + b[1] * wb, l = Math.hypot(x, z);
    if (l < 0.05 * (wa + wb)) { T.push(null); D.push(0); continue; }   // demi-tour sur place : pointe gardée
    x /= l; z /= l; T.push([x, z]);
    const s = Math.max(Math.abs(a[0] * z - a[1] * x), Math.abs(b[0] * z - b[1] * x), 0.02);
    D.push(Math.min(400, 6.75 * BULGE / s));
  }
  const out = [P[0]], herm = (p, tp, q, tq) => arc(out, p, tp, q, tq);
  for (let i = 0; i + 1 < n; i++) {
    const p = P[i], q = P[i + 1], s = S[i], L = s[2], Ta = T[i] || s, Tb = T[i + 1] || s, da = D[i], db = D[i + 1];
    if (da + db >= L) { herm(p, Ta, q, Tb); continue; }
    const a = da ? [p[0] + s[0] * da, p[1] + s[1] * da] : p, b = db ? [q[0] - s[0] * db, q[1] - s[1] * db] : q;
    if (da) herm(p, Ta, a, s);
    if (db) { out.push(b); herm(b, s, q, Tb); } else out.push(q);
  }
  return out;
}
