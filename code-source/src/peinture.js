// Message d'un copain peint sur la chaussée, comme au Tour de France (demande de Patrick, 2026-12-29). Dessin : banderole.js.
// La peinture reprend les triangles de la route déjà dessinée (road.js), recalés sur le texte : elle épouse exactement le
// goudron, les pavés, les routes étroites et un 2e passage posé sur le premier. Pas de peinture sur le gravier, les ponts,
// les carrefours ni les virages serrés : on cherche plus loin et, à défaut, le mot va sur une banderole (sansPlace).
// 13.06+ (Patrick : « les marquages ne doivent pas s'afficher devant le cycliste comme par magie, il faut qu'il le découvre en
// arrivant dessus ») : on ne peint, et on n'efface, que là où l'image affichée ne peut pas le montrer (seVoit) : hors du
// cadre, caché par le relief, ou si loin que le mot entier tiendrait dans quelques pixels.
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';
import { natural } from './trackshape.js';
import { dessineRoute, longueurRoute } from './banderole.js';

const PX = 1024, PRES = 90, LOIN = 3000, APRES = 60, PAS = 6, PAR_IMAGE = 40;   // PAR_IMAGE : endroits examinés par image (et 4 calculs de vue au plus), pour ne pas la ralentir
export class Peinture {
  constructor(scene) { this.scene = scene; this.attente = []; this.posees = []; this.sansPlace = null; this.route = null; this.s = 0; this.q = null; }
  // tronçon suivant : les mots pas encore vus sont repeints plus loin
  setRoute(route) { this.attente = this.posees.filter((o) => o.s > this.s).map((o) => o.mot).concat(this.attente); this.posees.forEach((o) => this.efface(o)); this.posees = []; this.route = route; this.q = null; this.s = -1; }
  ecrit(txt, de) { this.attente.push({ txt, de }); }
  vide() { this.posees.forEach((o) => this.efface(o)); this.posees = []; this.attente = []; this.q = null; }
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
  // le mot de s à s + L se verrait-il sur l'image affichée ? (vue = { cam, h : hauteur de l'image en pixels, sol(x, z) })
  seVoit(s, L, half, vue) {
    const { cam, h, sol } = vue, P = [], V = new THREE.Vector3(), C = cam.position;
    for (const k of [0, 0.5, 1]) { const q = sampleAt(this.route, s + L * k), rx = -Math.cos(q.head), rz = Math.sin(q.head); for (const w of [-half, 0, half]) P.push([q.x + rx * w, q.e + 0.07, q.z + rz * w]); }
    // au moins 1080 : l'image peut être recopiée sur un téléviseur ; marge de 15 % autour du cadre
    const H = Math.max(h, 1080) / 2, W = H * cam.aspect, E = P.map(([x, y, z]) => { V.set(x, y, z).applyMatrix4(cam.matrixWorldInverse); return V.z > -0.1 ? null : (V.applyMatrix4(cam.projectionMatrix), [V.x, V.y]); });
    if (E.every((e) => !e)) return false;
    if (E.every((e) => e)) {
      for (const j of [0, 1]) for (const g of [-1, 1]) if (E.every((e) => e[j] * g > 1.15)) return false;
      // surface du mot à l'écran, en deux moitiés (route qui tourne) : 25 pixels = une bande d'un pixel de haut, à plus de 200 m
      const X = E.map((e) => [e[0] * W, e[1] * H]), aire = (...i) => Math.abs(i.reduce((A, k, n) => { const p = X[k], q = X[i[(n + 1) % 4]]; return A + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
      if (aire(0, 2, 5, 3) + aire(3, 5, 8, 6) < 25) return false;
    }
    // caché par le relief : chaque point doit avoir au moins un mètre de terrain devant lui
    return P.some(([x, y, z]) => {
      const D = Math.hypot(x - C.x, z - C.z), n = Math.ceil(D / 7);
      for (let i = 1; i < n; i++) { const t = i / n; if (D * (1 - t) < 6) break; if (sol(C.x + (x - C.x) * t, C.z + (z - C.z) * t) > C.y + (y - C.y) * t + 1) return false; }
      return true;
    });
  }
  // prochain mot : endroits examinés de proche en proche, quelques-uns par image ; le premier qui ne se voit pas est pris
  cherche(s, vue) {
    const mot = this.attente[0], L = longueurRoute(mot.txt, mot.de), der = this.posees.at(-1), bas = Math.max(s + PRES, der ? der.s + der.L + 60 : 0);
    const q = this.q ||= { x: bas, virage: 0.35, bon: false, essais: 0, reprise: 0 };
    if (s < q.reprise) return;
    for (let k = 0, vues = 0; k < PAR_IMAGE && vues < 4; k++) {
      q.x = Math.max(q.x, bas);
      if (q.x > s + LOIN || q.x + L + 10 > this.route.length) {   // rien sur 3 km ou jusqu'à l'arrivée
        if (q.virage < 0.9) { q.virage = 0.9; q.x = bas; return; }
        if (!q.bon || q.essais++ > 20) { this.attente.shift(); this.q = null; this.sansPlace?.(mot); return; }
        q.reprise = s + 30; q.x = bas; q.virage = 0.35; q.bon = false; return;   // de la place, mais tout est en vue : on roule un peu et on recommence
      }
      const c = this.convient(q.x, L);
      if (c && c[0] <= q.virage) { q.bon = true; vues++; const half = c[1] * 0.86; if (!this.seVoit(q.x, L, half, vue)) { this.attente.shift(); this.q = null; this.posees.push({ s: q.x, L, half, mot, mesh: null, sansRoute: false }); return; } }
      q.x += PAS;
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
  update(s, road, vue, visible = true) {
    if (!this.route || !road || road.r !== this.route) return;
    this.s = s; vue.cam.updateMatrixWorld();
    this.posees = this.posees.filter((o) => { const d = s - o.s - o.L; if (d <= APRES || (o.mesh && d < 3000 && this.seVoit(o.s, o.L, o.half, vue))) return true; this.efface(o); return false; });
    for (const o of this.posees.slice()) {
      if (!o.mesh) {
        // tronçon de route pas encore dessiné : le mot arrivera avec lui, dans la même image ; sinon, on revérifie qu'il ne se voit pas
        if (!o.sansRoute && this.seVoit(o.s, o.L, o.half, vue)) { this.posees.splice(this.posees.indexOf(o), 1); this.attente.unshift(o.mot); this.q = null; continue; }
        o.sansRoute = !this.peint(o, road);
      }
      if (o.mesh) o.mesh.visible = visible;
    }
    if (this.attente.length && this.posees.filter((o) => o.s > s).length < 3) this.cherche(s, vue);
  }
}
