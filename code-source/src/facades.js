// Vraies façades : ce qui a été relevé sur des photos de rue libres (Panoramax) pour un bâtiment précis. Remplace, pour ce
// bâtiment seulement, ce que le style de la région tirait au hasard (batistyle.js). Relevé absent = rien ne change.
// Une entrée : { la, lo (centre de l'emprise), mur, vol : couleurs « #rrggbb » ; mat : matière de batitex.js ; n : niveaux ;
//   bas : ouvertures du rez-de-chaussée, « pf » (portes-fenêtres), « boutique » ou rien (fenêtres) ;
//   com : [{ la, lo, k : genre (rue.js), n : enseigne, c : couleur de la boiserie, t : terrasse }] }. Champs tous facultatifs sauf la, lo.
// le rendu ravive les couleurs : celle relevée sur la photo est adoucie d'autant, pour se retrouver à l'écran
const pale = (h) => { const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11; return '#' + c.map(v => Math.round(l + (v - l) * 0.8).toString(16).padStart(2, '0')).join(''); };
let G = new Map(), COM = [];
const HEX = /^#[0-9a-f]{6}$/i, cle = (x, z) => Math.floor(x / 20) + ',' + Math.floor(z / 20);
export function setFacades(list, route) {
  G = new Map(); COM = [];
  const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, xz = (o) => [(o.lo - route.lon0) * kx, (route.lat0 - o.la) * 110540];
  for (const f of Array.isArray(list) ? list : []) {
    if (!Number.isFinite(f?.la) || !Number.isFinite(f?.lo)) continue;
    const [x, z] = xz(f), k = cle(x, z), o = { x, z, mat: f.mat, mur: HEX.test(f.mur) ? pale(f.mur) : null, vol: HEX.test(f.vol) ? f.vol : null, bas: f.bas, n: f.n > 0 ? Math.min(20, Math.round(f.n)) : 0 };
    (G.get(k) || G.set(k, []).get(k)).push(o);
    for (const c of f.com || []) { const [a, b] = xz(c); COM.push([a * 10, b * 10, c.k, c.n || '', c.t ? 1 : 0, HEX.test(c.c) ? c.c : null]); }
  }
}
// relevé du bâtiment dont l'emprise est pts (à 2,5 m près), ou null
export function facadeDe(pts) {
  if (!G.size) return null;
  let x = 0, z = 0; for (const p of pts) { x += p[0]; z += p[1]; } x /= pts.length; z /= pts.length;
  let best = null, d = 2.5;
  for (const a of [-20, 0, 20]) for (const b of [-20, 0, 20]) for (const f of G.get(cle(x + a, z + b)) || []) { const e = Math.hypot(f.x - x, f.z - z); if (e < d) { d = e; best = f; } }
  return best;
}
// commerces relevés, ajoutés à ceux des cartes (D : données de ruedata.js, ou null) ; un commerce déjà connu à moins de 12 m est remplacé
export function avecCommerces(D, route) {
  if (!COM.length) return D;
  const b = D || { la0: route.lat0, lo0: route.lon0, S: [], C: [], W: [] }, kx = (la) => Math.cos(la * Math.PI / 180) * 111320, f = kx(route.lat0) / kx(b.la0), ox = (b.lo0 - route.lon0) * kx(route.lat0), oz = (route.lat0 - b.la0) * 110540;
  const S = COM.map(c => [(c[0] / 10 - ox) / f * 10, (c[1] / 10 - oz) * 10, ...c.slice(2)]);
  return { ...b, S: [...b.S.filter(s => !S.some(c => Math.hypot(c[0] - s[0], c[1] - s[1]) < 120)), ...S] };
}
