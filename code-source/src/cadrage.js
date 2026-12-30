// Caméra derrière le cycliste dans les épingles (Patrick, 2026-12-30, vidéo de la Lombarde). À 60 km/h, la caméra visait 14 m plus
// loin sur la route, donc de l'autre côté du lacet, et son lissage la faisait couper par l'intérieur du virage : le cycliste
// sortait de l'image (surtout sur un téléphone tenu droit, dont le champ est étroit), et elle passait sous la chaussée ou dans le
// talus. Sans three : testable sous node.
export const OLD_CADRE = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldcadre');   // essais : caméra d'avant

// la caméra lissée (p) ne s'écarte pas à plus de max mètres de sa place voulue (w), qui est au-dessus de la route
export function retenir(p, w, max) {
  const x = p.x - w.x, y = p.y - w.y, z = p.z - w.z, d = Math.hypot(x, y, z);
  if (d > max) { const k = max / d; p.x = w.x + x * k; p.y = w.y + y * k; p.z = w.z + z * k; }
  return p;
}

// de combien tourner le regard (rad, autour de la verticale) pour garder le cycliste à moins de lim du centre de l'image.
// p : caméra, l : point visé, le cycliste est à l'origine. 0 sur une route droite ou un virage large : rien ne change.
// Jusqu'à la moitié de lim, le regard est libre ; au-delà il est retenu sans à-coup.
export function recadre(p, l, lim) {
  const a = Math.atan2(l.x - p.x, l.z - p.z), b = Math.atan2(-p.x, -p.z);
  if (Math.hypot(p.x, p.z) < 0.5) return 0;
  let d = a - b; d -= 2 * Math.PI * Math.round(d / (2 * Math.PI));
  const m = lim / 2, x = Math.abs(d); if (x <= m) return 0;
  return Math.sign(d) * (m + (lim - m) * Math.tanh((x - m) / (lim - m))) - d;
}
