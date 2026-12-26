// Banderoles « www.briko-bike.com » au bord de la route : arche au départ et aux cols,
// banderole avant les villages et de temps en temps (tous les ~7 km). Construites seulement près du cycliste.
import * as THREE from 'three';
import { sampleAt, offBridge } from './route.js';
import { ROAD_HALF } from './road.js';
import { dessineBanderole, BAN_W, BAN_H } from './banderole.js';

export const SITE = 'www.briko-bike.com';
const EVERY = 5000;

function bannerTex(txt = SITE, bg = '#ffffff', fg = '#12233f', band = '#d7262e') {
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

// mot d'encouragement d'un copain, signé, à la place de l'adresse du site
function motMat(m) {
  const c = document.createElement('canvas'); c.width = BAN_W; c.height = BAN_H; dessineBanderole(c.getContext('2d'), m.txt, m.de);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, side: THREE.DoubleSide });
}

export class Banners {
  constructor(scene) {
    this.scene = scene; this.group = new THREE.Group(); scene.add(this.group);
    this.list = []; this.built = -1e9; this.enabled = true;
    this.mots = [];        // encouragements reçus, pas encore posés sur une banderole
    this.sansPlace = null; // (mot) => … : plus assez de route devant, l'appli l'affiche autrement
    this.mat = null; this.post = new THREE.MeshStandardMaterial({ color: 0xc9cdd2, roughness: 0.45, metalness: 0.6 });
    this.postGeo = new THREE.CylinderGeometry(0.045, 0.045, 1, 8); this.postGeo.translate(0, 0.5, 0);
    this.plane = new THREE.PlaneGeometry(1, 1); this.bar = new THREE.BoxGeometry(1, 1, 1);
  }
  material() { return this.mat ||= new THREE.MeshStandardMaterial({ map: bannerTex(), roughness: 0.75, side: THREE.DoubleSide }); }
  // places : [{s, typ (1 = col), imp}] ; positions choisies une fois par parcours
  setRoute(route, terrain) {
    this.mots = this.list.filter(o => o.mot).map(o => o.mot).concat(this.mots);   // tronçon suivant : les mots pas encore vus sont reposés
    for (const m of this.mots) this.oublie(m);
    this.route = route; this.terrain = terrain; this.clear(); this.built = -1e9;
    const L = route.length, out = [];
    const add = (s, kind) => { s = offBridge(route, s); if (s > 60 && s < L - 30 && !out.some(o => Math.abs(o.s - s) < 1600)) out.push({ s, kind }); };
    add(Math.min(160, L / 2), 'arch');
    for (const p of route.places || []) if (p.typ === 1) add(p.s, 'arch');
    for (const p of route.places || []) if (p.typ === 0 && p.imp <= 2) add(p.s - 220, 'side');
    for (let s = EVERY / 2; s < L; s += EVERY) add(s, 'side');
    if (L > 2000) add(L - 250, 'arch');
    this.list = out.sort((a, b) => a.s - b.s);
  }
  // départ en cours de parcours (reprise, saut) : une arche juste devant, sauf s'il y a déjà une banderole tout près
  addStart(s0) {
    if (!this.route) return;
    const s = offBridge(this.route, s0 + 140);
    if (s > this.route.length - 30 || this.list.some(o => o.s > s0 && o.s - s0 < 1200)) return;
    this.list = this.list.filter(o => !o.start).concat([{ s, kind: 'arch', start: 1 }]).sort((a, b) => a.s - b.s);
    this.built = -1e9;
  }
  // course en ligne : grande arche « WWW.BRIKO-BIKE.COM » sur la ligne de départ et sur la ligne d'arrivée (null = retirer)
  setRace(d0, d1, labels = ['DÉPART', 'ARRIVÉE']) {
    if (!this.route) return;
    this.list = this.list.filter(o => !o.race && !o.start);
    if (d0 != null) {
      this.list = this.list.filter(o => Math.abs(o.s - d0) > 250 && Math.abs(o.s - d1) > 250);
      this.list.push({ s: d0 + 14, kind: 'race', race: 1, label: labels[0] }, { s: d1, kind: 'race', race: 2, label: labels[1] });
      this.list.sort((a, b) => a.s - b.s);
    }
    this.built = -1e9;
  }
  // ---- encouragements : le mot remplace l'adresse du site sur la prochaine banderole. S'il n'y en a pas d'assez proche,
  // une arche est posée devant (30 s de route environ) et retirée après le passage. Un mot par banderole, dans l'ordre.
  encourage(txt, de) { this.mots.push({ txt, de }); }
  oublie(m) { if (m.mat) { m.mat.map.dispose(); m.mat.dispose(); m.mat = null; } }
  // nouvelle sortie : les mots de la précédente ne reviennent pas
  videMots() { this.mots = []; for (const o of this.list) if (o.mot) { this.oublie(o.mot); o.mot = null; } this.list = this.list.filter(o => !o.mobile); this.built = -1e9; }
  poseMots(s, v) {
    for (const o of this.list) if (o.mot && s > o.s + 120) { this.oublie(o.mot); o.mot = null; this.built = -1e9; }
    if (this.list.some(o => o.mobile && !o.mot)) this.list = this.list.filter(o => !o.mobile || o.mot);
    while (this.mots.length) {
      const pris = this.list.filter(o => o.mot && o.s > s), fin = pris.length ? pris[pris.length - 1].s : -1e9;
      const devant = Math.max(180, Math.min(300, v * 30)), de = Math.max(s + 100, fin + 60);
      let o = this.list.find(b => !b.mot && b.kind !== 'race' && b.s > de && b.s < Math.max(s + 400, fin + 250));
      if (!o) {
        let x = Math.max(s + devant, fin + 200);
        for (const b of this.list) if (Math.abs(b.s - x) < 40) x = b.s + 40;   // jamais collée à une autre (arche de course)
        for (const b of this.route.bridges || []) if (x > b.s0 - 4 && x < b.s1 + 4) x = b.s1 + 6;   // jamais sur un pont
        if (x > this.route.length - 30) {
          if (pris.length) return;                               // encore des mots devant : on attend qu'ils soient passés
          this.sansPlace?.(this.mots.shift()); continue;
        }
        o = { s: x, kind: 'arch', mobile: 1 }; this.list.push(o); this.list.sort((a, b) => a.s - b.s);
      }
      o.mot = this.mots.shift(); this.built = -1e9;
    }
  }
  raceArch(s, label) {
    const g = this.arch(s, 6.2, SITE.toUpperCase());
    const half = ROAD_HALF + 1.0, mat = (this.lab ||= {})[label] ||= new THREE.MeshStandardMaterial({ map: bannerTex(label, '#d7262e', '#ffffff', '#12233f'), roughness: 0.75, side: THREE.DoubleSide });
    g.add(this.mesh(this.plane, mat, 0, 6.2 - 0.95 - 0.08 - 0.45, 0, half * 1.1, 0.9, 1));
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
    for (const b of this.list) if (b.s > s - 400 && b.s < s + 2600) this.group.add(b.kind === 'race' ? this.raceArch(b.s, b.label) : b.kind === 'arch' ? this.arch(b.s, 4.6, null, b.mot) : this.side(b.s, Math.round(b.s / 100) % 2 ? 1 : -1, b.mot));
  }
  mesh(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; return m; }
  // banderole sur deux poteaux, tournée vers les cyclistes qui arrivent
  side(s, side, mot) {
    const R = this.route, st = sampleAt(R, s), g = new THREE.Group();
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), fx = Math.sin(st.head), fz = Math.cos(st.head);
    const off = ROAD_HALF + 1.7, x = st.x + rx * side * off, z = st.z + rz * side * off;
    const h = Math.min(this.terrain.sample(x, z).h, st.e + 1.5);
    const a = 0.55, nx = -fx * Math.cos(a) - rx * side * Math.sin(a), nz = -fz * Math.cos(a) - rz * side * Math.sin(a);
    g.position.set(x, h, z); g.rotation.y = Math.atan2(nx, nz);
    const W = mot ? 5 : 4.2, H = mot ? W * BAN_H / BAN_W : 0.95, y0 = 0.4;   // un mot : toile un peu plus grande, à lire en roulant
    g.add(this.mesh(this.plane, mot ? (mot.mat ||= motMat(mot)) : this.material(), 0, y0 + H / 2, 0, W, H, 1));
    for (const px of [-W / 2, W / 2]) g.add(this.mesh(this.postGeo, this.post, px, -0.3, -0.03, 1, y0 + H + 0.35, 1));
    return g;
  }
  // arche au-dessus de la route (départ, cols, arrivée)
  arch(s, top = 4.6, txt = null, mot = null) {
    const R = this.route, st = sampleAt(R, s), g = new THREE.Group();
    g.position.set(st.x, st.e, st.z); g.rotation.y = st.head + Math.PI;
    const half = ROAD_HALF + 1.0, H = mot ? 2 * half * BAN_H / BAN_W : 0.95;
    if (mot) top += H - 0.95;   // toile plus haute, même passage dessous
    const mat = mot ? (mot.mat ||= motMat(mot)) : txt ? (this.big ||= new THREE.MeshStandardMaterial({ map: bannerTex(txt), roughness: 0.75, side: THREE.DoubleSide })) : this.material();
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
