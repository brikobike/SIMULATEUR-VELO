// Encouragements écrits sur les banderoles du bord de la route (demande de Patrick, 2026-12-26 : « non pas dans des
// bulles mais en marquant directement sur les banderoles »). Partagé par l'appli qui roule et le café (aperçu).
// Le message passe par le fil de la sortie, comme les autres (signaler, bloquer et modération valent donc aussi ici) ;
// il commence par MARQUE. Une appli plus ancienne l'affiche simplement en bulle.
export const MARQUE = '📣 ';
export const BAN_MAX = 40;      // caractères : lisible en passant dessous
export const BAN_W = 1024, BAN_H = 288;

const propre = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n).trim();
export const pourBanderole = (x) => propre(x, BAN_MAX);
// texte à écrire si ce message est une banderole, sinon null
export function lireBanderole(x) {
  const s = String(x ?? ''); if (!s.startsWith(MARQUE.trim())) return null;
  return propre(s.slice(MARQUE.trim().length), BAN_MAX) || null;
}
export const encouragements = (qui) => [`Allez ${qui} !`, 'Courage, tu y es presque !', 'Quelle forme !', 'Lâche rien !'].map(pourBanderole);

// une ligne, ou deux si le texte y gagne en taille
function lignes(g, txt, larg, haut) {
  const police = (n) => `bold ${n}px Arial, Helvetica, sans-serif`;
  const taille = (L) => { g.font = police(100); const w = Math.max(...L.map((l) => g.measureText(l).width), 1); return Math.floor(Math.min(130, 100 * larg / w, haut / (L.length * 1.08))); };
  const mots = txt.split(' '); let best = [txt], n = taille(best);
  for (let i = 1; i < mots.length; i++) { const L = [mots.slice(0, i).join(' '), mots.slice(i).join(' ')], k = taille(L); if (k > n) { best = L; n = k; } }
  g.font = police(n); return { L: best, n };
}
export function dessineBanderole(g, txt, de) {
  const W = BAN_W, H = BAN_H, bande = 20, signe = de ? 60 : 0;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#d7262e'; g.fillRect(0, 0, W, bande); g.fillRect(0, H - bande, W, bande);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const h = H - 2 * bande - 12 - signe, { L, n } = lignes(g, txt, W - 70, h), y0 = bande + 6 + h / 2;
  g.fillStyle = '#12233f'; L.forEach((l, i) => g.fillText(l, W / 2, y0 + (i - (L.length - 1) / 2) * n * 1.08 + n * 0.04));
  if (de) { g.fillStyle = '#d7262e'; g.font = 'bold 52px Arial, Helvetica, sans-serif'; g.fillText('— ' + propre(de, 20) + ' —', W / 2, H - bande - 6 - signe / 2); }
}

// ---- 13.05 (Patrick, 2026-12-29 : « écrire un message à un ami à la peinture directement sur la route, comme au Tour de
// France ») : même chemin que les banderoles (fil de la sortie), autre marque. Dessin partagé : route (peinture.js) et aperçu du café.
export const MARQUE_ROUTE = '🖌️ ';
export const ROUTE_MAX = 30;    // caractères : au-delà, trop long à lire en roulant dessus
export const pourRoute = (x) => propre(x, ROUTE_MAX);
export function lireRoute(x) {
  const s = String(x ?? ''); if (!s.startsWith('🖌')) return null;
  return propre(s.replace(/^🖌\uFE0F?/, ''), ROUTE_MAX) || null;
}
// 1 à 4 lignes, la première au plus loin : on lit de haut en bas, comme sur une page
export function lignesRoute(txt) {
  const mots = propre(txt, ROUTE_MAX).toUpperCase().replace(/ ([!?:;…]+)/g, '\u00a0$1').split(' ');
  const larg = (L) => Math.max(...L.map((l) => [...l].length)); let best = [mots.join(' ')];
  const coupe = (reste, n) => n === 1 ? [[reste.join(' ')]] : reste.slice(0, reste.length - n + 1).flatMap((_, i) => coupe(reste.slice(i + 1), n - 1).map((q) => [reste.slice(0, i + 1).join(' '), ...q]));
  for (let n = 2; n <= Math.min(4, mots.length) && larg(best) > 8; n++) { const b = coupe(mots, n).reduce((a, c) => (larg(c) < larg(a) ? c : a)); if (larg(b) < larg(best)) best = b; }
  return best;
}
// mètres de route par ligne (n = 0 : la plus proche) : très étirées, sinon illisibles vues du vélo, et plus encore au loin
const hautLigne = (n) => 4.6 + 1.1 * n, SIGNE = 3;
export const longueurRoute = (txt, de) => lignesRoute(txt).reduce((a, _, n) => a + hautLigne(n), 0) + (de ? SIGNE : 0) + 0.4;
// lettres au rouleau : étirées dans le sens de la route, un peu irrégulières, peinture usée par endroits ; fond transparent
export function dessineRoute(g, txt, de, W, H) {
  const L = lignesRoute(txt), total = longueurRoute(txt, de), m = H / total;   // pixels par mètre de route
  let k = 7; for (const c of txt) k = (k * 31 + c.codePointAt(0)) >>> 0;
  const r = () => { k = (Math.imul(k, 1664525) + 1013904223) >>> 0; return k / 4294967296; };
  g.clearRect(0, 0, W, H); g.save();
  g.fillStyle = g.strokeStyle = '#f6f5ef'; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = g.lineCap = 'round';
  const ligne = (t, bas, haut, plein, trait) => {
    g.font = 'bold 100px Arial, Helvetica, sans-serif';   // majuscules : 72 px de haut
    const ch = [...t], w = ch.map((c) => (/\s/.test(c) ? 24 : g.measureText(c).width + 9)), tot = w.reduce((a, b) => a + b, 0);
    const ex = Math.min(W * plein / tot, haut / 72 * 0.95), ey = haut / 72; let x = W / 2 - tot * ex / 2;
    ch.forEach((c, i) => {
      g.save(); g.translate(x + w[i] * ex / 2 + (r() - 0.5) * 3 * ex, bas + (r() - 0.5) * haut * 0.05); g.transform(ex, 0, (r() - 0.5) * 0.1 * ex, ey * (0.95 + r() * 0.08), 0, 0); g.rotate((r() - 0.5) * 0.05);
      g.lineWidth = trait; g.strokeText(c, 0, 0); g.fillText(c, 0, 0); g.restore(); x += w[i] * ex;
    });
  };
  let y = 0; L.forEach((l, i) => { const h = hautLigne(L.length - 1 - i); y += h; ligne(l, (y - 0.4) * m, h * 0.8 * m, 0.96, 7); });
  if (de) ligne(propre(de, 20), H - 0.6 * m, 1.9 * m, 0.6, 3);
  // usure : grains du bitume et passages de roues
  g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000';
  for (let i = 0, n = W * H / 150; i < n; i++) { g.globalAlpha = 0.25 + r() * 0.5; const a = 0.6 + r() * 1.7; g.fillRect(r() * W, r() * H, a, a * (1 + r() * 2)); }
  g.restore();
}
// aperçu vu du vélo : la route fuit vers l'horizon (une bande par ligne de pixels)
export function apercuRoute(vue, txt, de) {
  const g = vue.getContext('2d'), W = vue.width, H = vue.height, L = longueurRoute(txt, de), s = document.createElement('canvas');
  s.width = 512; s.height = Math.round(L * 40); dessineRoute(s.getContext('2d'), txt, de, s.width, s.height);
  const cam = 2.6, pres = 4.5, loin = pres + L + 9, ciel = H * 0.12, f = (H - ciel) / (cam / pres), route = 3.2, demi = 2.75;
  g.fillStyle = '#a9c4dc'; g.fillRect(0, 0, W, H); g.fillStyle = '#6f8a48'; g.fillRect(0, ciel, W, H - ciel);
  for (let y = Math.floor(ciel) + 1; y < H; y++) {
    const z = cam * f / (y - ciel + 0.5), w = f * route / z, sale = 74 + ((Math.imul(y, 7919) >>> 3) % 5);
    g.fillStyle = `rgb(${sale},${sale + 1},${sale + 3})`; g.fillRect(W / 2 - w, y, 2 * w, 1);
    g.fillStyle = '#e9e7df'; for (const c of [-1, 1]) g.fillRect(W / 2 + c * w * 0.94 - w * 0.015, y, w * 0.03, 1);
    const v = (z - pres - 1) / L; if (v < 0 || v > 1 || z > loin) continue;
    const d = f * demi / z; g.drawImage(s, 0, Math.min(s.height - 1, (1 - v) * s.height), s.width, 1, W / 2 - d, y, 2 * d, 1);
  }
}
