// Bulle au-dessus du point d'eau (13.52, Patrick : « une petite bulle qui s'affiche lorsque l'on s'approche d'un point d'eau pour bien le
// repérer ») : goutte bleue, « Eau potable » ou « Fontaine », distance restante. Une seule à la fois, toujours lisible (même derrière un
// arbre), taille constante à l'écran ; elle s'efface une fois le point d'eau passé. Points d'eau : rue.approches (rue.js).
import * as THREE from 'three';
import { t } from './i18n.js';
import { dessinGoutte } from './rue.js';

const AVANT = 150, APRES = 4, W = 560, H = 176, BLEU = '#1467b3';
// prochain point d'eau à signaler à la position s (m), ou null
export const prochaine = (L, s) => L.find(p => p.s >= s - APRES && p.s - s <= AVANT) || null;
export const distance = (p, s) => Math.max(10, Math.round((Math.max(0, p.s - s) + (p.d > 15 ? p.d : 0)) / 10) * 10);

export class BulleEau {
  constructor(scene) {
    const c = document.createElement('canvas'); c.width = W; c.height = H; this.g = c.getContext('2d');
    this.map = new THREE.CanvasTexture(c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.generateMipmaps = false; this.map.minFilter = THREE.LinearFilter;
    this.sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, transparent: true, opacity: 0, sizeAttenuation: false, depthTest: false, depthWrite: false, fog: false, toneMapped: false }));
    this.sp.center.set(0.5, 0); this.sp.renderOrder = 40; this.sp.frustumCulled = false; this.sp.visible = false; this.sp.name = 'bulleEau'; scene.add(this.sp); this.p = null;
    // la pointe est à part : près du bord de l'image, la bulle glisse pour rester entière et la pointe reste sur le point d'eau
    const q = document.createElement('canvas'); q.width = q.height = 64; const g = q.getContext('2d'); g.beginPath(); g.moveTo(8, 0); g.lineTo(32, 32); g.lineTo(56, 0); g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = BLEU; g.fillStyle = '#ffffff'; g.fill(); g.stroke();
    const mp = new THREE.CanvasTexture(q); mp.colorSpace = THREE.SRGBColorSpace; mp.generateMipmaps = false; mp.minFilter = THREE.LinearFilter;
    this.pt = new THREE.Sprite(this.sp.material.clone()); this.pt.material.map = mp; this.pt.center.set(0.5, 28 / 64); this.pt.renderOrder = 41; this.pt.frustumCulled = false; this.pt.visible = false; this.pt.name = 'bulleEau'; scene.add(this.pt); this.v = new THREE.Vector3();
  }
  dessine(nom, m) {
    const g = this.g, h = H - 34;  // la pointe occupe le bas
    const txt = m + ' m'; g.clearRect(0, 0, W, H);
    let f = 52; const F = (k) => { g.font = `bold ${k}px Arial, Helvetica, sans-serif`; }; F(f); while (g.measureText(nom).width > W - 190) F(f -= 3);
    const l = Math.max(g.measureText(nom).width, 150) + 168, x = (W - l) / 2;
    this.l = l; g.beginPath(); g.roundRect(x, 6, l, h, h / 2);
    g.lineWidth = 8; g.lineJoin = 'round'; g.strokeStyle = BLEU; g.stroke(); g.fillStyle = '#ffffff'; g.fill();
    g.fillStyle = BLEU; dessinGoutte(g, x + 72, 6 + h / 2 + 9, 34); g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(nom, x + 126, 52);
    g.fillStyle = '#26323a'; F(46); g.fillText(txt, x + 126, 106); this.map.needsUpdate = true;
  }
  // actif : sortie en cours ; hauteur : celle de l'image, en pixels de page
  update(dt, rue, s, terrain, camera, hauteur, largeur, actif) {
    const p = actif && rue.on ? prochaine(rue.approches, s) : null, m = this.sp.material;
    if (p && p !== this.p && m.opacity < 0.02 || p && !rue.approches.includes(this.p)) { this.p = p; this.sp.position.set(p.x, terrain.sample(p.x, p.z).h + (p.k === 2 ? 2.6 : 3), p.z); }
    if (!actif || !rue.on) m.opacity = 0;
    m.opacity = Math.max(0, Math.min(1, m.opacity + (p && p === this.p ? dt : -dt) / 0.4)); this.sp.visible = this.pt.visible = m.opacity > 0.01; this.pt.material.opacity = m.opacity; if (!this.sp.visible) return;
    const nom = t(this.p.k === 2 ? 'Eau potable' : 'Fontaine'), d = distance(this.p, s), cle = nom + d; if (cle !== this.cle) { this.cle = cle; this.dessine(nom, d); }
    const px = Math.max(44, Math.min(72, hauteur * 0.075, largeur * 0.13)), y = 2 * px / (hauteur * camera.projectionMatrix.elements[5]); this.sp.scale.set(y * W / H, y, 1); this.pt.scale.set(y * 64 / H, y * 64 / H, 1);
    // décalage (en largeurs de bulle) pour rester à l'image, sans jamais se détacher de la pointe
    const v = this.v.copy(this.sp.position).project(camera), u = px * W / H, k = this.l / W / 2, X = v.x * largeur / 2, lim = largeur / 2 - 6 - k * u, bord = k - 0.13;
    const dx = Math.max(-bord, Math.min(bord, (Math.max(-lim, Math.min(lim, X)) - X) / u)); this.dx = dx; this.sp.center.x = 0.5 - dx; this.pt.position.copy(this.sp.position);
  }
}
