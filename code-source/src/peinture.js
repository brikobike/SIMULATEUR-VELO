// Message d'un copain peint sur la chaussée, comme au Tour de France (demande de Patrick, 2026-12-29). Dessin : banderole.js.
// La peinture reprend les triangles de la route déjà dessinée (road.js), recalés sur le texte : elle épouse exactement le
// goudron, les pavés, les routes étroites et un 2e passage posé sur le premier. Pas de peinture sur le gravier, les ponts,
// les carrefours ni les virages serrés : on cherche plus loin et, à défaut, le mot va sur une banderole (sansPlace).
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';
import { natural } from './trackshape.js';
import { dessineRoute, longueurRoute } from './banderole.js';

const PX = 1024, LOIN = 500, APRES = 60;
export class Peinture {
  constructor(scene) { this.scene = scene; this.attente = []; this.posees = []; this.sansPlace = null; this.route = null; }
  // tronçon suivant : les mots pas encore vus sont repeints plus loin
  setRoute(route) { this.attente = this.posees.map((o) => o.mot).concat(this.attente); this.posees.forEach((o) => this.efface(o)); this.posees = []; this.route = route; }
  ecrit(txt, de) { this.attente.push({ txt, de }); }
  vide() { this.posees.forEach((o) => this.efface(o)); this.posees = []; this.attente = []; }
  efface(o) { if (o.mesh) { this.scene.remove(o.mesh); o.mesh.geometry.dispose(); o.mesh.material.map.dispose(); o.mesh.material.dispose(); o.mesh = null; } }
  demi(i) { const r = this.route, c = r.surf ? r.surf[i] : 0, w = r.surfW ? r.surfW[i] : 0; return c === 0 ? (w > 2 && w < 2 * ROAD_HALF ? w / 2 : ROAD_HALF) : Math.max(w > 0.4 && w < 12 ? w : 0, 4) / 2; }
  // endroit où écrire : [virage (rad), demi-largeur] sur toute la longueur, ou null
  convient(s, L) {
    const r = this.route, a = Math.floor((s - 3) / r.step), b = Math.ceil((s + L + 3) / r.step); let v = 0, w = 9;
    if (a < 0 || b > r.n - 2) return null;
    for (let i = a; i <= b; i++) {
      if ((r.surf && natural(r.surf[i])) || (r.br && r.br[i]) || (r.clip && !Number.isNaN(r.clip[i]))) return null;
      let d = r.head[i + 1] - r.head[i]; d = Math.atan2(Math.sin(d), Math.cos(d)); v += Math.abs(d); w = Math.min(w, this.demi(i));
    }
    if (r.junctions?.some((j) => j > s - 9 && j < s + L + 9)) return null;
    return [v, w];
  }
  place(mot, s, v) {
    const L = longueurRoute(mot.txt, mot.de), der = this.posees.at(-1), x0 = Math.max(s + Math.max(110, Math.min(220, v * 16)), der ? der.s + der.L + 60 : 0);
    let best = null;
    for (let x = x0; x < x0 + LOIN; x += 6) { const c = this.convient(x, L); if (!c || c[0] > 0.9) continue; if (!best || c[0] < best.v - 0.05) best = { s: x, v: c[0], w: c[1] }; if (best.v < 0.12) break; }
    return best && { s: best.s, L, half: best.w * 0.86, mot, mesh: null };
  }
  pose(s, v) {
    while (this.attente.length && this.posees.length < 3) {
      const mot = this.attente.shift(), o = this.place(mot, s, v);
      if (o) this.posees.push(o); else this.sansPlace?.(mot);
    }
  }
  peint(o, road) {
    const r = this.route, axe = [], pos = [], nor = [], uv = [], P = new THREE.Vector3();
    for (let x = o.s - 4; x <= o.s + o.L + 4; x += 0.5) { const q = sampleAt(r, x); axe.push([q.x, q.z, q.e, Math.sin(q.head), Math.cos(q.head), x - o.s]); }
    const mil = sampleAt(r, o.s + o.L / 2), R = o.L / 2 + 14;
    const repere = (x, y, z) => {   // [le long, côté droit] de la route, null si trop loin ou à une autre hauteur
      let b = null, bd = 100; for (const a of axe) { const d = (x - a[0]) ** 2 + (z - a[1]) ** 2; if (d < bd) { bd = d; b = a; } }
      if (!b || Math.abs(y - b[2]) > 1.2) return null;
      const dx = x - b[0], dz = z - b[1]; return [b[5] + dx * b[3] + dz * b[4], -dx * b[4] + dz * b[3]];
    };
    for (const g of road.chunks.values()) for (const m of g.children) {
      if (!m.isMesh || m.isInstancedMesh || !(road.mats.includes(m.material) || m.material === road.trackMats[4])) continue;
      const A = m.geometry.attributes.position, N = m.geometry.attributes.normal, I = m.geometry.index, memo = new Map();
      const lu = (i) => { if (!memo.has(i)) { P.fromBufferAttribute(A, i); memo.set(i, Math.abs(P.x - mil.x) > R || Math.abs(P.z - mil.z) > R ? null : repere(P.x, P.y, P.z)); } return memo.get(i); };
      for (let k = 0; k < I.count; k += 3) {
        const t = [I.getX(k), I.getX(k + 1), I.getX(k + 2)], q = t.map(lu); if (q.some((e) => !e)) continue;
        if (q.every((e) => e[0] < 0) || q.every((e) => e[0] > o.L) || q.every((e) => e[1] < -o.half) || q.every((e) => e[1] > o.half)) continue;
        t.forEach((i, j) => { pos.push(A.getX(i), A.getY(i) + 0.006, A.getZ(i)); nor.push(N.getX(i), N.getY(i), N.getZ(i)); uv.push(q[j][1] / (2 * o.half) + 0.5, q[j][0] / o.L); });
      }
    }
    if (!pos.length) return false;   // route pas encore dessinée à cet endroit
    const c = document.createElement('canvas'); c.width = PX; c.height = Math.min(2048, Math.round(o.L * 85)); dessineRoute(c.getContext('2d'), o.mot.txt, o.mot.de, c.width, c.height);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    o.mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, roughness: 0.75, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
    o.mesh.receiveShadow = true; o.mesh.renderOrder = -0.5;   // après les pistes et le goudron usé, avant les autres objets transparents
    this.scene.add(o.mesh); return true;
  }
  update(s, v, road, visible = true) {
    if (!this.route || !road || road.r !== this.route) return;
    if (this.posees.some((o) => s > o.s + o.L + APRES)) this.posees = this.posees.filter((o) => { if (s <= o.s + o.L + APRES) return true; this.efface(o); return false; });
    if (this.attente.length) this.pose(s, v);
    for (const o of this.posees) { if (!o.mesh && o.s - s < 450) this.peint(o, road); if (o.mesh) o.mesh.visible = visible; }
  }
}
