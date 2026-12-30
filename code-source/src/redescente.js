// Parcours qui s'arrête au sommet (Patrick, 2026-12-30 : « arrivée au sommet ça se termine brutalement, pense-tu que l'on puisse
// faire un demi-tour et attaquer la descente pour récupérer ») : le tracé est prolongé par lui-même à l'envers. Le petit
// rond-point du sommet est celui des aller-retour (uTurns, route.js). Sans moteur 3D : testable avec node.

// arrivée en haut d'une vraie montée : 150 m au moins au-dessus du point le plus bas des 15 derniers km, et presque au plus haut
export function arriveeAuSommet(r) {
  const n = r.n, e = r.e[n - 1], i0 = Math.max(0, n - 1 - Math.round(15000 / r.step)); let bas = e, haut = e;
  for (let i = i0; i < n; i++) { if (r.e[i] < bas) bas = r.e[i]; if (r.e[i] > haut) haut = r.e[i]; }
  if (e - bas < 150 || haut - e > 40) return false;
  return Math.hypot(r.x[n - 1] - r.x[0], r.z[n - 1] - r.z[0]) > 500;   // boucle ou aller-retour : on est déjà revenu au départ
}

// gpx = { name, pts, surface? } ; coupe = mètres retirés au bout de la montée (fin de trace hésitante, demi-tour non reconnu sinon)
export function allerRetour(gpx, coupe = 0) {
  let pts = gpx.pts, k = pts.length;
  if (coupe > 0) {
    const kx = Math.cos(pts[0][0] * Math.PI / 180) * 111320; let d = 0;
    while (k > 2 && d < coupe) { k--; d += Math.hypot((pts[k][1] - pts[k - 1][1]) * kx, (pts[k][0] - pts[k - 1][0]) * 110540); }
    pts = pts.slice(0, k);
  }
  const out = { ...gpx, pts: pts.concat(pts.slice(0, -1).reverse()), climat: gpx.climat || gpx.pts[gpx.pts.length >> 1] };   // même climat qu'à la montée
  // revêtement : [indice du début, code, largeur?] ; à l'envers, chaque morceau commence où il finissait
  if (Array.isArray(gpx.surface) && gpx.surface.length) {
    const S = gpx.surface.filter(q => q[0] < k).sort((a, b) => a[0] - b[0]), der = out.pts.length - 1;
    out.surface = S.concat(S.map((q, i) => [der - (i + 1 < S.length ? S[i + 1][0] : k - 1), ...q.slice(1)]).reverse());
  }
  return out;
}
