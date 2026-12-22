// Briko-ride café (11.13, demande Patrick) : suivre un copain sur la carte, en direct.
// Carte maison sur <canvas> (comme routemap.js, sans bibliothèque) : Plan IGN / photo IGN en France, OpenStreetMap ailleurs.
// Tracé du parcours, partie déjà roulée en couleur, point du cycliste avancé entre deux nouvelles (vitesse connue).
//   const m = new CafeMap(div); m.setTrace([[lat, lon, km]…]); m.update({ km, kmh, lat, lon, age, label }); m.detruire();
const R = Math.PI / 180;
const mx = (lon) => (lon + 180) / 360 * 256;
const my = (lat) => { const s = Math.sin(Math.max(-85, Math.min(85, lat)) * R); return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * 256; };
const IGN = (layer, f) => (z, x, y) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=${f}&TILEMATRIX=${z}&TILEROW=${y}&TILECOL=${x}`;
const SRC = {
  plan: { url: IGN('GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2', 'image/png'), max: 18, att: '© IGN' },
  photo: { url: IGN('ORTHOIMAGERY.ORTHOPHOTOS', 'image/jpeg'), max: 19, att: '© IGN photos' },
  osm: { url: (z, x, y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, max: 19, att: '© OpenStreetMap' },
};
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
    this.tiles = new Map(); this.trace = null; this.pos = null; this.z = 14; this.cx = 0; this.cy = 0; this.suivi = true; this.layer = 'plan'; this.vu = false;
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
    this.anim = setInterval(() => { if (!document.hidden && this.pos) this.dessiner(); }, 1000);   // le point avance entre deux nouvelles
  }
  detruire() { clearInterval(this.anim); this.ro.disconnect(); this.el.remove(); }
  setSuivi(on) { this.suivi = on; this.btnSuivre.classList.toggle('on', on); this.btnSuivre.textContent = on ? '🎯 Suivi' : '🎯 Suivre'; if (on) { if (this.z < 13) this.z = 14; this.dessiner(); } }
  zoom(dz) { this.z = Math.max(3, Math.min(18, Math.round((this.z + dz) * 2) / 2)); this.dessiner(); }
  taille() {
    const r = this.el.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
    this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * k); this.cv.height = Math.round(r.height * k); this.k = k;
    if (!this.vu && this.trace) { this.vu = true; if (!this.suivi || !this.pos) this.cadrer(); }
    this.dessiner();
  }
  setTrace(tr) {
    this.trace = tr && tr.length > 1 ? tr.map(p => [p[0], p[1], p[2], mx(p[1]), my(p[0])]) : null;
    this.verifier();
    if (this.trace && (!this.pos || !this.suivi)) this.cadrer();
    this.dessiner();
  }
  // 11.53 (Patrick : copain sur les 7 Majeurs montré sur le Cap Corse) : si la vraie position GPS du cycliste est à plus
  // de 3 km de tout le tracé reçu, ce tracé n'est pas celui qu'il roule : on ne le dessine pas et le point suit la position GPS.
  verifier() {
    const T = this.trace, p = this.pos; this.horsTrace = false; this.douteux = false;
    if (!T || !p) return;
    // 11.54 : un tracé dont la longueur n'est pas celle du parcours annoncé (ex. 190 km du Cap Corse pour un tronçon
    // de 46 km) n'est pas le bon. Si la position GPS reçue est collée à ce mauvais tracé, elle est fausse aussi : pas de point.
    const fin = T[T.length - 1][2], kt = p.km_total;
    const longueurFausse = kt > 0 && Math.abs(fin - kt) > Math.max(2, kt * 0.1);
    let d2 = Infinity;
    if (p.lat != null && p.lon != null) {
      const kx = Math.cos(p.lat * Math.PI / 180) * 111.32;
      for (const q of T) { const dx = (q[1] - p.lon) * kx, dy = (q[0] - p.lat) * 110.54; d2 = Math.min(d2, dx * dx + dy * dy); }
    }
    this.horsTrace = longueurFausse || (d2 !== Infinity && d2 > 9);
    this.douteux = longueurFausse && d2 <= 9;
  }
  cadrer() {
    const T = this.trace; if (!T || !this.W) return;
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of T) { x0 = Math.min(x0, p[3]); x1 = Math.max(x1, p[3]); y0 = Math.min(y0, p[4]); y1 = Math.max(y1, p[4]); }
    this.cx = (x0 + x1) / 2; this.cy = (y0 + y1) / 2;
    this.z = Math.max(3, Math.min(16, Math.log2(Math.min((this.W - 40) / Math.max(1e-9, x1 - x0), (this.H - 40) / Math.max(1e-9, y1 - y0)))));
  }
  // {km, kmh, lat, lon, age (s depuis la mesure), label, en_cours}
  update(p) { this.pos = { ...p, t0: Date.now() - (p.age || 0) * 1000 }; this.verifier(); if (this.suivi && !this.vu && this.W) this.vu = true; this.dessiner(); }
  ou() {   // position estimée maintenant : avance à la vitesse connue (au plus 40 s), le long du tracé
    const p = this.pos; if (!p || this.douteux) return null;
    const T = this.horsTrace ? null : this.trace;
    if (T && p.km != null) {
      const dt = p.en_cours === false ? 0 : Math.min(40, (Date.now() - p.t0) / 1000), km = Math.min(T[T.length - 1][2], p.km + (p.kmh || 0) * dt / 3600);
      let i = 1; while (i < T.length - 1 && T[i][2] < km) i++;
      const a = T[i - 1], b = T[i], f = b[2] > a[2] ? Math.max(0, Math.min(1, (km - a[2]) / (b[2] - a[2]))) : 0;
      return { x: a[3] + (b[3] - a[3]) * f, y: a[4] + (b[4] - a[4]) * f, km, i, f };
    }
    if (p.lat != null) return { x: mx(p.lon), y: my(p.lat), km: p.km };
    return null;
  }
  dessiner() {
    if (!this.W) return;
    const c = this.ctx, k = this.k, W = this.W, H = this.H, o = this.ou();
    if (this.suivi && o) { this.cx = o.x; this.cy = o.y; }
    c.setTransform(k, 0, 0, k, 0, 0); c.fillStyle = '#2a3a33'; c.fillRect(0, 0, W, H);
    const ref = (!this.horsTrace && this.trace?.[0]) || (this.pos?.lat != null ? [this.pos.lat, this.pos.lon] : null);
    const src = SRC[ref && enFrance(ref[0], ref[1]) ? this.layer : 'osm'];
    this.el.querySelector('.att').textContent = src.att;
    const zt = Math.max(0, Math.min(src.max, Math.round(this.z))), sc = 2 ** (this.z - zt), n = 2 ** zt, ts = 256 * sc;
    const px = (X) => (X - this.cx) * 2 ** this.z + W / 2, py = (Y) => (Y - this.cy) * 2 ** this.z + H / 2;
    const tx0 = Math.floor((this.cx * 2 ** zt - W / 2 / sc) / 256), ty0 = Math.floor((this.cy * 2 ** zt - H / 2 / sc) / 256);
    const tx1 = Math.floor((this.cx * 2 ** zt + W / 2 / sc) / 256), ty1 = Math.floor((this.cy * 2 ** zt + H / 2 / sc) / 256);
    for (let ty = ty0; ty <= ty1; ty++) for (let tx = tx0; tx <= tx1; tx++) {
      if (ty < 0 || ty >= n) continue;
      const x = ((tx % n) + n) % n, key = src.url(zt, x, ty);
      let im = this.tiles.get(key);
      if (!im) { im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => this.dessiner(); im.src = key; this.tiles.set(key, im); if (this.tiles.size > 300) this.tiles.delete(this.tiles.keys().next().value); }
      if (im.complete && im.naturalWidth) c.drawImage(im, px(tx * 256 / 2 ** zt), py(ty * 256 / 2 ** zt), ts + 0.5, ts + 0.5);
    }
    const T = this.horsTrace ? null : this.trace;
    if (T) {
      const ligne = (a, b, coul, l) => { c.beginPath(); for (let i = a; i <= b; i++) { const X = px(T[i][3]), Y = py(T[i][4]); i === a ? c.moveTo(X, Y) : c.lineTo(X, Y); } if (o?.i != null && b === o.i - 1) c.lineTo(px(o.x), py(o.y)); c.strokeStyle = coul; c.lineWidth = l; c.lineJoin = c.lineCap = 'round'; c.stroke(); };
      ligne(0, T.length - 1, 'rgba(0,0,0,.45)', 7); ligne(0, T.length - 1, '#fff7e8', 4);
      if (o?.i) ligne(0, o.i - 1, '#ff6a1a', 5);
      const drap = (p, txt) => { const X = px(p[3]), Y = py(p[4]); c.font = '700 13px system-ui'; c.fillStyle = 'rgba(23,17,13,.85)'; c.beginPath(); c.arc(X, Y, 10, 0, 7); c.fill(); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(txt, X, Y + 1); };
      drap(T[0], 'D'); drap(T[T.length - 1], '🏁');
    }
    if (this.douteux) {   // 11.54 : position reçue incohérente avec le parcours annoncé
      const l1 = 'Position indisponible', l2 = 'son appli envoie un autre parcours';
      c.font = '700 14px system-ui'; const w = Math.max(c.measureText(l1).width, c.measureText(l2).width) + 28;
      c.fillStyle = 'rgba(23,17,13,.88)'; c.beginPath(); c.roundRect(W / 2 - w / 2, H / 2 - 30, w, 60, 14); c.fill();
      c.fillStyle = '#f3e7d3'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(l1, W / 2, H / 2 - 10);
      c.font = '500 13px system-ui'; c.fillText(l2, W / 2, H / 2 + 11);
    }
    if (o) {
      const X = px(o.x), Y = py(o.y), ph = (Date.now() % 1600) / 1600, live = this.pos.en_cours !== false;
      if (live) { c.beginPath(); c.arc(X, Y, 12 + ph * 16, 0, 7); c.fillStyle = `rgba(255,106,26,${0.45 * (1 - ph)})`; c.fill(); }
      c.beginPath(); c.arc(X, Y, 13, 0, 7); c.fillStyle = live ? '#ff6a1a' : '#8a7a68'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff'; c.stroke();
      c.fillStyle = '#fff'; c.font = '800 13px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText((this.pos.label || '?').charAt(0).toUpperCase(), X, Y + 1);
      const txt = `${this.pos.label || ''} · km ${(o.km ?? 0).toLocaleString('fr-FR', { maximumFractionDigits: 1, minimumFractionDigits: 1 })}`;
      c.font = '700 13px system-ui'; const w = c.measureText(txt).width + 16;
      c.fillStyle = 'rgba(23,17,13,.88)'; c.beginPath(); c.roundRect(X - w / 2, Y - 44, w, 24, 12); c.fill();
      c.fillStyle = '#f3e7d3'; c.fillText(txt, X, Y - 31);
    }
  }
}
