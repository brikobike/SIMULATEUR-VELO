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
  ['group', $('mplist')],
  ['wk', $('wk')],
  ['profile', document.querySelector('#hud .bottom')],
  ['btns', $('ctrls')],
].filter(p => p[1]);
const wide = (k) => k === 'profile' || k === 'btns';
// endroits où l'on ne commence pas un déplacement : la courbe du profil, la liste du groupe qui défile
const NODRAG = '#profile, #mplist .mpb';

const orient = () => (innerWidth >= innerHeight ? 'land' : 'port');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const save = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} };
const shown = (el) => el.getClientRects().length > 0;

function clear(el) {
  el.classList.remove('fl');
  for (const p of ['left', 'top', 'right', 'bottom', 'width', 'transform']) el.style.removeProperty(p);
}
function put(el, x, y, w) {
  const W = w || el.offsetWidth, H = el.offsetHeight;
  x = Math.max(0, Math.min(innerWidth - Math.min(W, innerWidth), x));
  y = Math.max(0, Math.min(innerHeight - Math.min(H, 40), y));
  el.classList.add('fl');
  el.style.left = x + 'px'; el.style.top = y + 'px';
  el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.transform = 'none';
  if (w) el.style.width = w + 'px';
}

export function applyPanels() {
  const cur = load()[orient()] || {};
  for (const [k, el] of PANELS()) {
    clear(el);
    const p = cur[k]; if (!p) continue;
    put(el, p.x * innerWidth, p.y * innerHeight, p.w ? Math.min(p.w * innerWidth, innerWidth) : 0);
  }
  dispatchEvent(new Event('flpanels'));
}
// au premier déplacement, toutes les fenêtres visibles sont figées là où elles sont : les autres ne bougent pas
function freezeAll() {
  const list = PANELS().filter(([, el]) => shown(el) && !el.classList.contains('fl')).map(([k, el]) => [k, el, el.getBoundingClientRect()]);
  for (const [k, el, r] of list) put(el, r.left, r.top, wide(k) ? r.width : 0);
}
function rememberAll() {
  const all = load(), o = orient(), cur = all[o] || {};
  for (const [k, el] of PANELS()) {
    if (!shown(el)) continue;   // fenêtre absente pour le moment (groupe, séance) : on garde sa place d'avant
    const r = el.getBoundingClientRect();
    cur[k] = { x: r.left / innerWidth, y: r.top / innerHeight, w: wide(k) ? r.width / innerWidth : 0 };
  }
  all[o] = cur; save(all);
}
export function resetPanels() {
  const all = load(); delete all.land; delete all.port; save(all); applyPanels();
}

export function initPanels() {
  for (const [, el] of PANELS()) {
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
        moved = true; freezeAll();
        const r = el.getBoundingClientRect(); st.dx = st.x0 - r.left; st.dy = st.y0 - r.top;
        el.classList.add('fldrag'); $('ctrls').classList.remove('open');
        try { el.setPointerCapture(e.pointerId); } catch (_) {}
      }
      e.preventDefault();
      put(el, e.clientX - st.dx, e.clientY - st.dy, parseFloat(el.style.width) || 0);
    }, true);
    const end = () => { if (!st) return; st = null; if (moved) { el.classList.remove('fldrag'); rememberAll(); dispatchEvent(new Event('flpanels')); } };
    el.addEventListener('pointerup', end, true); el.addEventListener('pointercancel', end, true);
    // un glissé n'est pas un clic : le bouton ou la carte sous le doigt ne réagit pas
    el.addEventListener('click', (e) => { if (moved) { e.stopPropagation(); e.preventDefault(); moved = false; } }, true);
  }
  addEventListener('resize', applyPanels);
  applyPanels();
}
