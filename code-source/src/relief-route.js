// Fausses bosses du relief sur la route (Patrick, 2026-12-29, col d'Ornon km 6,4 : « route en l'air »). Sans three : testable sous node.
// L'altitude des parcours est lue dans le modèle de terrain. En montagne et sous les bois, il se trompe de plusieurs mètres
// (30 m au pire sur l'Ornon) : la chaussée montait à 20 %, redescendait à 10 % puis remontait, sur 100 m, là où la vraie route
// (altitude relevée de la BD TOPO) monte régulièrement. Là où la pente fait ces à-coups impossibles pour une route goudronnée,
// l'altitude est lissée plus largement ; ailleurs (Ventoux, plaine) elle ne change pas. Mesuré sur 8 cols : écart de pente
// avec la vraie route presque divisé par deux.
export const OLD_BUMPS = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbumps');   // essais : bosses d'avant
const OLD_LOW = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldlow');   // essais : route noyée comme avant
const clamp = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), S = (t) => t * t * (3 - 2 * t);

function gauss(A, sg) {
  const n = A.length, r = Math.ceil(sg * 3), K = new Float64Array(r + 1), out = new Float64Array(n);
  for (let i = 0; i <= r; i++) K[i] = Math.exp(-(i * i) / (2 * sg * sg));
  for (let i = 0; i < n; i++) {   // aux deux bouts : la pente est prolongée
    let s = 0, w = 0;
    for (let j = -r; j <= r; j++) { const k = K[j < 0 ? -j : j], q = i + j; s += (q < 0 ? 2 * A[0] - A[Math.min(n - 1, -q)] : q >= n ? 2 * A[n - 1] - A[Math.max(0, 2 * n - 2 - q)] : A[q]) * k; w += k; }
    out[i] = s / w;
  }
  return out;
}

// e : altitudes déjà lissées (20 m), un point tous les step mètres ; keep(i) : point à ne pas toucher (piste, sentier, pavés, pont).
// Corrige e sur place et rend l'écart (m) par point, ou null si rien n'a bougé.
export function flattenBumps(e, step, keep) {
  const n = e.length, h = Math.round(40 / step); if (n < 4 * h) return null;
  const wide = gauss(e, 100 / step), q = new Float64Array(n);
  const g = (A, i) => { const a = Math.max(0, i - h), b = Math.min(n - 1, i + h); return (A[b] - A[a]) / ((b - a) * step) * 100; };
  for (let i = 0; i < n; i++) q[i] = (g(e, i) - g(wide, i)) ** 2;
  const rms = gauss(q, 150 / step), t = new Float64Array(n);   // à-coups de pente alentour (points de %)
  for (let i = 0; i < n; i++) t[i] = keep && keep(i) ? 0 : S(clamp((Math.sqrt(rms[i]) - 2) / 3));
  const w = gauss(t, 60 / step), d = new Float32Array(n);
  let some = false;
  for (let i = 0; i < n; i++) { const v = (wide[i] - e[i]) * w[i] * (keep ? 1 - near(keep, i, n, step) : 1); e[i] += v; d[i] = v; if (Math.abs(v) > 0.3) some = true; }
  return some ? d : null;
}
// 1 sur un point à garder, 0 à 60 m et plus : raccord progressif
function near(keep, i, n, step) {
  const R = Math.round(60 / step);
  for (let k = 0; k <= R; k++) if ((i - k >= 0 && keep(i - k)) || (i + k < n && keep(i + k))) return S(1 - k / R);
  return 0;
}

// Le terrain suit la route corrigée : même erreur, donc même correction, qui s'efface entre 40 et 200 m de la chaussée.
// Rend shift(x, z) en mètres, calculé sur une maille de 10 m gardée en mémoire ; null si la route n'a pas bougé.
export function groundShift(r) {
  const D = r.fix; if (!D) return null;
  const C = 200, G = 10, map = new Map(), memo = new Map(), key = (a, b) => a * 100003 + b;
  for (let i = 0; i < r.n; i += 3) { const k = key(Math.floor(r.x[i] / C), Math.floor(r.z[i] / C)), a = map.get(k); a ? a.push(i) : map.set(k, [i]); }
  const node = (a, b) => {
    const k = key(a, b); let v = memo.get(k); if (v !== undefined) return v;
    const x = a * G, z = b * G, cx = Math.floor(x / C), cz = Math.floor(z / C); let m = 4e4, sw = 0, s = 0;
    for (let p = cx - 1; p <= cx + 1; p++) for (let q = cz - 1; q <= cz + 1; q++) for (const i of map.get(key(p, q)) || []) {
      const d2 = (r.x[i] - x) ** 2 + (r.z[i] - z) ** 2; if (d2 >= 4e4) continue;
      if (d2 < m) m = d2; const f = 1 - Math.sqrt(d2) / 200, w = f * f / (d2 + 60); sw += w; s += w * D[i];
    }
    v = sw ? s / sw * (1 - S(clamp((Math.sqrt(m) - 40) / 160))) : 0;
    if (memo.size > 3e5) memo.clear();
    memo.set(k, v); return v;
  };
  return (x, z) => {
    const u = x / G, v = z / G, a = Math.floor(u), b = Math.floor(v), f = u - a, g = v - b;
    return (node(a, b) * (1 - f) + node(a + 1, b) * f) * (1 - g) + (node(a, b + 1) * (1 - f) + node(a + 1, b + 1) * f) * g;
  };
}

// Route noyée en bord de mer (Patrick, 2026-12-30, départ de Hilo à Hawaï) : l'ancien convertisseur décalait le relief américain,
// le parcours y lisait l'altitude du fond de la baie (-0,8 m) et le cycliste roulait dans l'eau (niveau 0,2 m, main.js).
// La chaussée ne descend plus sous LOW, avec un raccord doux. Corrige e sur place et rend la part relevée (0 à 1) par point,
// ou null si aucun point n'était sous l'eau : le parcours est alors strictement inchangé.
export const LOW = 1;
export function liftLow(e) {
  const n = e.length; let wet = false;
  for (let i = 0; i < n && !wet; i++) wet = e[i] < 0.65;   // le sol est 45 cm sous l'altitude du parcours (terrain.js)
  if (!wet || OLD_LOW) return null;
  const k = new Float32Array(n);
  for (let i = 0; i < n; i++) { const u = e[i] - LOW + 0.5; if (u >= 1) continue; k[i] = S(clamp(1 - u)); e[i] = LOW + (u > 0 ? u * u / 2 : 0); }
  return k;
}
