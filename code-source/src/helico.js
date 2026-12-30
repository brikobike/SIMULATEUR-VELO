// Vue hélicoptère (demande de Patrick, 2026-12-29) : caméra haute (300 m), d'où l'on voit les villages et les lacets autour.
// D'aussi haut la route et le cycliste ne font plus qu'un ou deux points d'image : le parcours est redessiné par-dessus le
// décor (orange = à faire, blanc = déjà passé), avec un repère à la place du cycliste. Un tronçon caché par une montagne
// reste visible en transparence.
import * as THREE from 'three';
import { LineSegments2 } from 'three/addons/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/addons/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/addons/lines/LineMaterial.js';

export const PORTEE = 6000;    // paysage au moins jusqu'à cette distance (m), même en qualité basse
export const PRES = 5;         // plan proche de la caméra (m) : à 0,3 m, l'eau et le sol se disputaient la même profondeur vus de si haut
const PAS = 10, DEVANT = 6000; // un trait tous les 10 m ; la caméra regarde vers les 6 km à venir
const FAIT = new THREE.Color(0xffffff), RESTE = new THREE.Color(0xff7a1a);

// direction générale du parcours (rad, comme route.head) : barycentre des 6 prochains km ; près de l'arrivée, d'où l'on vient.
// Les lacets ne font donc pas tourner la caméra.
export function capGeneral(r, s, avant) {
  const moyenne = (a, b) => { let x = 0, z = 0; for (let k = 0; k < 24; k++) { const i = Math.min(r.n - 1, Math.max(0, Math.round((a + (b - a) * (k + 0.5) / 24) / r.step))); x += r.x[i] / 24; z += r.z[i] / 24; } return [x, z]; };
  const i = Math.min(r.n - 1, Math.max(0, Math.round(s / r.step))), f = Math.min(1, Math.max(0, (r.length - s) / 2000));
  const [ax, az] = moyenne(s, Math.min(r.length, s + DEVANT)), [bx, bz] = moyenne(Math.max(0, s - DEVANT), s);
  const dx = (ax - r.x[i]) * f + (r.x[i] - bx) * (1 - f), dz = (az - r.z[i]) * f + (r.z[i] - bz) * (1 - f);
  return Math.hypot(dx, dz) < 60 ? avant : Math.atan2(dx, dz);   // boucle revenue sur elle-même : on garde le cap
}
// rapproche l'angle a de b par le plus court chemin
export function versCap(a, b, k) { const d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); return a + d * k; }

function repere() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (const [r, col] of [[60, 'rgba(0,0,0,.35)'], [54, '#fff'], [40, '#ff7a1a'], [15, '#fff']]) { g.fillStyle = col; g.beginPath(); g.arc(64, 64, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Helico {
  constructor(scene) { this.scene = scene; this.route = null; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.cap = 0; this.vu = 0; }
  bati(route) {
    this.vide(); this.route = route;
    const N = Math.max(1, Math.ceil(route.length / PAS)), P = new Float32Array(N * 6), C = new Float32Array(N * 6), pas = PAS / route.step;
    for (let k = 0; k < N; k++) for (let e = 0; e < 2; e++) {
      const i = Math.min(route.n - 1, Math.round((k + e) * pas)), o = k * 6 + e * 3;
      P[o] = route.x[i]; P[o + 1] = route.e[i] + 3; P[o + 2] = route.z[i]; RESTE.toArray(C, o);
    }
    const geo = new LineSegmentsGeometry(); geo.setPositions(P); geo.setColors(C); this.col = geo.attributes.instanceColorStart.data; this.N = N; this.fait = 0;
    this.traits = [];
    const trait = (linewidth, o) => { const m = new LineSegments2(geo, new LineMaterial({ linewidth, fog: true, toneMapped: false, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -300, ...o })); m.frustumCulled = false; this.g.add(m); this.traits.push([m, linewidth]); return m; };
    // polygonOffset : le trait, plus large que la route, était rongé par la pente juste à côté
    // vu à travers la montagne, puis liseré sombre, puis le trait
    trait(3, { vertexColors: true, depthTest: false, opacity: 0.38 }).renderOrder = 50;
    trait(8, { color: 0x1c1208, opacity: 0.55 }).renderOrder = 51;
    trait(5, { vertexColors: true }).renderOrder = 52;
    this.pt = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tex ||= repere(), sizeAttenuation: false, depthTest: false, transparent: true, fog: false, toneMapped: false }));
    this.pt.renderOrder = 53; this.g.add(this.pt);
  }
  vide() { for (const o of [...this.g.children]) { this.g.remove(o); if (o.isLineSegments2) o.geometry.dispose(); o.material.dispose(); } this.route = null; }
  update(actif, route, s, x, y, z, camera) {
    this.g.visible = actif; if (!actif) return;
    if (this.route !== route) this.bati(route);
    // de près, un trait fin laisse voir la vraie route ; de haut, il la remplace
    { const k = Math.min(1, Math.max(0.5, this.haut / 1500)); this.traits.forEach(([m, w]) => { m.material.linewidth = w * k; }); }
    const n = Math.min(this.N, Math.max(0, Math.round(s / PAS)));
    if (n !== this.fait) {   // seuls les traits qui changent de couleur sont renvoyés à la carte graphique
      const a = Math.min(n, this.fait), b = Math.max(n, this.fait), c = n > this.fait ? FAIT : RESTE;
      for (let k = a; k < b; k++) { c.toArray(this.col.array, k * 6); c.toArray(this.col.array, k * 6 + 3); }
      this.col.clearUpdateRanges(); this.col.addUpdateRange(a * 6, (b - a) * 6); this.col.needsUpdate = true; this.fait = n;
    }
    this.pt.position.set(x, y + 3, z);
    const t = 0.05 * Math.max(1, 680 / innerHeight) * Math.tan(camera.fov * Math.PI / 360) / Math.tan(31 * Math.PI / 180); this.pt.scale.set(t, t, 1);
  }
}
