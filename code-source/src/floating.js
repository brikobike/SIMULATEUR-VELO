// 11.03 (idée de Patrick) : fenêtres flottantes pendant la sortie, toujours déplaçables à la souris ou au doigt.
// Un appui court reste un clic (boutons, carte, liste du groupe) ; on ne déplace qu'au-delà de 10 px de glissé.
// Le profil se déplace par sa ligne de titre (glisser sur la courbe sert à viser un point du parcours).
// Positions retenues séparément en portrait et en paysage (fractions de l'écran) ; Réglages > Affichage pour tout remettre.
// Même page pour toutes les versions (web, Android, PC, Mac, iPhone).
const KEY = 'simvelo:panels';
const $ = (id) => document.getElementById(id);
const PANELS = () => [
  ['meter', document.querySelector('#hud .meter')],
  ['stats', document.querySelector('#hud .stats')],
  ['map', document.querySelector('#hud .mapbox')],
  ['band', $('bdo')],
  ['zones', $('zbar')],
  ['group', $('mplist')],
  ['wk', $('wk')],
  ['profile', document.querySelector('#hud .bottom')],
  ['btns', $('ctrls')],
].filter(p => p[1]);
// seul le profil garde une largeur fixe ; la barre de boutons change de largeur (☰ replié/ouvert sur téléphone en paysage,
// mode feeling) : elle prend la largeur de ses boutons et reste toujours dans l'écran (11.41, bug signalé par Patrick)
const wide = (k) => k === 'profile';
const isBtns = (el) => el.id === 'ctrls';
// 11.65 (Patrick : le graphique passait sur les boutons) : la barre de boutons et le graphique sont accrochés au bas de l'écran.
// Leur place n'est retenue que si on les déplace eux-mêmes, et en distance depuis le bas (la hauteur de l'écran change avec
// la barre Android, le plein écran ou la recopie TV). Les compteurs du haut se tiennent entre eux : ils sont figés ensemble.
const TOP = ['meter', 'stats', 'map', 'band'];
const GAP = 6;
// endroits où l'on ne commence pas un déplacement : la courbe du profil, la liste du groupe qui défile
const NODRAG = '#profile, #mplist .mpb';

const orient = () => (innerWidth >= innerHeight ? 'land' : 'port');
const load = () => {
  let all; try { all = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { all = {}; }
  // avant la 11.65, déplacer une fenêtre figeait aussi le graphique et les boutons : on les remet une fois en bas en portrait
  if (!(all.v >= 2)) { if (all.port) { delete all.port.profile; delete all.port.btns; } all.v = 2; }
  // 13.70 (Patrick) : la liste des participants passe à droite ; une place choisie avant est oubliée une fois
  if (all.v < 3) { for (const o of ['land', 'port']) if (all[o]) delete all[o].group; all.v = 3; }
  return all;
};
const save = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} };
const shown = (el) => el.getClientRects().length > 0;

function clear(el) {
  el.classList.remove('fl');
  for (const p of ['left', 'top', 'right', 'bottom', 'width', 'max-width', 'transform']) el.style.removeProperty(p);
  delete el._fx; delete el._fy; delete el._fw;
}
function put(el, x, y, w) {
  el._fx = x; el._fy = y; el._fw = w || 0;   // place voulue : on y revient quand la fenêtre change de taille
  if (isBtns(el)) { el.style.width = 'max-content'; el.style.maxWidth = 'calc(100vw - 12px)'; }
  const W = w || el.offsetWidth, H = el.offsetHeight;
  x = Math.max(0, Math.min(innerWidth - Math.min(W, innerWidth), x));
  y = Math.max(0, Math.min(innerHeight - Math.min(H, 40), y));
  el.classList.add('fl');
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  if (w) el.style.width = w + 'px';
}

// hauteur réelle du graphique : les boutons se posent juste au-dessus (index.html, --proh)
function measure() {
  const el = document.querySelector('#hud .bottom');
  if (el && shown(el)) document.documentElement.style.setProperty('--proh', el.offsetHeight + 'px');
  // rangées de boutons au-dessus du graphique : l'encart de la séance se pose au-dessus d'elles sur téléphone (--hinth)
  const h = $('ctrls'); if (h && shown(h)) document.documentElement.style.setProperty('--hinth', (h.classList.contains('fl') ? 0 : h.offsetHeight) + 'px');
}
// 11.83 : encart des zones de puissance, centré entre les compteurs du haut ; sans place au milieu (téléphone en portrait), sous les compteurs
// Avec le bandeau de données au centre, il se met juste dessous ; ce qui s'affiche au même endroit descend sous les deux (--zd)
const box = (el) => { const r = el.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom, width: r.width }; };
function placeZones() { placeHaut(); degageGroupe(); placeBulles(); }
// bulles de conversation (Patrick : « en latéral à gauche ») : colonne de gauche, dans le premier espace libre assez haut entre les fenêtres
// présentes, sinon dans le plus grand ; s'il est trop petit, les plus anciennes se cachent
const AUTOUR = ['#hud .meter', '#hud .stats', '#hud .mapbox', '#bdo', '#zbar', '#mplist', '#wk', '#turn', '#raceHud', '#chainBan', '#crsAlert', '#feuxMsg', '#toast', '#ctrls', '#hud .bottom', '#sos', '#voixBox'];
export function placeBulles() {
  const m = $('cafeMsgs'); if (!m || !shown(m)) return;
  const L = [...m.children]; for (const d of L) d.style.display = '';
  const M = box(m), libres = []; let y = GAP;
  for (const r of AUTOUR.map(q => document.querySelector(q)).filter(e => e && shown(e)).map(box).filter(r => r.left < M.right + GAP && r.right > M.left - GAP).sort((a, b) => a.top - b.top)) {
    if (r.top - GAP > y) libres.push([y, r.top - GAP]);
    y = Math.max(y, r.bottom + GAP);
  }
  if (innerHeight - GAP > y) libres.push([y, innerHeight - GAP]);
  if (!libres.length) return;
  const H = m.offsetHeight, [a, b] = libres.find(l => l[1] - l[0] >= H) || libres.reduce((p, l) => (l[1] - l[0] > p[1] - p[0] ? l : p));
  for (const d of L.slice(0, -1)) { if (m.offsetHeight <= b - a) break; d.style.display = 'none'; }
  m.style.top = Math.max(a, Math.min(innerHeight * .2, b - m.offsetHeight)) + 'px';
}
// liste du groupe : à droite, sous les compteurs, le bandeau et la mini-carte, au-dessus des boutons et du SOS (voir coin) ; déplacée, elle reste où on l'a posée, mais jamais sous l'un d'eux (place retenue inchangée)
export function placeGroupe() { degageGroupe(); }
function degageGroupe() {
  const g = $('mplist'); if (!g || !shown(g) || g.classList.contains('fldrag')) return;
  const fl = g.classList.contains('fl'), q = ['#hud .meter', '#hud .stats', '#bdo', '#zbar']; if (!fl) q.push('#hud .mapbox', '#wk');
  const L = q.map(k => document.querySelector(k)).filter(e => e && shown(e) && !e.classList.contains('fldrag')).map(box).sort((a, b) => a.top - b.top);
  if (!fl && !g.classList.contains('seul')) { coin(g, L); return; }
  g.style.removeProperty('--mpm'); g._n = 5;
  const h = g.getBoundingClientRect().height, x = box(g);
  let y = fl ? Math.max(0, Math.min(innerHeight - 40, g._fy)) : 14;
  for (const r of L) if (x.left < r.right && x.right > r.left && y < r.bottom && y + h > r.top) y = r.bottom + GAP;
  g.style.top = Math.max(0, Math.min(innerHeight - h, y)) - (parseFloat(getComputedStyle(g).marginTop) || 0) + 'px';
}
// participants à droite : la place libre fixe le nombre de lignes (3 à 5 repliée) ; trop peu de place au-dessus du SOS (téléphone en paysage) : à gauche du SOS
function coin(g, L) {
  const ech = g.getBoundingClientRect().width / g.offsetWidth || 1, mini = 100 * ech;
  const vus = ['#sos', '#ctrls', '#hud .bottom'].map(k => document.querySelector(k)).filter(e => e && shown(e)).map(box);
  const essai = () => {
    const x = box(g), croise = (r) => x.left < r.right && x.right > r.left;
    let y = 14; for (const r of L) if (croise(r) && y < r.bottom && y + mini > r.top) y = r.bottom + GAP;
    return [y, Math.min(innerHeight, ...vus.filter(r => croise(r) && r.bottom > y).map(r => r.top)) - GAP - y];
  };
  g.style.removeProperty('right');
  let [y, place] = essai();
  const s = $('sos'), voulu = innerWidth > 900 ? Math.max(mini, (44 + 24 * Math.min(5, g._total || 3)) * ech) : mini;   // grand écran : assez de place pour 5 lignes
  if (place < voulu && s && shown(s) && innerWidth > 600) {
    const b = box(s), d = box(g).right - b.left + GAP;
    if (d > 0) { g.style.right = parseFloat(getComputedStyle(g).right) + d + 'px'; const e = essai(); if (e[1] > place) [y, place] = e; else g.style.removeProperty('right'); }
  }
  const m = g.querySelector('.mpb'), reste = place / ech - (m ? g.offsetHeight - m.offsetHeight : 0), ligne = m?.firstElementChild?.offsetHeight || 24;
  g._n = Math.max(3, Math.min(5, Math.floor(reste / ligne)));
  g.style.setProperty('--mpm', Math.max(3 * ligne, Math.min(reste, innerHeight * .5)) + 'px');
  g.style.top = y - (parseFloat(getComputedStyle(g).marginTop) || 0) + 'px';
}
function placeHaut() {
  const z = $('zbar'), hud = $('hud'), bd = $('bdo'), S = hud.style; if (!z) return;
  const free = shown(z) && !z.classList.contains('fl'), haut = shown(bd) && !bd.classList.contains('fl');
  hud.classList.remove('zbtop', 'zbas'); hud.classList.toggle('bdhaut', haut);
  if (haut) S.setProperty('--bb', box(bd).bottom + 'px');
  // carte déplacée avant de choisir le bandeau : elle ne reste pas dessous (sa place retenue ne change pas)
  const map = document.querySelector('#hud .mapbox');
  if (haut && shown(map) && map.classList.contains('fl') && !map.classList.contains('fldrag')) {
    const m = box(map), b = box(bd); if (m.left < b.right && m.right > b.left && m.top < b.bottom && m.bottom > b.top) map.style.top = b.bottom + GAP + 'px';
  }
  if (!free && !haut) return;
  const small = innerWidth <= 520 || innerHeight <= 500, base = Math.max(small ? 6 : 14, parseFloat(getComputedStyle(document.querySelector('#hud .top')).marginTop) + (small ? 6 : 14));
  if (!free) { S.setProperty('--zd', box(bd).bottom + GAP - base + 'px'); hud.classList.add('zbtop'); return; }
  const R = TOP.filter(k => k !== 'band' || !haut).map(k => PANELS().find(p => p[0] === k)?.[1]).filter(e => e && shown(e)).map(box);
  const H = z.offsetHeight, top = haut ? box(bd).bottom + GAP : base;
  let a = GAP, b = innerWidth - GAP;
  for (const r of R) if (r.top < top + H && r.bottom > top) { if (r.left + r.width / 2 < innerWidth / 2) a = Math.max(a, r.right + 12); else b = Math.min(b, r.left - 12); }
  let w = Math.min(small ? 260 : 380, b - a), x = Math.max(a, Math.min(b - w, (innerWidth - w) / 2)), y = top;
  const mid = w >= 170;
  if (!mid) {
    const c = [document.querySelector('#hud .meter'), bd].find(shown), m = c ? box(c) : { left: GAP, right: GAP, bottom: top, width: 0 }; x = m.left; y = m.bottom + GAP; b = innerWidth - GAP;
    for (const r of R) if (r.left > m.right && r.top < y + H && r.bottom > y) b = Math.min(b, r.left - GAP);
    w = Math.min(260, Math.max(m.width, b - x));
  }
  y = Math.max(0, Math.min(innerHeight - H, y));
  S.setProperty('--zl', x + 'px'); S.setProperty('--zt', y + 'px'); S.setProperty('--zw', w + 'px');
  S.setProperty('--zd', y + H + GAP - base + 'px'); S.setProperty('--zb', y + H + GAP + 'px');
  hud.classList.toggle('zbtop', mid); hud.classList.toggle('zbas', !mid);
}
// les boutons ne passent jamais sous le graphique : s'ils se touchent, ils se placent au-dessus (ou dessous, faute de place)
function separate() {
  const a = $('ctrls'), b = document.querySelector('#hud .bottom');
  if (!a || !b || !shown(a) || !shown(b)) return;
  if (!a.classList.contains('fl') && !b.classList.contains('fl')) return;   // places d'origine : la feuille de style s'en charge
  const A = a.getBoundingClientRect(), B = b.getBoundingClientRect();
  if (A.right <= B.left || A.left >= B.right || A.bottom <= B.top || A.top >= B.bottom) return;
  const up = B.top - GAP - A.height;
  put(a, A.left, up >= 0 ? up : B.bottom + GAP, 0);
}

// bandeau posé tout près de sa place d'origine (souvent un glissé involontaire) : il s'y remet, bien centré
const PRES = 30;
function recentre(el) {
  if (!shown(el) || !el.classList.contains('fl') || el.classList.contains('fldrag')) return;
  const x = el._fx, y = el._fy; clear(el);
  const r = el.getBoundingClientRect(); if (Math.abs(r.left - x) >= PRES || Math.abs(r.top - y) >= PRES) put(el, x, y);
}
export function applyPanels() {
  const cur = load()[orient()] || {};
  for (const [k, el] of PANELS()) {
    clear(el);
    const p = cur[k]; if (!p) continue;
    const w = p.w && wide(k) ? Math.min(p.w * innerWidth, innerWidth) : 0;
    put(el, p.x * innerWidth, p.y * innerHeight, w);
    if (p.b != null && shown(el)) put(el, p.x * innerWidth, innerHeight - p.b - el.offsetHeight, w);
  }
  recentre($('bdo')); measure(); separate(); placeZones();
  dispatchEvent(new Event('flpanels'));
}
// au premier déplacement, la fenêtre prise est figée là où elle est ; un compteur du haut fige aussi ses voisins (ils ne bougent pas)
function freeze(key) {
  const list = PANELS().filter(([k, el]) => (k === key || (TOP.includes(key) && TOP.includes(k))) && shown(el) && !el.classList.contains('fl')).map(([k, el]) => [k, el, el.getBoundingClientRect()]);
  for (const [k, el, r] of list) put(el, r.left, r.top, wide(k) ? r.width : 0);
}
function remember() {
  const all = load(), o = orient(), cur = all[o] || {};
  for (const [k, el] of PANELS()) {
    // fenêtre absente pour le moment (groupe, séance) ou jamais déplacée : on ne touche pas à ce qui est retenu
    if (!shown(el) || !el.classList.contains('fl')) continue;
    const r = el.getBoundingClientRect();
    cur[k] = { x: r.left / innerWidth, y: r.top / innerHeight, w: wide(k) ? r.width / innerWidth : 0 };
    if ((k === 'profile' || k === 'btns') && r.top + r.height / 2 > innerHeight / 2) cur[k].b = Math.max(0, innerHeight - r.bottom);
  }
  all[o] = cur; save(all);
}
export function resetPanels() {
  const all = load(); delete all.land; delete all.port; save(all); applyPanels();
}

export function initPanels() {
  for (const [k, el] of PANELS()) {
    el.classList.add('flp');
    let st = null, moved = false;
    el.addEventListener('pointerdown', (e) => {
      if (e.button > 0 || e.target.closest(NODRAG) || $('hud').classList.contains('feel')) return;
      st = { x0: e.clientX, y0: e.clientY, id: e.pointerId }; moved = false;
    }, true);
    el.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.id) return;
      if (!moved) {
        if (Math.hypot(e.clientX - st.x0, e.clientY - st.y0) < 10) return;
        moved = true; freeze(k);
        const r = el.getBoundingClientRect(); st.dx = st.x0 - r.left; st.dy = st.y0 - r.top;
        el.classList.add('fldrag'); $('ctrls').classList.remove('open');
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
      put(el, e.clientX - st.dx, e.clientY - st.dy, parseFloat(el.style.width) || 0);
    }, true);
    const end = () => { if (!st) return; st = null; if (moved) { el.classList.remove('fldrag'); separate(); placeZones(); remember(); if (k === 'band') applyPanels(); else dispatchEvent(new Event('flpanels')); } };
    el.addEventListener('pointerup', end, true); el.addEventListener('pointercancel', end, true);
    // un glissé n'est pas un clic : le bouton ou la carte sous le doigt ne réagit pas
    el.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  }
  // une fenêtre qui grandit (barre ☰ ouverte, compteurs revenus après le feeling) est ramenée dans l'écran
  if (window.ResizeObserver) {
    const ro = new ResizeObserver((list) => {
      for (const { target: el } of list) if (el.classList.contains('fl') && !el.classList.contains('fldrag') && el._fx != null) put(el, el._fx, el._fy, el._fw);
      recentre($('bdo'));
      measure(); placeZones();
      if (!document.querySelector('#hud .fldrag')) separate();
    });
    for (const [, el] of PANELS()) ro.observe(el);
  }
  addEventListener('resize', applyPanels);
  applyPanels();
}
