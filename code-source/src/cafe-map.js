// Briko-ride café (11.13, demande Patrick) : suivre un copain sur la carte, en direct.
// Carte maison sur <canvas> (comme routemap.js, sans bibliothèque) : Plan IGN / photo IGN en France, OpenStreetMap ailleurs (tuile par tuile, fonds.js).
// Tracé du parcours, partie déjà roulée en couleur, point du cycliste avancé entre deux nouvelles (vitesse connue).
// 11.55 : plusieurs cyclistes sur la même carte (suivre plusieurs copains à la fois), chacun sa couleur.
//   const m = new CafeMap(div); m.setTrace([[lat, lon, km]…], qui); m.update({ km, km_total, kmh, lat, lon, age, label, couleur }, qui); m.retirer(qui); m.detruire();
import { FONDS, dessinerTuile } from './fonds.js';
const R = Math.PI / 180;
const mx = (lon) => (lon + 180) / 360 * 256;
const my = (lat) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * R); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
const ATT = { plan: '© IGN', photo: '© IGN photos', osm: '© OpenStreetMap' };
const enFrance = (lat, lon) => lat > 41.2 && lat < 51.2 && lon > -5.3 && lon < 9.7;
const CSS = `.cmap{position:relative;height:min(52vh,420px);border-radius:14px;overflow:hidden;background:#2a3a33;touch-action:none;margin-top:6px}
.cmap canvas{position:absolute;inset:0;width:100%;height:100%}.cmap .ctl{position:absolute;right:8px;top:8px;display:flex;flex-direction:column;gap:6px}
.cmap .ctl button{width:40px;height:40px;padding:0;border-radius:10px;background:rgba(23,17,13,.85);color:#f3e7d3;font-size:19px;border:1px solid rgba(243,231,211,.15)}
.cmap .suivre{position:absolute;left:8px;top:8px;padding:8px 12px;border-radius:20px;background:rgba(23,17,13,.85);color:#e9b872;font-size:13px;font-weight:700;border:1px solid rgba(233,184,114,.4)}
.cmap .suivre.on{background:#e9b872;color:#2a1a0c}.cmap .att{position:absolute;left:6px;bottom:4px;font-size:10px;color:#222;background:rgba(255,255,255,.7);padding:1px 5px;border-radius:4px;pointer-events:none}`;
let cssMis = false;

export class CafeMap {
  constructor(parent) {
    if (!cssMis) { const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); cssMis = true; }
    const d = this.el = document.createElement('div'); d.className = 'cmap';
    d.innerHTML = '<canvas></canvas><button class="suivre on">🎯 Suivi</button><div class="ctl"><button data-a="in">+</button><button data-a="out">−</button><button data-a="fit" title="Tout le parcours">⤢</button><button data-a="lay" title="Plan ou photo">🛰️</button></div><div class="att"></div>';
    parent.append(d);
    this.cv = d.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
    this.tiles = new Map(); this.R = new Map(); this.z = 14; this.cx = 0; this.cy = 0; this.suivi = true; this.layer = 'plan'; this.vu = false;
    this.btnSuivre = d.querySelector('.suivre');
    this.btnSuivre.onclick = () => { this.setSuivi(!this.suivi); };
    d.querySelector('.ctl').onclick = (e) => {
      const a = e.target.dataset.a; if (!a) return;
      if (a === 'in') this.zoom(1); else if (a === 'out') this.zoom(-1);
      else if (a === 'fit') { this.setSuivi(false); this.cadrer(); this.dessiner(); }
      else if (a === 'lay') { this.layer = this.layer === 'plan' ? 'photo' : 'plan'; e.target.textContent = this.layer === 'plan' ? '🛰️' : '🗺️'; this.dessiner(); }
    };
    // glisser / pincer
    const pts = new Map(); let pince = null;
    d.addEventListener('pointerdown', (e) => { if (e.target.closest('button')) return; d.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pince = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: this.z }; } });
    d.addEventListener('pointermove', (e) => {
      const p = pts.get(e.pointerId); if (!p) return;
      if (pts.size === 1) { const k = 2 ** this.z, dx = e.clientX - p[0], dy = e.clientY - p[1]; if (Math.abs(dx) + Math.abs(dy) > 2 && this.suivi) this.setSuivi(false); this.cx -= dx / k; this.cy -= dy / k; }
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2 && pince) { const [a, b] = [...pts.values()]; this.z = Math.max(3, Math.min(18, pince.z + Math.log2(Math.hypot(a[0] - b[0], a[1] - b[1]) / pince.d))); }
      this.dessiner();
    });
    const fin = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pince = null; };
    d.addEventListener('pointerup', fin); d.addEventListener('pointercancel', fin);
    d.addEventListener('wheel', (e) => { e.preventDefault(); this.zoom(e.deltaY < 0 ? 0.5 : -0.5); }, { passive: false });
    this.ro = new ResizeObserver(() => this.taille()); this.ro.observe(d);
    this.anim = setInterval(() => { if (!document.hidden && this.R.size) this.dessiner(); }, 1000);   // le point avance entre deux nouvelles
  }
  detruire() { clearInterval(this.anim); this.ro.disconnect(); this.el.remove(); }
  setSuivi(on) { this.suivi = on; this.btnSuivre.classList.toggle('on', on); this.btnSuivre.textContent = on ? '🎯 Suivi' : '🎯 Suivre'; if (on) { if (this.z < 13 && this.R.size < 2) this.z = 14; this.dessiner(); } }
  zoom(dz) { this.z = Math.max(3, Math.min(18, Math.round((this.z + dz) * 2) / 2)); this.dessiner(); }
  taille() {
    const r = this.el.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * k); this.cv.height = Math.round(r.height * k); this.k = k;
    if (!this.vu && this.W && this.R.size) { this.vu = true; if (!this.suivi) this.cadrer(); }
    this.dessiner();
  }
  cy_(qui) { let r = this.R.get(qui); if (!r) { r = { trace: null, pos: null, horsTrace: false, douteux: false }; this.R.set(qui, r); } return r; }
  hors(qui = '_') { return !!this.R.get(qui)?.horsTrace; }
  retirer(qui) { if (this.R.delete(qui)) this.dessiner(); }
  setTrace(tr, qui = '_') {
    const r = this.cy_(qui);
    r.trace = tr && tr.length > 1 ? tr.map(p => [p[0], p[1], p[2], mx(p[1]), my(p[0])]) : null;
    this.verifier(r);
    if (r.trace && !this.suivi) this.cadrer();
    this.dessiner();
  }
  // 11.53 / 11.55 (Patrick : copain sur les 7 Majeurs montré sur le Cap Corse) : un tracé loin de la position GPS (> 3 km),
  // ou qui n'a pas la longueur du parcours annoncé, n'est pas celui qu'il roule : on ne le dessine pas et le point suit le GPS.
  // Si la position GPS est collée à ce mauvais tracé, elle est fausse aussi : pas de point (« Position indisponible »).
  verifier(r) {
    const T = r.trace, p = r.pos; r.horsTrace = false; r.douteux = false;
    if (!T || !p) return;
    const fin = T[T.length - 1][2], kt = p.km_total;
    const longueurFausse = kt > 0 && Math.abs(fin - kt) > Math.max(2, kt * 0.1);
    let d2 = Infinity;
    if (p.lat != null && p.lon != null) {
      const kx = Math.cos(p.lat * Math.PI / 180) * 111.32;
      for (const q of T) { const dx = (q[1] - p.lon) * kx, dy = (q[0] - p.lat) * 110.54; d2 = Math.min(d2, dx * dx + dy * dy); }
    }
    r.horsTrace = longueurFausse || (d2 !== Infinity && d2 > 9);
    r.douteux = longueurFausse && d2 <= 9;
  }
  // tout voir : les tracés (bons) et les points de tous les cyclistes
  boite(avecTraces) {
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    const add = (x, y) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); };
    for (const r of this.R.values()) {
      if (avecTraces && r.trace && !r.horsTrace) for (const p of r.trace) add(p[3], p[4]);
      const o = this.ou(r); if (o) add(o.x, o.y);
    }
    return x0 > x1 ? null : { x0, x1, y0, y1 };
  }
  cadrer(avecTraces = true, zmax = 16) {
    const b = this.boite(avecTraces); if (!b || !this.W) return;
    this.cx = (b.x0 + b.x1) / 2; this.cy = (b.y0 + b.y1) / 2;
    this.z = Math.max(3, Math.min(zmax, Math.log2(Math.min((this.W - 80) / Math.max(1e-9, b.x1 - b.x0), (this.H - 80) / Math.max(1e-9, b.y1 - b.y0)))));
  }
  // {km, km_total, kmh, lat, lon, age (s depuis la mesure), label, en_cours, couleur}
  update(p, qui = '_') { const r = this.cy_(qui); r.pos = { ...p, t0: Date.now() - (p.age || 0) * 1000 }; this.verifier(r); if (this.suivi && !this.vu && this.W) this.vu = true; this.dessiner(); }
  ou(r) {   // position estimée maintenant : avance à la vitesse connue (au plus 40 s), le long du tracé
    const p = r.pos; if (!p || r.douteux) return null;
    const T = r.horsTrace ? null : r.trace;
    if (T && p.km != null) {
      const dt = p.en_cours === false ? 0 : Math.min(40, (Date.now() - p.t0) / 1000), km = Math.min(T[T.length - 1][2], p.km + (p.kmh || 0) * dt / 3600);
      let i = 1; while (i < T.length - 1 && T[i][2] < km) i++;
      const a = T[i - 1], b = T[i], f = b[2] > a[2] ? Math.max(0, Math.min(1, (km - a[2]) / (b[2] - a[2]))) : 0;
      return { x: a[3] + (b[3] - a[3]) * f, y: a[4] + (b[4] - a[4]) * f, km, i, f };
    }
    if (p.lat != null) return { x: mx(p.lon), y: my(p.lat), km: p.km };
    return null;
  }
  deja = (k, z, x, y) => this.tiles.get(k + '/' + z + '/' + x + '/' + y);
  charger = (k, z, x, y) => {
    const cle = k + '/' + z + '/' + x + '/' + y; let im = this.tiles.get(cle);
    if (im?.bad && Date.now() - im.bad > 20000) im = null;   // réseau revenu : la tuile est redemandée
    if (!im) {
      im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { im.ok = true; this.dessiner(); }; im.onerror = () => { im.bad = Date.now(); this.dessiner(); };
      im.src = FONDS[k].url(z, x, y); this.tiles.delete(cle); this.tiles.set(cle, im);
      if (this.tiles.size > 300) this.tiles.delete(this.tiles.keys().next().value);
    }
    return im;
  };
  dessiner() {
    if (!this.W) return;
    const c = this.ctx, k = this.k, W = this.W, H = this.H, L = [...this.R.values()], O = L.map(r => this.ou(r));
    if (this.suivi) {
      const vus = O.filter(Boolean);
      if (vus.length === 1) { this.cx = vus[0].x; this.cy = vus[0].y; }
      else if (vus.length > 1) this.cadrer(false, Math.max(14, this.z));   // plusieurs copains : tous dans le cadre
    }
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#2a3a33'; c.fillRect(0, 0, W, H);
    let ref = null; for (const r of L) { ref = (!r.horsTrace && r.trace?.[0]) || (r.pos?.lat != null && !r.douteux ? [r.pos.lat, r.pos.lon] : null); if (ref) break; }
    const couche = ref && enFrance(ref[0], ref[1]) ? this.layer : 'osm', src = FONDS[couche], vus = new Set();
    const zt = Math.max(0, Math.min(src.max, Math.round(this.z))), sc = 2 ** (this.z - zt), n = 2 ** zt, ts = 256 * sc;
    const px = (X) => (X - this.cx) * 2 ** this.z + W / 2, py = (Y) => (Y - this.cy) * 2 ** this.z + H / 2;
    const tx0 = Math.floor((this.cx * 2 ** zt - W / 2 / sc) / 256), ty0 = Math.floor((this.cy * 2 ** zt - H / 2 / sc) / 256);
    const tx1 = Math.floor((this.cx * 2 ** zt + W / 2 / sc) / 256), ty1 = Math.floor((this.cy * 2 ** zt + H / 2 / sc) / 256);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (ty < 0 || ty >= n) continue;
      const f = dessinerTuile(c, couche, zt, ((tx % n) + n) % n, ty, px(tx * 256 / 2 ** zt), py(ty * 256 / 2 ** zt), ts + 0.5, this.charger, this.deja);
      if (f) vus.add(f);
    }
    this.el.querySelector('.att').textContent = [...(vus.size ? vus : [couche])].map(f => ATT[f]).join(' · ');
    const faits = new Set();
    L.forEach((r, j) => {
      const T = r.horsTrace ? null : r.trace, o = O[j], coul = r.pos?.couleur || '#ff6a1a'; if (!T) return;
      const cle = T.length + ':' + T[0][0] + ':' + T[T.length - 1][1];   // même parcours suivi par deux copains : tracé dessiné une fois
      const ligne = (a, b, cl, l) => { c.beginPath(); for (let i = a; i <= b; i++) { const X = px(T[i][3]), Y = py(T[i][4]); i === a ? c.moveTo(X, Y) : c.lineTo(X, Y); } if (o?.i != null && b === o.i - 1) c.lineTo(px(o.x), py(o.y)); c.strokeStyle = cl; c.lineWidth = l; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
      if (!faits.has(cle)) {
        faits.add(cle);
        ligne(0, T.length - 1, 'rgba(0,0,0,.45)', 7); ligne(0, T.length - 1, '#fff7e8', 4);
        const drap = (p, txt) => { const X = px(p[3]), Y = py(p[4]); c.font = '700 13px system-ui'; c.fillStyle = 'rgba(23,17,13,.85)'; c.beginPath(); c.arc(X, Y, 10, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, X, Y + 1); };
        drap(T[0], 'D'); drap(T[T.length - 1], '🏁');
      }
      if (o?.i) ligne(0, o.i - 1, coul, 5);
    });
    const perdus = L.filter(r => r.douteux).map(r => r.pos?.label || '?');
    if (perdus.length) {   // position reçue incohérente avec le parcours annoncé
      const l1 = 'Position indisponible : ' + perdus.join(', '), l2 = 'son appli envoie un autre parcours';
      c.font = '700 14px system-ui'; const w = Math.max(c.measureText(l1).width, c.measureText(l2).width) + 28;
      c.fillStyle = 'rgba(23,17,13,.88)'; c.beginPath(); c.roundRect(W / 2 - w / 2, H - 76, w, 60, 14); c.fill();
      c.fillStyle = '#f3e7d3'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(l1, W / 2, H - 56);
      c.font = '500 13px system-ui'; c.fillText(l2, W / 2, H - 35);
    }
    L.forEach((r, j) => {
      const o = O[j]; if (!o) return;
      const X = px(o.x), Y = py(o.y), ph = (Date.now() % 1600) / 1600, live = r.pos.en_cours !== false, coul = r.pos.couleur || '#ff6a1a';
      if (live) { c.beginPath(); c.arc(X, Y, 12 + ph * 16, 0, 7); c.globalAlpha = 0.45 * (1 - ph); c.fillStyle = coul; c.fill(); c.globalAlpha = 1; }
      c.beginPath(); c.arc(X, Y, 13, 0, 7); c.fillStyle = live ? coul : '#8a7a68'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke();
      c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((r.pos.label || '?').charAt(0).toUpperCase(), X, Y + 1);
      const txt = `${r.pos.label || ''} · km ${(o.km ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`;
      c.font = '700 13px system-ui'; const w = c.measureText(txt).width + 16;
      c.fillStyle = 'rgba(23,17,13,.88)'; c.beginPath(); c.roundRect(X - w / 2, Y - 44, w, 24, 12); c.fill();
      c.fillStyle = '#f3e7d3'; c.fillText(txt, X, Y - 31);
    });
  }
}
