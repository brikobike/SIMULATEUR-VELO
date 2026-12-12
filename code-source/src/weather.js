// Météo au choix : beau temps, nuageux, couvert, pluie, orage, brouillard.
// Pluie = traits qui tombent autour de la caméra ; route mouillée (plus sombre, brillante).
import * as THREE from 'three';

export const WEATHER = {
  //            nuages, lumière soleil, lumière ciel, brouillard (loin, m), pluie, route mouillée, gris
  sun:      { cover: 0.62, sun: 1.0, sky: 1.0, fog: 0, rain: 0, wet: 0, grey: 0 },
  cloudy:   { cover: 0.42, sun: 0.85, sky: 1.0, fog: 0, rain: 0, wet: 0, grey: 0.1 },
  overcast: { cover: 0.12, sun: 0.22, sky: 1.05, fog: 6000, rain: 0, wet: 0.3, grey: 0.45 },
  rain:     { cover: 0.05, sun: 0.15, sky: 0.95, fog: 2600, rain: 1, wet: 1, grey: 0.6 },
  storm:    { cover: 0.0, sun: 0.08, sky: 0.75, fog: 1800, rain: 1.8, wet: 1, grey: 0.75, thunder: true },
  fog:      { cover: 0.1, sun: 0.3, sky: 1.0, fog: 320, rain: 0, wet: 0.5, grey: 0.5 },
};

export class Rain {
  constructor(scene, n = 6000) {
    this.n = n; this.box = 60;
    const pos = new Float32Array(n * 6);
    this.seed = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { this.seed[i * 3] = Math.random(); this.seed[i * 3 + 1] = Math.random(); this.seed[i * 3 + 2] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.mat = new THREE.LineBasicMaterial({ color: 0xb8c4d0, transparent: true, opacity: 0.0, depthWrite: false, fog: true });
    this.mesh = new THREE.LineSegments(g, this.mat); this.mesh.frustumCulled = false; scene.add(this.mesh);
    this.t = 0; this.amount = 0;
  }
  // amount 0..2 ; v = vitesse du cycliste (m/s) ; dir = direction d'avancée (vecteur x,z) : la pluie semble venir de face
  update(dt, cam, amount, v, fx, fz, night) {
    this.amount = amount;
    this.mesh.visible = amount > 0;
    if (!amount) return;
    this.t += dt;
    const n = Math.min(this.n, Math.floor(this.n * Math.min(1, amount * 0.6))), B = this.box, H = 30, fall = 9;
    const p = this.mesh.geometry.attributes.position.array, s = this.seed;
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z;
    const sx = -fx * v * 0.04, sz = -fz * v * 0.04, len = 0.55 + v * 0.02;
    for (let i = 0; i < n; i++) {
      // position fixe dans une grille qui suit la caméra (pas de saut visible)
      const x = cx + (((s[i * 3] * B - cx) % B) + B) % B - B / 2;
      const z = cz + (((s[i * 3 + 2] * B - cz) % B) + B) % B - B / 2;
      const y = cy + H / 2 - ((s[i * 3 + 1] * H + this.t * fall * (0.9 + s[i * 3] * 0.2)) % H);
      const k = i * 6;
      p[k] = x; p[k + 1] = y; p[k + 2] = z;
      p[k + 3] = x + sx * len; p[k + 4] = y - len; p[k + 5] = z + sz * len;
    }
    this.mesh.geometry.setDrawRange(0, n * 2);
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mat.opacity = 0.32 * (1 - night * 0.5);
  }
}
