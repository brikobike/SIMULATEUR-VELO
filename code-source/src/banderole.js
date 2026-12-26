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
