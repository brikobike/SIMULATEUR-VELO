// Banderoles au-dessus de la route : seulement l'encouragement d'un copain (le temps du passage) et les lignes DÉPART / ARRIVÉE
// d'une course. Plus aucune banderole « www.briko-bike.com » depuis la 13.07 (Patrick : « finalement ça gâche le décor naturel »).
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';
import { libre } from './bord.js';
import { dessineBanderole, BAN_W, BAN_H } from './banderole.js';

function bannerTex(txt, bg, fg, band) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 224;
  const g = c.getContext('2d');
  g.fillStyle = bg; g.fillRect(0, 0, 1024, 224);
  g.fillStyle = band; g.fillRect(0, 0, 1024, 22); g.fillRect(0, 202, 1024, 22);
  g.fillStyle = fg; g.font = 'bold 118px Arial, Helvetica, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  let w = g.measureText(txt).width; if (w > 960) g.font = `bold ${Math.floor(118 * 960 / w)}px Arial, Helvetica, sans-serif`;
  g.fillText(txt, 512, 116);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// mot d'encouragement d'un copain (le message seul)
function motMat(m) {
  const c = document.createElement('canvas'); c.width = BAN_W; c.height = BAN_H; dessineBanderole(c.getContext('2d'), m.txt);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.DoubleSide });
}

export class Banners {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.list = []; this.built = -1e9; this.enabled = true;
    this.mots = [];        // encouragements reçus, pas encore posés sur une banderole
    this.sansPlace = null; // (mot) => … : plus assez de route devant, l'appli l'affiche autrement
    this.post = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.45, metalness: 0.6 });
    this.postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8); this.postGeo.translate(0, 0.5, 0);
    this.plane = new THREE.PlaneGeometry(1, 1); this.bar = new THREE.BoxGeometry(1, 1, 1);
  }
  setRoute(route, terrain) {
    this.mots = this.list.filter(o => o.mot).map(o => o.mot).concat(this.mots);   // tronçon suivant : les mots pas encore vus sont reposés
    for (const m of this.mots) this.oublie(m);
    this.route = route; this.terrain = terrain; this.clear(); this.built = -1e9;
    this.list = [];
  }
  // course en ligne : arche DÉPART / ARRIVÉE sur la ligne de départ et sur la ligne d'arrivée (null = retirer)
  setRace(d0, d1, labels = ['DÉPART', 'ARRIVÉE']) {
    if (!this.route) return;
    this.list = this.list.filter(o => !o.race);
    if (d0 != null) {
      this.list.push({ s: d0 + 14, race: 1, label: labels[0] }, { s: d1, race: 2, label: labels[1] });
      this.list.sort((a, b) => a.s - b.s);
    }
    this.built = -1e9;
  }
  // ---- encouragements : une arche est posée devant (30 s de route environ) et retirée
  // après le passage. Un mot par banderole, dans l'ordre.
  encourage(txt, de) { this.mots.push({ txt, de }); }
  oublie(m) { if (m.mat) { m.mat.map.dispose(); m.mat.dispose(); m.mat = null; } }
  // nouvelle sortie : les mots de la précédente ne reviennent pas
  videMots() { this.mots = []; for (const o of this.list) if (o.mot) { this.oublie(o.mot); o.mot = null; } this.list = this.list.filter(o => o.race); this.built = -1e9; }
  poseMots(s, v) {
    const vus = this.list.filter(o => o.mot && s > o.s + 120);
    if (vus.length) { for (const o of vus) this.oublie(o.mot); this.list = this.list.filter(o => !vus.includes(o)); this.built = -1e9; }
    while (this.mots.length) {
      const pris = this.list.filter(o => o.mot && o.s > s), fin = pris.length ? pris[pris.length - 1].s : -1e9;
      const devant = Math.max(180, Math.min(300, v * 30));
      let x = Math.max(s + devant, fin + 200);
      for (const b of this.list) if (Math.abs(b.s - x) < 40) x = b.s + 40;   // jamais collée à une autre (arche de course)
      for (const b of this.route.bridges || []) if (x > b.s0 - 4 && x < b.s1 + 4) x = b.s1 + 6;   // jamais sur un pont
      x = this.libre(x);   // poteaux hors des routes voisines et des murs
      if (x == null || x > this.route.length - 30) {
        if (pris.length) return;                               // encore des mots devant : on attend qu'ils soient passés
        this.sansPlace?.(this.mots.shift()); continue;
      }
      this.list.push({ s: x, mot: this.mots.shift() }); this.list.sort((a, b) => a.s - b.s); this.built = -1e9;
    }
  }
  // première place, à partir de s et au plus 200 m plus loin, où les deux poteaux ne tombent ni sur une route ni dans un mur (bord.js)
  libre(s) {
    const R = this.route, w = ROAD_HALF + 1.15;
    for (let x = s; x < Math.min(R.length, s + 200); x += 4) {
      if ((R.bridges || []).some(b => x > b.s0 - 4 && x < b.s1 + 4) || this.list.some(b => Math.abs(b.s - x) < 40)) continue;
      const st = sampleAt(R, x); if ([-w, w].every(p => libre(R, this.terrain, st.x - Math.cos(st.head) * p, st.z + Math.sin(st.head) * p, 0.3))) return x;
    }
    return s + 200 < R.length ? s : null;
  }
  raceArch(s, label) {
    const mat = (this.lab ||= {})[label] ||= new THREE.MeshStandardMaterial({ map: bannerTex(label, '#d7262e', '#ffffff', '#12233f'), roughness: 0.75, side: THREE.DoubleSide });
    const g = this.arch(s, 5.4, 0.95, mat);
    // ligne peinte au sol en damier, sur toute la largeur de la route, juste sous l'arche
    if (!this.chk) {
      const c = document.createElement('canvas'); c.width = 512; c.height = 64; const x = c.getContext('2d');
      for (let i = 0; i < 16; i++) for (let j = 0; j < 2; j++) { x.fillStyle = (i + j) % 2 ? '#111' : '#f4f4f4'; x.fillRect(i * 32, j * 32, 32, 32); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      this.chk = new THREE.MeshStandardMaterial({ map: t, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    }
    const line = this.mesh(this.plane, this.chk, 0, 0.06, 0, 2 * ROAD_HALF, 0.8, 1);
    line.rotation.x = -Math.PI / 2; line.castShadow = false; line.receiveShadow = true;
    g.add(line);
    return g;
  }
  clear() { for (const o of this.group.children.slice()) this.group.remove(o); }
  build(s) {
    this.clear(); this.built = s;
    for (const b of this.list) if (b.s > s - 400 && b.s < s + 2600) this.group.add(b.race ? this.raceArch(b.s, b.label) : this.motArch(b.s, b.mot));
  }
  mesh(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; }
  motArch(s, mot) { const H = 2 * (ROAD_HALF + 1.0) * BAN_H / BAN_W; return this.arch(s, 3.65 + H, H, mot.mat ||= motMat(mot)); }   // 3,65 m de passage dessous
  // toile tendue au-dessus de la route entre deux poteaux ; top : haut de la toile, H : sa hauteur
  arch(s, top, H, mat) {
    const R = this.route, st = sampleAt(R, s), g = new THREE.Group();
    g.position.set(st.x, st.e, st.z); g.rotation.y = st.head + Math.PI;
    const half = ROAD_HALF + 1.0;
    g.add(this.mesh(this.plane, mat, 0, top - H / 2, 0, 2 * half, H, 1));
    const bar = this.bar;
    g.add(this.mesh(bar, this.post, 0, top + 0.04, 0, 2 * half + 0.3, 0.08, 0.08));
    g.add(this.mesh(bar, this.post, 0, top - H - 0.04, 0, 2 * half + 0.3, 0.08, 0.08));
    for (const px of [-half - 0.15, half + 0.15]) {
      const wx = st.x - Math.cos(st.head) * px, wz = st.z + Math.sin(st.head) * px;   // poteau posé sur le sol de chaque côté
      const gh = this.terrain.sample(wx, wz).h - st.e;
      g.add(this.mesh(this.postGeo, this.post, px, Math.min(0, gh) - 0.6, 0, 1.6, top + 0.7 - Math.min(0, gh), 1.6));
    }
    return g;
  }
  update(s, v = 0) {
    if (!this.route) return;
    this.poseMots(s, v);
    this.group.visible = this.enabled;
    if (Math.abs(s - this.built) > 800) this.build(s);
  }
}
