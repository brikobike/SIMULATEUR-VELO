// Tenue et vélo personnalisés : modèle de vélo (route, gravel, chrono), couleurs du cadre, du maillot,
// du cuissard et du casque, logo du club (maillot, cuissard, cadre), couleurs lues sur une photo du vélo.
// - réglage gardé dans localStorage 'simvelo:tenue' (synchronisé avec le compte, voir sync.js)
// - transmis aux autres cyclistes (groupe, course) sous forme d'un court code texte (encode / decode)
// - le logo est une petite image (≤ 256 px) rangée sur le serveur sous son empreinte SHA-256 :
//   POST /api/logo (image brute) -> {id}, GET /api/logo/<id>. Les autres la téléchargent une fois.
//   Une copie locale (localStorage 'simvelo:logo:<id>') sert hors connexion.

export const VELOS = ['route', 'gravel', 'chrono'];
export const DEFAUT = { perso: false, velo: 'route', cadre: '#b00d26', deco: '#ffffff', maillot: '#0f4f86', bande: '#f2c230',
  cuissard: '#141518', casque: '#f3f3f1', logo: '', sur: 1, motif: '' };   // sur : 1 maillot, 2 cuissard, 4 cadre ; motif : maillot complet d'après photo (rangé comme un logo)
const HEX = /^#[0-9a-f]{6}$/i, LOGO_ID = /^[0-9a-f]{16}$/;

export function charger() {
  try { return nettoyer(JSON.parse(localStorage.getItem('simvelo:tenue') || 'null')); } catch (e) { return { ...DEFAUT }; }
}
export function sauver(t) { try { localStorage.setItem('simvelo:tenue', JSON.stringify(nettoyer(t))); } catch (e) {} }
export function nettoyer(o) {
  const t = { ...DEFAUT };
  if (!o || typeof o !== 'object') return t;
  t.perso = !!o.perso;
  if (VELOS.includes(o.velo)) t.velo = o.velo;
  for (const k of ['cadre', 'deco', 'maillot', 'bande', 'cuissard', 'casque']) if (HEX.test(o[k] || '')) t[k] = o[k].toLowerCase();
  if (LOGO_ID.test(o.logo || '')) t.logo = o.logo;
  if (LOGO_ID.test(o.motif || '')) t.motif = o.motif;
  t.sur = (+o.sur || 0) & 7;
  return t;
}

// code court envoyé aux autres : « 1|v|cadre|deco|maillot|bande|cuissard|casque|sur|logo[|motif] »
export function encode(t) {
  if (!t || !t.perso) return '';
  const h = (c) => c.slice(1);
  return ['1', VELOS.indexOf(t.velo), h(t.cadre), h(t.deco), h(t.maillot), h(t.bande), h(t.cuissard), h(t.casque), t.sur, t.logo || '', ...(t.motif ? [t.motif] : [])].join('|');
}
export function decode(s) {
  if (typeof s !== 'string' || !s.startsWith('1|') || s.length > 100) return null;
  const p = s.split('|');
  if (p.length < 9) return null;
  const c = (x) => '#' + x;
  const t = nettoyer({ perso: true, velo: VELOS[+p[1]] || 'route', cadre: c(p[2]), deco: c(p[3]), maillot: c(p[4]), bande: c(p[5]),
    cuissard: c(p[6]), casque: c(p[7]), sur: +p[8], logo: p[9] || '', motif: p[10] || '' });
  return t;
}
// ce que makeRider attend : couleurs du maillot au format de JERSEYS + le reste de la tenue
export function versJersey(t) {
  const n = parseInt(t.maillot.slice(1), 16), f = 0.72;
  const dark = '#' + [16, 8, 0].map(s => Math.round(((n >> s) & 255) * f).toString(16).padStart(2, '0')).join('');
  return { main: t.maillot, dark, band: t.bande, frame: parseInt(t.cadre.slice(1), 16), deco: t.deco, shorts: t.cuissard, helmet: t.casque };
}

// ---------------------------------------------------------------- logo du club
const LOGOS = new Map();   // id -> Promise<ImageBitmap|HTMLImageElement|null>
const hex = (buf) => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');

async function imageDe(blob) {
  if (self.createImageBitmap) return createImageBitmap(blob);
  const im = new Image(); im.src = URL.createObjectURL(blob); await im.decode(); return im;
}
// fichier choisi par l'utilisateur -> PNG ≤ 256 px (fond blanc uni rendu transparent si demandé) ; renvoie {id, blob, url}
export async function preparerLogo(file, { fondBlanc = true } = {}) {
  const img = await imageDe(file);
  const k = Math.min(1, 256 / Math.max(img.width, img.height));
  const w = Math.max(1, Math.round(img.width * k)), h = Math.max(1, Math.round(img.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h), a = d.data;
  if (fondBlanc) {
    // fond = couleur des coins si elle est claire et unie : on l'efface (avec un bord adouci)
    const coin = (x, y) => { const i = 4 * (y * w + x); return [a[i], a[i + 1], a[i + 2], a[i + 3]]; };
    const cs = [coin(0, 0), coin(w - 1, 0), coin(0, h - 1), coin(w - 1, h - 1)];
    const opaque = cs.every(c => c[3] > 250), clair = cs.every(c => c[0] > 215 && c[1] > 215 && c[2] > 215);
    if (opaque && clair) {
      const f = cs.reduce((s, c) => [s[0] + c[0] / 4, s[1] + c[1] / 4, s[2] + c[2] / 4], [0, 0, 0]);
      for (let i = 0; i < a.length; i += 4) {
        const dd = Math.hypot(a[i] - f[0], a[i + 1] - f[1], a[i + 2] - f[2]);
        if (dd < 40) a[i + 3] = Math.round(a[i + 3] * Math.max(0, (dd - 18) / 22));
      }
      g.putImageData(d, 0, 0);
    }
  }
  // recadrage sur la partie visible
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a[4 * (y * w + x) + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  let out = cv;
  if (x1 >= x0 && (x0 > 0 || y0 > 0 || x1 < w - 1 || y1 < h - 1)) {
    out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
    out.getContext('2d').drawImage(cv, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  }
  const blob = await new Promise(r => out.toBlob(r, 'image/png'));
  const buf = await blob.arrayBuffer();
  if (buf.byteLength > 120000) throw new Error('logo trop lourd');
  const id = hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 16);
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  try { localStorage.setItem('simvelo:logo:' + id, url); } catch (e) {}
  LOGOS.set(id, imageDe(blob).catch(() => null));
  return { id, blob, url };
}
// envoi au serveur (pour que les autres le voient) ; sans réseau, il reste en local et sera renvoyé plus tard
export async function envoyerLogo(serveur, id) {
  const url = localStorage.getItem('simvelo:logo:' + id); if (!url || !serveur) return false;
  const blob = await (await fetch(url)).blob();
  const r = await fetch(serveur.replace(/\/$/, '') + '/api/logo', { method: 'POST', body: blob, headers: { 'Content-Type': blob.type || 'image/png' } });
  const j = await r.json().catch(() => ({}));
  return r.ok && j.id === id;
}
// image du logo (copie locale, sinon serveur) ; null si introuvable
export function logoImage(id, serveur) {
  if (!LOGO_ID.test(id || '')) return Promise.resolve(null);
  if (LOGOS.has(id)) return LOGOS.get(id);
  const p = (async () => {
    const loc = localStorage.getItem('simvelo:logo:' + id);
    if (loc) return imageDe(await (await fetch(loc)).blob());
    if (!serveur) return null;
    const r = await fetch(serveur.replace(/\/$/, '') + '/api/logo/' + id);
    if (!r.ok) return null;
    return imageDe(await r.blob());
  })().catch(() => null);
  LOGOS.set(id, p);
  p.then(v => { if (!v) setTimeout(() => LOGOS.delete(id), 60000); });   // nouvel essai plus tard
  return p;
}

// version immédiate : l'image si elle est déjà chargée, sinon null (et le chargement est lancé)
const PRETS = new Map(), ATTENTE = new Set();
let quandPret = null;
export const surLogoPret = (fn) => { quandPret = fn; };   // appelé quand un logo vient d'arriver (refaire le cycliste)
export function logoPret(id, serveur) {
  if (!LOGO_ID.test(id || '')) return null;
  if (PRETS.has(id)) return PRETS.get(id);
  if (ATTENTE.has(id)) return null;
  ATTENTE.add(id);
  logoImage(id, serveur).then(img => { ATTENTE.delete(id); if (img) { PRETS.set(id, img); quandPret?.(id); } });
  return null;
}

// ---------------------------------------------------------------- maillot complet d'après photo
// Le motif est une image « à plat » : moitié gauche = devant vu de face, moitié droite = dos vu de dos
// (gabarit du cycliste détaillé au repos, bras à l'horizontale ; voir motifC dans riderbody.js).
// Fabriqué à partir des photos du maillot (aujourd'hui par Claude dans le fil, plus tard par l'API Claude),
// rangé comme un logo : WebP ≤ 400 Ko, id = empreinte, POST /api/logo.
export const MOTIF_L = 2048, MOTIF_H = 814, MOTIF_MAXI = 400000;   // serveur : LOGO_MAXI relevé à 400 Ko (tenues.py)
export async function preparerMotif(file) {
  const img = await imageDe(file);
  const cv = document.createElement('canvas'); cv.width = MOTIF_L; cv.height = MOTIF_H;
  cv.getContext('2d').drawImage(img, 0, 0, MOTIF_L, MOTIF_H);
  let blob = null;
  for (const q of [0.9, 0.82, 0.74, 0.66, 0.58, 0.5]) {
    blob = await new Promise(r => cv.toBlob(r, 'image/webp', q));
    if (blob && blob.type === 'image/webp' && blob.size <= MOTIF_MAXI) break;
    if (blob && blob.type !== 'image/webp') { blob = await new Promise(r => cv.toBlob(r, 'image/jpeg', q)); if (blob.size <= MOTIF_MAXI) break; }
  }
  if (!blob || blob.size > MOTIF_MAXI) throw new Error('motif trop lourd');
  const id = hex(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())).slice(0, 16);
  const url = await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(blob); });
  try { localStorage.setItem('simvelo:logo:' + id, url); } catch (e) {}
  LOGOS.set(id, imageDe(blob).catch(() => null));
  return { id, blob, url };
}

// ---------------------------------------------------------------- couleurs d'après une photo du vélo (sans IA)
// On réduit la photo, on écarte le fond (couleurs des bords de l'image), on regroupe les couleurs restantes
// (k-moyennes) en donnant plus de poids au centre, là où se trouve le cadre. Renvoie les couleurs trouvées,
// de la plus présente à la moins présente.
export async function couleursPhoto(file, n = 6) {
  const img = await imageDe(file);
  const k = Math.min(1, 140 / Math.max(img.width, img.height));
  const w = Math.max(8, Math.round(img.width * k)), h = Math.max(8, Math.round(img.height * k));
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h);
  const a = g.getImageData(0, 0, w, h).data;
  const px = [], bord = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 4 * (y * w + x), c = [a[i], a[i + 1], a[i + 2]];
    const dx = (x / (w - 1) - 0.5) * 2, dy = (y / (h - 1) - 0.5) * 2;
    if (x < 2 || y < 2 || x >= w - 2 || y >= h - 2) bord.push(c);
    px.push([c, Math.max(0.05, 1 - 0.75 * (dx * dx + dy * dy))]);
  }
  const fond = kmeans(bord.map(c => [c, 1]), 3).filter(q => q.w > bord.length * 0.15).map(q => q.c);
  const loin = (c) => fond.every(f => dist(c, f) > 38);
  const sel = px.filter(([c]) => loin(c));
  const groupes = kmeans(sel.length > 50 ? sel : px, n);
  const tot = groupes.reduce((s, q) => s + q.w, 0) || 1;
  // couleurs vives favorisées (un cadre se voit d'abord par sa couleur), gris très proches fusionnés
  const res = [];
  for (const q of groupes.sort((p, r) => score(r) - score(p))) {
    if (res.some(r => dist(r.c, q.c) < 30)) continue;
    res.push({ hex: '#' + q.c.map(v => Math.round(v).toString(16).padStart(2, '0')).join(''), part: q.w / tot, c: q.c });
  }
  return res.map(({ hex, part }) => ({ hex, part }));
}
const dist = (p, q) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * 1.2, p[2] - q[2]);
const sat = (c) => { const mx = Math.max(...c), mn = Math.min(...c); return mx ? (mx - mn) / mx : 0; };
// les noirs (pneus, ombres, guidon) comptent moins : présents sur tous les vélos
const score = (q) => q.w * (0.6 + sat(q.c)) * (Math.max(...q.c) < 50 ? 0.35 : 1);
function kmeans(pts, k, iter = 10) {
  if (!pts.length) return [];
  // départ bien réparti : à chaque fois, le point le plus éloigné des centres déjà pris
  let cs = [pts[Math.floor(pts.length / 2)][0].slice()];
  while (cs.length < k) {
    let best = null, bd = -1;
    for (let i = 0; i < pts.length; i += 3) { const d = Math.min(...cs.map(c => dist(c, pts[i][0]))); if (d > bd) { bd = d; best = pts[i][0]; } }
    if (!best || bd < 8) break; cs.push(best.slice());
  }
  let ws = [];
  for (let it = 0; it < iter; it++) {
    const acc = cs.map(() => [0, 0, 0, 0]);
    for (const [c, w] of pts) {
      let bi = 0, bd = 1e9;
      for (let j = 0; j < cs.length; j++) { const d = dist(c, cs[j]); if (d < bd) { bd = d; bi = j; } }
      const A = acc[bi]; A[0] += c[0] * w; A[1] += c[1] * w; A[2] += c[2] * w; A[3] += w;
    }
    cs = acc.map((A, j) => A[3] ? [A[0] / A[3], A[1] / A[3], A[2] / A[3]] : cs[j]);
    ws = acc.map(A => A[3]);
  }
  return cs.map((c, j) => ({ c, w: ws[j] || 0 })).filter(q => q.w > 0);
}
