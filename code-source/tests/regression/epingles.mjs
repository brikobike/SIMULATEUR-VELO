import { buildRoute } from '../../src/route.js';
const lat0 = 44.17, lon0 = 5.28, kx = Math.cos(lat0 * Math.PI / 180) * 111320, kz = 110540;
function mk(R, sep, grade, uturn) {
  // monte vers le nord 400 m, épingle (demi-cercle rayon R, branches écartées de sep), remonte vers le sud 400 m ; puis aller-retour
  const P = []; let s = 0, e = 1500;
  const add = (x, y) => { if (P.length) { const q = P[P.length - 1]; s = Math.hypot(x - q[0], y - q[1]); e += s * grade; } P.push([x, y, e]); };
  for (let y = 0; y <= 400; y += 5) add(0, y);
  for (let a = 0; a <= 180; a += 10) add(sep / 2 - Math.cos(a * Math.PI / 180) * sep / 2, 400 + Math.sin(a * Math.PI / 180) * R);
  for (let y = 400; y >= 0; y -= 5) add(sep, y);
  if (uturn) { const back = P.slice(0, -1).reverse().map(p => [p[0] + 1.5, p[1], p[2]]); for (const p of back) P.push(p); }
  return { pts: P.map(([x, y, e]) => [lat0 + y / kz, lon0 + x / kx, e]) };
}
// l'épingle est vers s = 400 (jamais un demi-tour) ; le vrai demi-tour est au bout, vers s = 800
let ok = 0;
for (const [R, sep, g, u] of [[6, 12, 0.1, 1], [8, 16, 0.1, 1], [5, 10, 0.08, 1], [6, 12, 0.03, 1], [4, 8, 0.1, 1]]) {
  const r = buildRoute(mk(R, sep, g, u));
  console.log(`épingle R=${R} écart=${sep} pente=${g * 100}% : demi-tours aux s =`, r.turns.map(t => Math.round(t.s)), 'longueur', Math.round(r.length));
  const T = r.turns.map(t => t.s), faux = T.some(q => Math.abs(q - r.length / 4) < 100), vrai = T.length === 1 && Math.abs(T[0] - r.length / 2) < 30;
  if (faux || !vrai) { ok = 1; console.log(faux ? 'ÉCHEC  épingle prise pour un demi-tour' : 'ÉCHEC  vrai demi-tour non trouvé'); }
}
if (!ok) console.log("OK     épingles non prises pour des demi-tours, vrai demi-tour trouvé");
process.exit(ok);
