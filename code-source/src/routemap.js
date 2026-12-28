// Carte du parcours en plein écran avant de le choisir (demande Patrick, 10.93)
// Carte maison sur <canvas> (pas de bibliothèque) : fonds Plan IGN / photo IGN en France, OpenStreetMap ailleurs,
// tracé complet, départ / arrivée, repères kilométriques, profil d'altitude relié à la carte.
import { t, LOCALE } from './i18n.js';
import { dessinGoutte } from './rue.js';

const fmt = (v, d = 0) => v.toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
const R = 6371000, rad = Math.PI / 180;
const hav = (a, b) => 2 * R * Math.asin(Math.sqrt(Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2));
// Web Mercator, en pixels du niveau 0 (monde = 256 px)
const mx = (lon) => (lon + 180) / 360 * 256;
const my = (lat) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * rad); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
const inFrance = (b) => b.s > 41.2 && b.n < 51.2 && b.w > -5.3 && b.e < 9.7;
const IGN = (layer, fmtImg) => (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=${fmtImg}&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
const SRC = {
  plan: { url: IGN('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), max: 18, att: '© IGN – Plan IGN' },
  photo: { url: IGN('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), max: 19, att: '© IGN – photographies aériennes' },
  osm: { url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, max: 19, att: '© les contributeurs d\'OpenStreetMap' },
};

let ui = null;
function build() {
  const st = document.createElement('style');
  st.textContent = `#rmap{position:fixed;inset:0;z-index:45;display:flex;flex-direction:column;background:#0c1418;color:#f3f5f2}
#rmap[hidden]{display:none}#rmapHead{display:flex;align-items:center;gap:10px;padding:8px 12px;background:rgba(10,18,22,.92);border-bottom:1px solid rgba(255,255,255,.12)}
#rmapTitle{flex:1;min-width:0}#rmapName{font-weight:700;font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}#rmapStats{font-size:14px;color:#a9b6b8}
#rmap button{width:auto;margin:0}#rmapClose{min-height:44px;padding:0 14px}
#rmapWrap{position:relative;flex:1;min-height:0;touch-action:none;cursor:grab;background:#1a2a30}#rmapWrap.drag{cursor:grabbing}#rmapCv{position:absolute;inset:0;width:100%;height:100%}
#rmapCtl{position:absolute;right:10px;top:10px;display:flex;flex-direction:column;gap:6px}#rmapCtl button{min-height:42px;min-width:42px;padding:0 10px;font-size:20px}
#rmapAtt{position:absolute;left:6px;bottom:4px;font-size:11px;color:#222;background:rgba(255,255,255,.75);padding:1px 5px;border-radius:4px;pointer-events:none}
#rmapMsg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);background:rgba(10,18,22,.85);padding:10px 16px;border-radius:10px;font-size:16px}
#rmapProf{position:relative;height:110px;flex:none;background:#101c21;border-top:1px solid rgba(255,255,255,.12);touch-action:none}#rmapPcv{width:100%;height:100%;display:block}
#rmapFoot{display:flex;gap:10px;padding:10px 12px;background:rgba(10,18,22,.92)}#rmapFoot button{flex:1;min-height:52px}#rmapGo[disabled]{opacity:.6}
/* pendant la sortie : sous le bouton SOS (z 20) et ses fenêtres ; commandes à gauche, SOS est à droite */
#rmap.sortie{z-index:19}#rmap.sortie #rmapCtl{right:auto;left:10px}#rmap.sortie #rmapGo,#rmap:not(.sortie) #rmapMe{display:none}#rmap.sortie #rmapStats{font-size:15px;color:#f3f5f2;font-variant-numeric:tabular-nums}#rmapMe.on{border-color:#ff4f6d}
#rmap.sortie #rmapClose{min-width:52px;min-height:48px;font-size:22px}
@media (max-height:500px){#rmap.sortie #rmapCtl{flex-direction:row}#rmap.sortie #rmapFoot{display:none}}
@media (max-width:520px){#rmapFoot button{font-size:16px}}@media (max-height:500px){#rmapProf{height:80px}#rmapFoot{padding:6px 12px}#rmapFoot button{min-height:44px}}`;
  document.head.append(st);
  const d = document.createElement('div'); d.id = 'rmap'; d.hidden = true; d.setAttribute('role', 'dialog');
  d.innerHTML = `<div id="rmapHead"><div id="rmapTitle"><div id="rmapName"></div><div id="rmapStats"></div></div><button type="button" class="dev" id="rmapClose">✕</button></div>
<div id="rmapWrap"><canvas id="rmapCv"></canvas><div id="rmapCtl"><button type="button" class="dev" id="rmapIn">+</button><button type="button" class="dev" id="rmapOut">−</button><button type="button" class="dev" id="rmapFit">⤢</button><button type="button" class="dev" id="rmapMe">🎯</button><button type="button" class="dev" id="rmapLay"></button></div><div id="rmapAtt"></div><div id="rmapMsg" hidden></div></div>
<div id="rmapProf"><canvas id="rmapPcv"></canvas></div>
<div id="rmapFoot"><button type="button" class="dev" id="rmapBack"></button><button type="button" id="rmapGo"></button></div>`;
  document.body.append(d);
  const $ = (id) => d.querySelector('#' + id);
  ui = { d, $, cv: $('rmapCv'), pcv: $('rmapPcv'), wrap: $('rmapWrap'), tiles: new Map(), st: null };
  $('rmapClose').title = t('Fermer'); $('rmapIn').title = t('Zoomer'); $('rmapOut').title = t('Dézoomer'); $('rmapFit').title = t('Voir tout le parcours'); $('rmapMe').title = t('Me suivre sur la carte');
  $('rmapClose').onclick = closeRouteMap; $('rmapBack').onclick = closeRouteMap;
  addEventListener('popstate', hide);   // bouton Retour du téléphone
  addEventListener('keydown', (e) => { if (!d.hidden && e.key === 'Escape') closeRouteMap(); });
  $('rmapIn').onclick = () => zoomAt(1, ui.W / 2, ui.H / 2);
  $('rmapOut').onclick = () => zoomAt(-1, ui.W / 2, ui.H / 2);
  $('rmapFit').onclick = () => { anim++; fit(); if (ui.st.ride) suivre(true); draw(); };
  $('rmapMe').onclick = () => { const s = ui.st; if (!s?.pos) return; suivre(true); zoomAt(Math.max(s.z, s.fz + 1, 14) - s.z, ui.W / 2, ui.H / 2); };
  $('rmapLay').onclick = () => { const s = ui.st; s.layer = s.layer === 'plan' ? 'photo' : 'plan'; layBtn(); draw(); };
  $('rmapGo').onclick = async () => { const s = ui.st; if (!s?.onGo) return; const b = $('rmapGo'); b.disabled = true; b.textContent = t('Chargement…'); try { await s.onGo(); closeRouteMap(); } catch (e) { msg(e.message); b.disabled = false; b.textContent = s.goTxt; } };
  // déplacement / zoom à la souris et aux doigts
  const pts = new Map(); let pinch = null, moved = 0, lastTap = 0;
  ui.wrap.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; ui.wrap.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; ui.wrap.classList.add('drag');
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: ui.st.z }; } });
  ui.wrap.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); if (!p) return; const s = ui.st, dx = e.clientX - p[0], dy = e.clientY - p[1];
    if (pts.size === 1) { if (moved > 6) suivre(false); const k = 2 ** s.z; s.cx -= dx / k; s.cy -= dy / k; moved += Math.abs(dx) + Math.abs(dy); }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], r = ui.wrap.getBoundingClientRect(); const nd = Math.hypot(a[0] - b[0], a[1] - b[1]); suivre(false);
      setZoom(pinch.z + Math.log2(nd / pinch.d), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); moved = 99; }
    draw();
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) ui.wrap.classList.remove('drag');
    if (e.type === 'pointerup' && moved < 6 && !e.target.closest('button')) { const now = Date.now(); if (now - lastTap < 350) { suivre(false); const r = ui.wrap.getBoundingClientRect(); zoomAt(1, e.clientX - r.left, e.clientY - r.top); lastTap = 0; } else lastTap = now; } };
  ui.wrap.addEventListener('pointerup', up); ui.wrap.addEventListener('pointercancel', up);
  ui.wrap.addEventListener('wheel', (e) => { e.preventDefault(); suivre(false); const r = ui.wrap.getBoundingClientRect(); setZoom(ui.st.z - e.deltaY * 0.0025, e.clientX - r.left, e.clientY - r.top); draw(); }, { passive: false });
  // profil : le doigt sur le profil montre l'endroit sur la carte
  const prof = (e) => { const s = ui.st; if (!s) return; const r = ui.pcv.getBoundingClientRect(); s.hover = Math.max(0, Math.min(1, (e.clientX - r.left - 6) / (r.width - 12))) * s.total; draw(); };
  $('rmapProf').addEventListener('pointerdown', (e) => { $('rmapProf').setPointerCapture(e.pointerId); prof(e); });
  $('rmapProf').addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'mouse') prof(e); });
  $('rmapProf').addEventListener('pointerleave', () => { if (ui.st) { ui.st.hover = null; draw(); } });
  addEventListener('resize', () => { if (!d.hidden && ui.st) { size(); refit(); draw(); } });
}
function msg(s) { const m = ui.$('rmapMsg'); m.textContent = s || ''; m.hidden = !s; }
// carte ouverte pendant la sortie : elle reste centrée sur le cycliste tant qu'on ne la déplace pas au doigt
function suivre(on) { const s = ui.st; if (!s?.ride) return; s.follow = on; ui.$('rmapMe').classList.toggle('on', on); }
// vue entière : centre du parcours ; en zoomant, la carte glisse vers le cycliste
function centrer(s) { if (!s.follow || !s.pos) return; const f = Math.max(0, Math.min(1, s.z - s.fz)); s.cx = s.fcx + (s.pos.x - s.fcx) * f; s.cy = s.fcy + (s.pos.y - s.fcy) * f; }
function refit() { const s = ui.st, z = s.z, cx = s.cx, cy = s.cy, zoome = s.ride && z > s.fz + 0.01; fit(); if (zoome && z > s.fz) { s.z = z; s.cx = cx; s.cy = cy; } }
function layBtn() { const s = ui.st, b = ui.$('rmapLay'); b.hidden = !s.france; b.textContent = s.layer === 'plan' ? '🛰️' : '🗺️'; b.title = s.layer === 'plan' ? t('Vue photo') : t('Vue plan'); }
// Toiles neuves à chaque ouverture (12.83) : quand un iPad reprend la mémoire graphique à la page, une toile déjà créée peut rester
// vide pour toujours (deux utilisateurs, 2026-12-28 : grande carte et graphique noirs). Contrôle : un point peint doit se relire.
let noter = () => {}; export const routeMapJournal = (f) => { noter = f; };
function toilesNeuves() { for (const k of ['cv', 'pcv']) { const a = ui[k], n = document.createElement('canvas'); n.id = a.id; a.width = a.height = 0; a.replaceWith(n); ui[k] = n; } }
const vivante = (c) => { try { const g = c.getContext('2d'); if (!g || g.isContextLost?.()) return false; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); const ok = g.getImageData(0, 0, 1, 1).data[3] === 255; g.clearRect(0, 0, 1, 1); return ok; } catch (e) { return false; } };
function ouvrirToiles() {
  for (const maxi of [2.5, 1.5, 1]) {   // toujours vide : plus petite, elle demande moins de mémoire
    toilesNeuves(); size(maxi); if (vivante(ui.cv) && vivante(ui.pcv)) { if (maxi < 2.5) noter(`grande carte réduite (densité ${maxi}), mémoire graphique insuffisante`); return true; }
  }
  noter('grande carte impossible à dessiner : toiles vides'); return false;
}
// mémoire graphique rendue pendant que la carte est ouverte : on la redessine sur des toiles neuves
export function routeMapRefaire() { if (!routeMapOpen()) return; if (ouvrirToiles()) { refit(); draw(); } else closeRouteMap(); }
function size(maxi = ui.maxi || 2.5) {
  ui.maxi = maxi;
  const dpr = Math.min(devicePixelRatio || 1, maxi);
  for (const c of [ui.cv, ui.pcv]) { const r = c.getBoundingClientRect(); c.width = Math.max(1, Math.round(r.width * dpr)); c.height = Math.max(1, Math.round(r.height * dpr)); }
  ui.dpr = dpr; ui.W = ui.cv.width / dpr; ui.H = ui.cv.height / dpr;
}
function setZoom(z, px, py) {   // zoom autour du point écran (px, py)
  const s = ui.st, k0 = 2 ** s.z; z = Math.max(Math.max(1, s.fz - 1.5), Math.min(s.src().max + 1, z));
  const wx = s.cx + (px - ui.W / 2) / k0, wy = s.cy + (py - ui.H / 2) / k0, k = 2 ** z;
  s.z = z; s.cx = wx - (px - ui.W / 2) / k; s.cy = wy - (py - ui.H / 2) / k;
  // en dézoomant on ne perd jamais le tracé : en dessous du cadrage complet, la carte revient sur le parcours
  if (z <= s.fz + 0.01) { s.cx = s.fcx; s.cy = s.fcy; }
  else if (z < s.fz + 1) { const f = z - s.fz; s.cx = s.fcx + (s.cx - s.fcx) * f; s.cy = s.fcy + (s.cy - s.fcy) * f; }
}
let anim = 0;
function zoomAt(dz, px, py) {
  const s = ui.st, z0 = s.z, z1 = Math.max(1, dz % 1 ? z0 + dz : Math.round(z0 + dz)), t0 = performance.now(), id = ++anim, base = { z: s.z, cx: s.cx, cy: s.cy };
  // setZoom part de l'état de départ à chaque image (zoom absolu)
  const run = (now) => { if (id !== anim || !ui.st) return; const f = Math.min(1, (now - t0) / 220), e = f * (2 - f); Object.assign(s, base); setZoom(z0 + (z1 - z0) * e, px, py); draw(); if (f < 1) requestAnimationFrame(run); };
  requestAnimationFrame(run);
}
function fit() {
  const s = ui.st, b = s.box, pad = 36;
  const w = Math.max(1e-6, mx(b.e) - mx(b.w)), h = Math.max(1e-6, my(b.s) - my(b.n));
  s.z = Math.max(1, Math.min(16, Math.log2(Math.min((ui.W - pad * 2) / w, (ui.H - pad * 2) / h))));
  s.cx = (mx(b.e) + mx(b.w)) / 2; s.cy = (my(b.s) + my(b.n)) / 2;
  s.fz = s.z; s.fcx = s.cx; s.fcy = s.cy;
}
function tile(src, key, z, x, y) {
  let im = ui.tiles.get(key);
  if (!im) {
    im = new Image(); im.decoding = 'async'; im.ok = false; im.bad = false;
    im.onload = () => { im.ok = true; draw(); };
    im.onerror = () => { im.bad = true; draw(); };
    im.src = src.url(z, x, y); ui.tiles.set(key, im);
    if (ui.tiles.size > 600) for (const k of [...ui.tiles.keys()].slice(0, 200)) ui.tiles.delete(k);
  }
  return im;
}
let raf = 0;
function draw() { if (!raf) raf = requestAnimationFrame(() => { raf = 0; drawNow(); }); }
function drawNow() {
  const s = ui.st; if (!s || ui.d.hidden) return;
  const c = ui.cv.getContext('2d'), dpr = ui.dpr, W = ui.W, H = ui.H, k = (centrer(s), 2 ** s.z);
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.fillStyle = '#a9d3e9'; c.fillRect(0, 0, W, H);   // bleu mer : le Plan IGN est transparent hors de sa zone
  const src = s.src(), zt = Math.max(1, Math.min(src.max, Math.round(s.z + (dpr > 1.4 ? 0.6 : 0)))), n = 2 ** zt, ts = 256 * k / n;
  const x0 = (s.cx - W / 2 / k) * n / 256, y0 = (s.cy - H / 2 / k) * n / 256;
  let fails = 0, all = 0;
  for (let ty = Math.floor(y0); ty < y0 + H / ts; ty++) {
    if (ty < 0 || ty >= n) continue;
    for (let tx = Math.floor(x0); tx < x0 + W / ts; tx++) {
      const wx = ((tx % n) + n) % n, sx = (tx - x0) * ts, sy = (ty - y0) * ts; all++;
      // vue large (≤ niveau 9) : le Plan IGN est blanc hors de France (Italie, Espagne…) → OpenStreetMap, IGN en secours
      const ign = tile(src, s.layer + s.fb + '/' + zt + '/' + wx + '/' + ty, zt, wx, ty);
      const osm = s.france && (zt <= 9 && s.layer === 'plan' || ign.bad) ? tile(SRC.osm, 'osm/' + zt + '/' + wx + '/' + ty, zt, wx, ty) : null;
      let im = osm && !osm.bad ? osm : ign;
      if (im === osm && !osm.ok) { if (ign.ok) im = ign; }
      if (im.ok) c.drawImage(im, sx, sy, ts + 0.5, ts + 0.5);
      else { if (im.bad) fails++; // en attendant : la tuile d'un niveau au-dessus, agrandie
        for (let u = 1; u <= 6; u++) {
          const p = ui.tiles.get(s.layer + s.fb + '/' + (zt - u) + '/' + (wx >> u) + '/' + (ty >> u)), m = 2 ** u, q = 256 / m;
          if (p?.ok) { c.drawImage(p, (wx % m) * q, (ty % m) * q, q, q, sx, sy, ts + 0.5, ts + 0.5); break; }
        } }
    }
  }
  ui.$('rmapAtt').textContent = s.france && s.layer === 'plan' && zt <= 9 ? SRC.osm.att + ' · ' + src.att : src.att;
  if (all && fails === all) { c.fillStyle = '#1a2a30'; c.fillRect(0, 0, W, H); }
  msg(all && fails === all ? t('Fond de carte indisponible (pas de réseau ?) : le tracé reste affiché.') : '');
  // tracé
  const P = s.pts, sp = (i) => [(P[i][3] - s.cx) * k + W / 2, (P[i][4] - s.cy) * k + H / 2];
  // morceau i0..i1 sans trou (un tronçon absent de l'appareil laisse un trou) ; s.fait = partie déjà passée, en gris
  const line = (w, col, d0 = -1, d1 = Infinity) => { c.beginPath(); for (const [i0, i1] of s.pieces) { let last = null; for (let i = i0; i <= i1; i++) { if (P[i][5] < d0 || P[i][5] > d1) continue; const q = sp(i); if (last && Math.abs(q[0] - last[0]) + Math.abs(q[1] - last[1]) < 1.2 && i < i1) continue; if (!last) c.moveTo(q[0], q[1]); else c.lineTo(q[0], q[1]); last = q; } } c.lineWidth = w; c.strokeStyle = col; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
  // cours d'eau (12.63), sous le tracé : les rivières de loin, les ruisseaux de près
  const lieuxEau = [], zoom = s.z;
  if (s.eau) {
    c.lineJoin = c.lineCap = 'round';
    for (const l of s.eau.lignes) {
      if (zoom < (l.w >= 15 ? 8 : l.w >= 9 ? 10.5 : l.name ? 12 : 13.5)) continue;
      const X = (q) => (q[0] - s.cx) * k + W / 2, Y = (q) => (q[1] - s.cy) * k + H / 2; if (X(l.box) > W || X(l.box.slice(2)) < 0 || Y(l.box) > H || Y(l.box.slice(2)) < 0) continue;
      c.beginPath(); let last = null, best = null;
      l.p.forEach((q, i) => { const x = X(q), y = Y(q); if (last && i < l.p.length - 1 && Math.abs(x - last[0]) + Math.abs(y - last[1]) < 1.5) return; last ? c.lineTo(x, y) : c.moveTo(x, y); last = [x, y]; if (x > 60 && x < W - 60 && y > 20 && y < H - 20) { const d = Math.abs(x - W / 2) + Math.abs(y - H / 2); if (!best || d < best[2]) best = [x, y, d]; } });
      c.lineWidth = Math.max(l.w >= 9 ? 2.5 : 1.6, l.w * k / s.mPerPx0); c.strokeStyle = 'rgba(46,134,199,.8)'; c.stroke();
      if (best && l.name && zoom >= (l.w >= 15 ? 11 : 13)) lieuxEau.push([best[0], best[1], l.name]);
    }
  }
  line(8, 'rgba(255,255,255,.95)'); if (s.pos) line(4.5, '#5f6c78', -1, s.pos.d); line(4.5, '#e5321b', s.pos ? s.pos.d : -1);
  // flèches de sens
  c.fillStyle = '#fff';
  const every = Math.max(s.total / 60, 170 * s.mPerPx0 / k);   // une flèche tous les ~170 px à l'écran
  for (let d = every / 2, i = 1; d < s.total; d += every) {
    while (i < P.length - 1 && P[i][5] < d) i++;
    if (P[i][6] !== P[i - 1][6]) continue;
    const a = sp(i - 1), b = sp(i), ang = Math.atan2(b[1] - a[1], b[0] - a[0]), f = (d - P[i - 1][5]) / Math.max(1e-6, P[i][5] - P[i - 1][5]);
    const x = a[0] + (b[0] - a[0]) * f, y = a[1] + (b[1] - a[1]) * f;
    if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    c.save(); c.translate(x, y); c.rotate(ang); c.beginPath(); c.moveTo(4, 0); c.lineTo(-3, -3.2); c.lineTo(-3, 3.2); c.closePath(); c.fill(); c.restore();
  }
  // ponts du parcours : deux parapets de chaque côté du tracé
  if (s.eau && zoom >= 11.5) for (const b of s.eau.ponts) {
    const E = (q) => [(q[0] - s.cx) * k + W / 2, (q[1] - s.cy) * k + H / 2], A = E(b.a), B = E(b.b), mxx = (A[0] + B[0]) / 2, my2 = (A[1] + B[1]) / 2; if (mxx < -20 || my2 < -20 || mxx > W + 20 || my2 > H + 20) continue;
    if (zoom < 13 && b.L < 25) continue;
    const l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, ux = (B[0] - A[0]) / l, uy = (B[1] - A[1]) / l, h = Math.max(6, l / 2);
    for (const [w, col] of [[5, '#fff'], [2.6, '#1c2b33']]) { c.lineWidth = w; c.strokeStyle = col; c.lineCap = 'round'; for (const q of [-1, 1]) { const ox = -uy * 7 * q, oy = ux * 7 * q; c.beginPath(); c.moveTo(mxx - ux * (h + 3) + ox * 1.55, my2 - uy * (h + 3) + oy * 1.55); c.lineTo(mxx - ux * h + ox, my2 - uy * h + oy); c.lineTo(mxx + ux * h + ox, my2 + uy * h + oy); c.lineTo(mxx + ux * (h + 3) + ox * 1.55, my2 + uy * (h + 3) + oy * 1.55); c.stroke(); } }
    if (b.name && zoom >= 14) lieuxEau.unshift([mxx, my2 - 24, t('Pont') + ' · ' + b.name]);
  }
  // repères kilométriques
  // bornes : pas plus d'une tous les ~90 px, et jamais l'une sur l'autre (route qui revient près d'elle-même)
  const mk = s.total / (s.kmShown * 1000);   // km affiché → mètres de tracé
  const kmStep = [1, 2, 5, 10, 20, 25, 50, 100, 200].find(v => v * 1000 * mk * k / s.mPerPx0 > 90) || 500;
  c.font = '600 12px system-ui,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  const taken = [sp(0), sp(P.length - 1)].map(([x, y]) => [x - 14, y - 14, x + 14, y + 14]);
  for (let km = kmStep, i = 1; km * 1000 * mk < s.total - kmStep * 300 * mk; km += kmStep) {
    while (i < P.length - 1 && P[i][5] < km * 1000 * mk) i++;
    if (P[i][6] !== P[i - 1][6] && P[i][5] - km * 1000 * mk > 500) continue;   // borne dans un tronçon absent
    const [x, y] = sp(i); if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const txt = fmt(km), w = c.measureText(txt).width + 10, bx = [x - w / 2 - 3, y - 12, x + w / 2 + 3, y + 12];
    if (taken.some(r => bx[0] < r[2] && bx[2] > r[0] && bx[1] < r[3] && bx[3] > r[1])) continue;
    taken.push(bx);
    c.fillStyle = 'rgba(16,28,33,.88)'; c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, y - 9, w, 18, 9) : c.rect(x - w / 2, y - 9, w, 18); c.fill();
    c.fillStyle = '#fff'; c.fillText(txt, x, y + 0.5);
  }
  // lieux connus (11.72) : les plus importants d'abord, le nom seulement s'il ne recouvre rien
  c.font = '600 12px system-ui,sans-serif'; c.textAlign = 'left';
  // pendant la sortie : rien d'écrit sous les boutons ni sous SOS ; sur petit écran, parcours entier = points seuls, sans noms par-dessus le tracé
  const noms = !s.ride || s.z > s.fz + 0.7 || Math.min(W, H) > 450;
  if (s.ride) { const w0 = ui.wrap.getBoundingClientRect(); for (const e of [ui.$('rmapCtl'), document.getElementById('sos')]) { const r = e?.getBoundingClientRect(); if (r?.width) taken.push([r.left - w0.left - 4, r.top - w0.top - 4, r.right - w0.left + 4, r.bottom - w0.top + 4]); } }
  const dots = s.sights.map(q => [(q.x - s.cx) * k + W / 2, (q.y - s.cy) * k + H / 2]), over = (l, u, w, x, y) => dots.some(([a, b]) => (a !== x || b !== y) && a > l - 4 && a < l + w + 4 && b > u - 4 && b < u + 22);
  for (const q of s.sights) {
    const x = (q.x - s.cx) * k + W / 2, y = (q.y - s.cy) * k + H / 2; if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
    const w = c.measureText(q.n).width + 22;
    // à droite du point, sinon à gauche ou en biais, sans couvrir les autres points (le Moulin Mattei tombe sur la borne du km 40)
    const at = noms && [[x - 7, y - 9, 9], [x - w + 7, y - 9, 0], [x + 10, y - 27, 0], [x + 10, y + 9, 0], [x - w - 10, y - 27, 0], [x - w - 10, y + 9, 0]]
      .find(([l, u]) => l > 0 && l + w < W && !over(l, u, w, x, y) && !taken.some(r => l < r[2] && l + w > r[0] && u < r[3] && u + 18 > r[1]));
    if (at) {
      const [l, u] = at; taken.push([l, u, l + w, u + 18]);
      c.fillStyle = 'rgba(107,63,29,.92)'; c.beginPath(); c.roundRect ? c.roundRect(l, u, w, 18, 9) : c.rect(l, u, w, 18); c.fill();
      c.fillStyle = '#fff'; c.fillText(q.n, l + (at[2] ? 16 : u === y - 9 ? 7 : 11), u + 9.5);
    }
    c.fillStyle = '#fff'; c.strokeStyle = '#6b3f1d'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, 4, 0, 7); c.fill(); c.stroke();
  }
  // points d'eau (12.77) : eau potable en bleu plein, simple fontaine en blanc ; de loin, seulement l'eau potable et sans les serrer
  { const mis = [], R0 = zoom >= 13 ? 7 : 5; for (const q of s.font.slice().sort((a, b) => b.k - a.k)) { if (q.k !== 2 && zoom < 13) continue; const x = (q.x - s.cx) * k + W / 2, y = (q.y - s.cy) * k + H / 2; if (x < -10 || y < -10 || x > W + 10 || y > H + 20 || mis.some(m => Math.hypot(m[0] - x, m[1] - y) < R0 * 2.4)) continue; mis.push([x, y]); c.fillStyle = q.k === 2 ? '#fff' : '#0d5eaf'; dessinGoutte(c, x, y, R0); c.fillStyle = q.k === 2 ? '#0d5eaf' : '#fff'; dessinGoutte(c, x, y, R0 - 1.8); } }
  // noms des cours d'eau et des ponts, là où il reste de la place
  { c.font = 'italic 600 12px system-ui,sans-serif'; const vus = new Set();
    for (const [x, y, n] of lieuxEau) { const w = c.measureText(n).width, bx = [x - w / 2 - 5, y - 10, x + w / 2 + 5, y + 10]; if (vus.has(n) || taken.some(r => bx[0] < r[2] && bx[2] > r[0] && bx[1] < r[3] && bx[3] > r[1])) continue; vus.add(n); taken.push(bx); c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = 'rgba(255,255,255,.92)'; c.strokeText(n, x - w / 2, y); c.fillStyle = '#17598c'; c.fillText(n, x - w / 2, y); } }
  c.textAlign = 'center';
  // départ / arrivée
  const pin = (i, col, lab) => { const [x, y] = sp(i); c.beginPath(); c.arc(x, y, 11, 0, Math.PI * 2); c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); c.fillStyle = '#fff'; c.font = '700 12px system-ui,sans-serif'; c.fillText(lab, x, y + 0.5); };
  if (s.loop) pin(0, '#1f8a3a', '⟳'); else { if (s.arrivee) pin(P.length - 1, '#111', '🏁'); if (s.depart) pin(0, '#1f8a3a', t('D')); }
  if (s.pos) { const x = (s.pos.x - s.cx) * k + W / 2, y = (s.pos.y - s.cy) * k + H / 2; c.beginPath(); c.arc(x, y, 17, 0, 7); c.fillStyle = 'rgba(255,79,109,.3)'; c.fill(); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fillStyle = '#ff4f6d'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke(); c.beginPath(); c.arc(x, y, 11, 0, 7); c.lineWidth = 1.5; c.strokeStyle = '#111'; c.stroke(); }
  // point montré depuis le profil
  if (s.hover != null) {
    let i = 1; while (i < P.length - 1 && P[i][5] < s.hover) i++;
    const [x, y] = sp(i); c.beginPath(); c.arc(x, y, 8, 0, Math.PI * 2); c.fillStyle = '#f4d35e'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#111'; c.stroke();
  }
  drawProfile();
}
function drawProfile() {
  const s = ui.st, c = ui.pcv.getContext('2d'), dpr = ui.dpr, W = ui.pcv.width / dpr, H = ui.pcv.height / dpr, P = s.pts;
  c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  if (!s.hasEle) { c.fillStyle = '#a9b6b8'; c.font = '14px system-ui,sans-serif'; c.textAlign = 'center'; c.fillText(t('Altitude inconnue'), W / 2, H / 2); return; }
  const L = 6, Rr = 6, T = 18, B = 16, lo = s.eMin - 10, hi = Math.max(s.eMax + 10, lo + 60);
  const X = (d) => L + d / s.total * (W - L - Rr), Y = (e) => T + (1 - (e - lo) / (hi - lo)) * (H - T - B);
  const g = c.createLinearGradient(0, T, 0, H - B); g.addColorStop(0, 'rgba(229,50,27,.75)'); g.addColorStop(1, 'rgba(229,50,27,.12)');
  const st = Math.max(1, Math.floor(P.length / (W * 1.5)));
  const courbe = (i0, i1, first) => { for (let i = i0; i < i1; i += st) { const x = X(P[i][5]), y = Y(P[i][2]); i === i0 && first ? c.moveTo(x, y) : c.lineTo(x, y); } c.lineTo(X(P[i1][5]), Y(P[i1][2])); };
  c.fillStyle = g; c.strokeStyle = '#ff6a4d'; c.lineWidth = 1.5;
  for (const [i0, i1] of s.pieces) {
    c.beginPath(); c.moveTo(X(P[i0][5]), H - B); courbe(i0, i1, false); c.lineTo(X(P[i1][5]), H - B); c.closePath(); c.fill();
    c.beginPath(); courbe(i0, i1, true); c.stroke();
  }
  if (s.pos) { const x = X(s.pos.d); c.fillStyle = 'rgba(12,20,24,.5)'; c.fillRect(X(0), T, x - X(0), H - B - T); c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(x, T - 2); c.lineTo(x, H - B); c.stroke(); c.fillStyle = '#ff4f6d'; c.beginPath(); c.arc(x, Math.max(T, Math.min(H - B, Y(s.pos.e))), 5, 0, 7); c.fill(); c.stroke(); }
  c.fillStyle = '#a9b6b8'; c.font = '11px system-ui,sans-serif'; c.textBaseline = 'alphabetic';
  c.textAlign = 'left'; c.fillText(t('{a} m → {b} m', { a: fmt(s.eMin), b: fmt(s.eMax) }), L, 12);
  c.textAlign = 'right'; c.fillText(fmt(s.kmShown, 1) + ' km', W - Rr, H - 3); c.textAlign = 'left'; c.fillText('0', L, H - 3);
  if (s.hover != null) {
    let i = 1; while (i < P.length - 1 && P[i][5] < s.hover) i++;
    const x = X(P[i][5]); c.strokeStyle = '#f4d35e'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, T - 4); c.lineTo(x, H - B); c.stroke();
    const grade = (() => { let j = i; while (j > 0 && P[i][5] - P[j][5] < 200) j--; const dd = P[i][5] - P[j][5]; return dd > 20 ? (P[i][2] - P[j][2]) / dd * 100 : 0; })();
    const txt = t('km {k} · {e} m · {p} %', { k: fmt(P[i][5] / s.total * s.kmShown, 1), e: fmt(P[i][2]), p: fmt(grade, 1) });
    c.font = '600 12px system-ui,sans-serif'; const w = c.measureText(txt).width + 12, bx = Math.max(2, Math.min(W - w - 2, x - w / 2));
    c.fillStyle = 'rgba(244,211,94,.95)'; c.fillRect(bx, 1, w, 16); c.fillStyle = '#1b1a10'; c.textAlign = 'left'; c.fillText(txt, bx + 6, 13);
  }
}
// pts : [[lat, lon, ele?, d?, morceau?], …] ; opts : { name, km, dplus, current, onGo, ride }
// d (m depuis le départ du parcours entier) et morceau (n° du tronçon) : seulement pour la carte ouverte pendant la sortie
function lire(pts) {
  const P = [], box = { n: -90, s: 90, e: -180, w: 180 }; let d = 0, eMin = 1e9, eMax = -1e9, hasEle = false; const pieces = [];
  for (let i = 0; i < pts.length; i++) {
    const [la, lo, e] = pts[i]; if (!isFinite(la) || !isFinite(lo)) continue;
    if (pts[i][3] != null) d = pts[i][3]; else if (P.length) d += hav(P[P.length - 1], pts[i]);
    const el = isFinite(e) ? (hasEle = true, e) : 0; if (isFinite(e)) { eMin = Math.min(eMin, e); eMax = Math.max(eMax, e); }
    P.push([la, lo, el, mx(lo), my(la), d, pts[i][4] || 0]);
    if (P.length < 2 || P[P.length - 1][6] !== P[P.length - 2][6]) pieces.push([P.length - 1, P.length - 1]); else pieces[pieces.length - 1][1] = P.length - 1;
    box.n = Math.max(box.n, la); box.s = Math.min(box.s, la); box.e = Math.max(box.e, lo); box.w = Math.min(box.w, lo);
  }
  if (P.length < 2) throw new Error(t('parcours introuvable'));
  return { pts: P, pieces, box, total: d, eMin, eMax, hasEle };
}
function eauPx(e) {
  if (!e) return null; const Q = ([la, lo]) => [mx(lo), my(la)];
  return { lignes: e.lignes.map(l => { const p = l.p.map(Q); return { w: l.w, name: l.name, p, box: [Math.min(...p.map(q => q[0])), Math.min(...p.map(q => q[1])), Math.max(...p.map(q => q[0])), Math.max(...p.map(q => q[1]))] }; }), ponts: e.ponts.map(b => ({ L: b.L, name: b.name, a: Q(b.a), b: Q(b.b) })) };
}
export function showRouteMap(pts, opts = {}) {
  if (!ui) build();
  const T = lire(pts), { box, eMax, hasEle, pts: P, total: d } = T, ride = opts.ride || null;
  const france = inFrance(box), lat0 = (box.n + box.s) / 2;
  ui.st = { ...T, ride, pos: null, follow: !!ride, depart: true, arrivee: true, france, layer: 'plan', fb: france ? '' : 'o', hover: null,
    mPerPx0: 2 * Math.PI * R * Math.cos(lat0 * rad) / 256, loop: hav(P[0], P[P.length - 1]) < 200, onGo: opts.onGo, sights: (opts.sights || []).map(q => ({ n: q.n, x: mx(q.lo), y: my(q.la) })), z: 5, cx: 0, cy: 0, eau: eauPx(opts.eau), font: (opts.fontaines || []).map(q => ({ k: q.k, x: mx(q.lo), y: my(q.la) })) };
  const s = ui.st; s.src = () => !s.france ? SRC.osm : SRC[s.layer];
  const km = opts.km || d / 1000; s.kmShown = km;
  ui.$('rmapName').textContent = opts.name || '';
  ui.$('rmapStats').textContent = fmt(km, 1) + ' km' + (opts.dplus ? ' · ' + fmt(opts.dplus) + ' m D+' : '') + (hasEle ? ' · ' + t('point culminant {e} m', { e: fmt(eMax) }) : '');
  ui.$('rmapBack').textContent = t('Retour à la liste');
  const go = ui.$('rmapGo'); s.goTxt = opts.current ? t('Parcours déjà chargé') : t('✓ Choisir ce parcours');
  go.textContent = s.goTxt; go.disabled = !!opts.current || !opts.onGo;
  layBtn(); msg('');
  ui.d.classList.toggle('sortie', !!ride); ui.$('rmapMe').classList.toggle('on', !!ride);
  if (ride) { ui.$('rmapBack').textContent = t('Retour à la sortie'); Object.assign(s, bornes(ride, T)); placer(); }
  ui.d.hidden = false;
  try { if (!history.state?.rmap) history.pushState({ rmap: 1 }, ''); } catch (e) {}
  if (!ouvrirToiles()) { closeRouteMap(); return false; }
  fit(); drawNow();
  if (ride) document.activeElement?.blur?.();   // Espace reste la pause
  else (opts.current ? ui.$('rmapClose') : go).focus?.({ preventScroll: true });
  return true;
}
// ---------- pendant la sortie : ride = { total, premier, dernier, boite, pos() → { lat, lon, d, e, txt } } ----------
const bornes = (r, T) => {
  const b = { ...T.box }; for (const [la, lo] of r.boite || []) { b.n = Math.max(b.n, la); b.s = Math.min(b.s, la); b.e = Math.max(b.e, lo); b.w = Math.min(b.w, lo); }
  return { box: b, total: Math.max(r.total, T.total), kmShown: Math.max(r.total, T.total) / 1000, depart: r.premier, arrivee: r.dernier, loop: r.premier && r.dernier && hav(T.pts[0], T.pts[T.pts.length - 1]) < 200 };
};
function placer() { const s = ui.st, p = s.ride.pos(); s.pos = { x: mx(p.lon), y: my(p.lat), d: p.d, e: p.e }; ui.$('rmapStats').textContent = p.txt; }
export function rideMapTick() { if (routeMapOpen() && ui.st?.ride) { placer(); draw(); } }
// d'autres tronçons viennent d'être lus : même vue, tracé complété
export function rideMapPts(pts, ride) { const s = ui?.st; if (!s?.ride) return; const T = lire(pts); Object.assign(s, T, { ride }, bornes(ride, T)); placer(); refit(); draw(); }
export const rideMapOpen = () => routeMapOpen() && !!ui.st?.ride;
export function closeRouteMap() { if (!ui || ui.d.hidden) return false; const h = history.state?.rmap; hide(); if (h) history.back(); return true; }
function hide() { if (ui && !ui.d.hidden) { ui.d.hidden = true; ui.st = null; anim++; ui.cv.width = ui.cv.height = ui.pcv.width = ui.pcv.height = 0; } }   // toiles vidées : la mémoire est rendue tout de suite
export const routeMapOpen = () => !!ui && !ui.d.hidden;
window.__rideMap = { state: () => (ui && !ui.d.hidden ? ui.st : null) }; window.__routeMap = showRouteMap;   // essais
