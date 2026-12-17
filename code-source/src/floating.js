// 11.02 (idée de Patrick) : fenêtres flottantes pendant la sortie.
// Bouton ✥ de la barre : mode « Placer les fenêtres » ; on fait glisser compteurs, stats, carte, groupe,
// séance, profil et barre de boutons où ils gênent le moins, ✕ cache une fenêtre, « Remettre » rétablit tout.
// Positions retenues séparément en portrait et en paysage (fractions de l'écran), pour toutes les versions
// (page web, Android, PC, Mac, iPhone : même page).
import { t } from './i18n.js';

const KEY = 'simvelo:panels';
const $ = (id) => document.getElementById(id);
const PANELS = () => [
  ['meter', document.querySelector('#hud .meter'), true],
  ['stats', document.querySelector('#hud .stats'), true],
  ['map', document.querySelector('#hud .mapbox'), true],
  ['group', $('mplist'), true],
  ['wk', $('wk'), true],
  ['profile', document.querySelector('#hud .bottom'), true],
  ['btns', $('ctrls'), false],          // la barre de boutons se déplace mais ne se cache pas (Menu, Terminer)
].filter(p => p[1]);

const orient = () => (innerWidth >= innerHeight ? 'land' : 'port');
const load = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
const save = (all) => { try { localStorage.setItem(KEY, JSON.stringify(all)); } catch (e) {} };

function clear(el) {
  el.classList.remove('fl', 'flhide');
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
  return [x, y];
}

export function applyPanels() {
  const all = load(), cur = all[orient()] || {};
  for (const [k, el] of PANELS()) {
    clear(el);
    const p = cur[k]; if (!p) continue;
    if (p.h) { el.classList.add('flhide'); continue; }
    put(el, p.x * innerWidth, p.y * innerHeight, p.w ? Math.min(p.w * innerWidth, innerWidth) : 0);
  }
  dispatchEvent(new Event('flpanels'));
}

let arranging = false, bar = null;
const wide = (k) => k === 'profile' || k === 'btns';
const shown = (el) => el.getClientRects().length > 0 && !el.classList.contains('flgone');
// on fige toutes les fenêtres visibles là où elles sont : en déplacer une ne fait pas bouger les autres
function freezeAll() {
  const list = PANELS().filter(([, el]) => shown(el)).map(([k, el]) => [k, el, el.getBoundingClientRect()]);
  for (const [k, el, r] of list) put(el, r.left, r.top, wide(k) ? r.width : 0);
}
function rememberAll() {
  const all = load(), o = orient(), cur = all[o] || {};
  for (const [k, el] of PANELS()) {
    if (el.classList.contains('flgone')) { cur[k] = { h: 1 }; continue; }
    if (!shown(el)) continue;   // fenêtre absente pour le moment (groupe, séance) : on garde sa place d'avant
    const r = el.getBoundingClientRect();
    cur[k] = { x: r.left / innerWidth, y: r.top / innerHeight, w: wide(k) ? r.width / innerWidth : 0 };
  }
  all[o] = cur; save(all);
}
export function resetPanels() {
  const all = load(); delete all.land; delete all.port; save(all); applyPanels();
}

function startArrange() {
  arranging = true; const hud = $('hud'); hud.classList.add('arr'); $('ctrls').classList.remove('open');
  for (const [k, el, canHide] of PANELS()) {
    el.classList.remove('flhide');
    if (canHide && !el.querySelector(':scope > .flx')) {
      const x = document.createElement('button'); x.type = 'button'; x.className = 'flx'; x.textContent = '✕'; x.setAttribute('aria-label', t('Cacher cette fenêtre'));
      x.addEventListener('pointerdown', (e) => e.stopPropagation());
      x.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); el.classList.toggle('flgone'); rememberAll(); });
      el.appendChild(x);
    }
  }
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'flbar'; bar.className = 'glass';
    bar.innerHTML = `<span></span><button type="button" data-f="reset"></button><button type="button" data-f="ok"></button>`;
    bar.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.f === 'reset') { for (const [, el] of PANELS()) el.classList.remove('flgone'); resetPanels(); freezeAll(); } else stopArrange(); });
    document.body.appendChild(bar);
  }
  bar.children[0].textContent = t('Faites glisser les fenêtres · ✕ pour en cacher une');
  bar.children[1].textContent = '↺ ' + t('Tout remettre');
  bar.children[2].textContent = '✓ OK';
  bar.hidden = false;
  // une fenêtre cachée réapparaît en pointillés pendant le placement (✕ de nouveau ou glisser pour la garder)
  const cur = load()[orient()] || {};
  for (const [k, el] of PANELS()) if (cur[k]?.h) el.classList.add('flgone');
  freezeAll();
}
function stopArrange() {
  arranging = false; $('hud').classList.remove('arr'); if (bar) bar.hidden = true;
  for (const [, el] of PANELS()) { el.querySelector(':scope > .flx')?.remove(); el.classList.remove('flgone'); }
  applyPanels();
}
export const isArranging = () => arranging;
export function toggleArrange() { arranging ? stopArrange() : startArrange(); }

export function initPanels() {
  for (const [k, el] of PANELS()) {
    let st = null;
    el.classList.add('flp');
    el.addEventListener('pointerdown', (e) => {
      if (!arranging || e.target.closest('.flx')) return;
      e.preventDefault(); e.stopPropagation();
      const r = el.getBoundingClientRect();
      st = { dx: e.clientX - r.left, dy: e.clientY - r.top, w: r.width };
      el.classList.remove('flgone', 'flhide');
      put(el, r.left, r.top, st.w); el.classList.add('fldrag');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
    }, true);
    el.addEventListener('pointermove', (e) => { if (st) { e.preventDefault(); put(el, e.clientX - st.dx, e.clientY - st.dy, st.w); } }, true);
    const end = () => { if (!st) return; st = null; el.classList.remove('fldrag'); rememberAll(); dispatchEvent(new Event('flpanels')); };
    el.addEventListener('pointerup', end, true); el.addEventListener('pointercancel', end, true);
    // pendant le placement, aucun appui ne déclenche les boutons ou le profil
    el.addEventListener('click', (e) => { if (arranging && !e.target.closest('.flx')) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  addEventListener('resize', () => { if (!arranging) applyPanels(); });
  applyPanels();
}
