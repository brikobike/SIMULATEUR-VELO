// Grillons (Patrick, 2026-12-23) : la nuit, en forêt, en bruit de fond et de temps en temps. Chant fabriqué sur place (aucun enregistrement).
import * as THREE from 'three';

// part de forêt autour du cycliste (0..1), avec les mêmes règles que les arbres dessinés (terrain.js) : végétation BD TOPO, sinon photo vert sombre
const VEG = { 1: 1, 2: 1, 3: 1, 4: 0.5, 6: 0.3 }, col = new THREE.Color();
export function forestNear(terrain, x, z) {
  if (!terrain?.real) return 0;
  let w = 0, n = 0;
  const keep = terrain.wantCol; terrain.wantCol = col;
  for (const [r, wt] of [[18, 1], [40, 1], [80, 0.6]])
    for (let k = 0; k < 8; k++) {
      const a = (k + r / 40) / 8 * Math.PI * 2, s = terrain.sample(x + Math.cos(a) * r, z + Math.sin(a) * r); n += wt;
      if (s.h < 2) continue;
      const vg = terrain.veg, l = col.r + col.g + col.b;
      w += wt * (vg ? VEG[vg] || 0 : col.g > col.r * 0.95 && col.g > col.b * 1.05 && l < 0.09 ? 0.6 : 0);
    }
  terrain.wantCol = keep;
  return w / n;
}

// force du chant (0..1) : nuit seulement, assez d'arbres, pas l'hiver, ni sous la pluie, ni en haute montagne
export function cricketLevel({ night = 0, forest = 0, winter = 0, rain = 0, alt = 0 }) {
  if (night < 0.6 || forest < 0.3 || winter > 0.4 || rain > 0.2 || alt > 1600) return 0;
  return Math.min(1, 0.5 + forest * 0.7) * (alt > 1200 ? (1600 - alt) / 400 : 1);
}

// un grillon = une boucle de quelques secondes. « gri-gri-gri » (grillon des bois/champêtre) ou trille doux et long (grillon d'Italie)
function loop(ctx, sec, f, trill) {
  const SR = 22050, n = Math.floor(SR * sec), b = ctx.createBuffer(1, n, SR), d = b.getChannelData(0);
  const pulse = (t, len, a, fq) => { const i0 = Math.floor(t * SR), m = Math.floor(len * SR); for (let i = 0; i < m && i0 + i < n; i++) { const e = Math.sin(Math.PI * i / m); d[i0 + i] += a * e * e * Math.sin(2 * Math.PI * fq * i / SR); } };
  for (let t = 0.1; t < sec - (trill ? 1.6 : 0.4);) {
    if (trill) {
      const m = 28 + Math.floor(Math.random() * 25);
      for (let k = 0; k < m; k++) pulse(t + k * 0.024, 0.021, Math.min(1, (k + 2) / 10, (m - k) / 6), f);
      t += m * 0.024 + 0.4 + Math.random() * 0.5;
    } else {
      for (let k = 0; k < 4; k++) pulse(t + k * 0.03, 0.02, 0.55 + 0.15 * k, f * (1 - 0.006 * k));
      t += 0.3 + Math.random() * 0.06 + (Math.random() < 0.08 ? 0.7 : 0);
    }
  }
  return b;
}

export class Crickets {
  constructor(ctx, out) { this.ctx = ctx; this.out = out; this.on = false; this.t = 8; this.src = null; }
  // chante 20 à 40 s, puis se tait 1 min à 2 min 30 ; monte et descend en douceur
  update(dt, level, vol = 0.03) {
    if (!level) { if (this.on) { this.on = false; this.t = 15; } }
    else if ((this.t -= dt) < 0) { this.on = !this.on; this.t = this.on ? 20 + Math.random() * 20 : 60 + Math.random() * 90; if (this.on) this.start(); }
    if (this.src) {
      this.g.gain.setTargetAtTime(this.on ? vol * level : 0, this.ctx.currentTime, 1.5);
      if (this.on) this.idle = 0; else if ((this.idle += dt) > 12) this.stop();
    }
  }
  start() {
    if (this.src) return;
    const c = this.ctx; this.g = c.createGain(); this.g.gain.value = 0; this.g.connect(this.out);
    this.bufs ||= [loop(c, 7.3, 4350, false), loop(c, 5.9, 4700, false), loop(c, 11.1, 2750, true)];
    this.src = this.bufs.map((b, i) => {
      const s = c.createBufferSource(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain();
      s.buffer = b; s.loop = true; s.playbackRate.value = 0.97 + Math.random() * 0.06; g.gain.value = [0.7, 0.35, 0.8][i];
      if (p.pan) p.pan.value = (Math.random() * 0.6 + 0.2) * (i % 2 ? 1 : -1);
      s.connect(g).connect(p).connect(this.g); s.start(0, Math.random() * b.duration); return s;
    });
    this.idle = 0;
  }
  stop() { for (const s of this.src) s.stop(); this.g.disconnect(); this.src = null; }
}
