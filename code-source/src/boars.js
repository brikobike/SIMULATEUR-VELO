// Sangliers corses : laies, mâles et marcassins rayés, en bord de route ; ils fouillent le sol
// et traversent parfois la route devant le cycliste. Aucun blocage : ils passent devant puis s'éloignent.
import * as THREE from 'three';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';
import { rng } from './textures.js';
import { makeAnimal, SPECIES } from './animals.js';
import { regionXZ, pickAnimal } from './regions.js';

function furTexture(striped) {
  // u = tour du corps, v = longueur ; le dos est à u = 0,25 (soies sombres), les rayures des marcassins suivent le corps
  const W = 256, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), r = rng(striped ? 91 : 90);
  g.fillStyle = striped ? '#7d5a3a' : '#5e4c3e'; g.fillRect(0, 0, W, H);
  if (striped) for (const [u, w, col] of [[0.25, 10, '#4a321f'], [0.15, 9, '#cfa66e'], [0.35, 9, '#cfa66e'], [0.07, 8, '#5a3d26'], [0.43, 8, '#5a3d26'], [0.0, 8, '#c39a66'], [0.5, 8, '#c39a66']])
    { g.fillStyle = col; g.fillRect(u * W - w / 2, 0, w, H); }
  else { const gr = g.createLinearGradient(0.1 * W, 0, 0.4 * W, 0); gr.addColorStop(0, 'rgba(25,20,16,0)'); gr.addColorStop(0.5, 'rgba(25,20,16,.85)'); gr.addColorStop(1, 'rgba(25,20,16,0)'); g.fillStyle = gr; g.fillRect(0.1 * W, 0, 0.3 * W, H);
    const gb = g.createLinearGradient(0.6 * W, 0, 0.9 * W, 0); gb.addColorStop(0, 'rgba(140,120,100,0)'); gb.addColorStop(0.5, 'rgba(140,120,100,.35)'); gb.addColorStop(1, 'rgba(140,120,100,0)'); g.fillStyle = gb; g.fillRect(0.6 * W, 0, 0.3 * W, H); }
  for (let k = 0; k < 6000; k++) {
    const x = r() * W, y = r() * H, v = striped ? 60 + r() * 90 : 35 + r() * 75;
    g.strokeStyle = `rgba(${v + 15 | 0},${v | 0},${v * 0.8 | 0},.6)`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 3 + r() * 6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}

// corps d'un seul tenant : profil tourné autour de l'axe avant-arrière, puis déformé (garrot haut, ventre, dos)
function latheAlong(profile, seg = 18) {
  const g = new THREE.LatheGeometry(profile.map(([z, r]) => new THREE.Vector2(r, z)), seg);
  g.rotateX(Math.PI / 2);            // l'axe du tour devient l'axe z (avant)
  g.rotateZ(Math.PI / 2);            // couture sous le ventre, dos en u = 0,25
  return g;
}
function bodyGeo() {
  const g = latheAlong([[-0.78, 0.0], [-0.74, 0.12], [-0.62, 0.24], [-0.4, 0.3], [-0.1, 0.32], [0.18, 0.36], [0.38, 0.35], [0.5, 0.28], [0.56, 0.0]]);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    x *= 0.72;                                                   // plus étroit que haut
    if (y > 0) y *= 1 + 0.35 * Math.max(0, Math.min(1, (z + 0.1) / 0.5));   // garrot
    else y *= 0.85;
    y += 0.06 * Math.max(0, (z + 0.2)) ;                         // dos qui monte vers l'avant
    p.setXYZ(i, x, y, z);
  }
  g.computeVertexNormals(); return g;
}
function headGeo() {
  const g = latheAlong([[-0.05, 0.0], [0.0, 0.23], [0.12, 0.22], [0.3, 0.15], [0.5, 0.085], [0.56, 0.075], [0.565, 0.0]]);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 0.8, y * (y > 0 ? 1.1 : 0.8), z); }
  g.computeVertexNormals(); return g;
}
const BODY = bodyGeo(), HEAD = headGeo();

const FUR = furTexture(false), FUR_Y = furTexture(true);
const M = {
  fur: new THREE.MeshStandardMaterial({ map: FUR, roughness: 1 }),
  furY: new THREE.MeshStandardMaterial({ map: FUR_Y, roughness: 1 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x1c1714, roughness: 0.9 }),
  snout: new THREE.MeshStandardMaterial({ color: 0x4a3a36, roughness: 0.6 }),
  tusk: new THREE.MeshStandardMaterial({ color: 0xeee6d2, roughness: 0.4 }),
  eye: new THREE.MeshStandardMaterial({ color: 0x080808, roughness: 0.2 }),
};

export function makeBoar(young, male) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const fur = young ? M.furY : M.fur;
  const trunk = new THREE.Mesh(BODY, fur); trunk.position.y = 0.55; trunk.castShadow = true; body.add(trunk);
  // tête (pivot à la nuque, pour fouiller le sol)
  const head = new THREE.Group(); head.position.set(0, 0.63, 0.42); body.add(head);
  const skull = new THREE.Mesh(HEAD, fur); skull.rotation.x = 0.45; skull.castShadow = true; head.add(skull);
  const tip = new THREE.Vector3(0, 0, 0.56).applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.45);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.03, 14), M.snout); disc.rotation.x = Math.PI / 2 + 0.45; disc.position.copy(tip); head.add(disc);
  for (const s of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.16, 6), M.dark); ear.position.set(s * 0.11, 0.2, 0.02); ear.rotation.set(-0.5, 0, s * 0.35); head.add(ear);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 4), M.eye); eye.position.set(s * 0.12, 0.08, 0.2); head.add(eye);
    if (male) { const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.09, 5), M.tusk); tusk.position.copy(tip).add(new THREE.Vector3(s * 0.06, 0.0, -0.1)); tusk.rotation.set(-0.9, 0, s * -0.4); head.add(tusk); }
  }
  // queue
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.018, 0.24, 5), M.dark); tail.position.set(0, 0.57, -0.84); tail.rotation.x = 0.35; body.add(tail);
  // pattes : pivot dans le corps, cuisse en fourrure puis canon sombre et sabot
  const legs = [];
  for (const [x, z, ph] of [[-0.12, 0.28, 0], [0.12, 0.28, Math.PI], [-0.11, -0.45, Math.PI], [0.11, -0.45, 0]]) {
    const L = new THREE.Group(); L.position.set(x, 0.47, z);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.05, 0.3, 8), fur); up.position.y = -0.08; up.castShadow = true;
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.032, 0.24, 6), M.dark); lo.position.y = -0.32; lo.castShadow = true;
    const hoof = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.04, 0.07), M.dark); hoof.position.set(0, -0.45, 0.012);
    L.add(up, lo, hoof); body.add(L); legs.push([L, ph]);
  }
  const s = young ? 0.42 : male ? 1.12 : 1.0;
  root.scale.setScalar(s);
  let phase = Math.random() * 6, graze = Math.random() * 6;
  root.userData.animate = (dt, speed, grazing) => {
    phase += dt * (speed / (0.55 * s)) * 2.2;
    graze += dt * (1.3 + Math.random() * 0.4);
    const amp = Math.min(0.6, speed * 0.22);
    for (const [L, ph] of legs) L.rotation.x = Math.sin(phase + ph) * amp;
    body.position.y = Math.abs(Math.sin(phase)) * amp * 0.05;
    head.rotation.x = grazing ? 0.55 + Math.sin(graze * 2.1) * 0.12 : 0.05 + Math.sin(phase) * amp * 0.08;
    head.rotation.y = grazing ? Math.sin(graze * 0.7) * 0.25 : 0;
    tail.rotation.z = Math.sin(graze * 5) * 0.4;
  };
  return root;
}

// Gestion des hardes le long du parcours
export class Boars {
  constructor(scene) { this.scene = scene; this.herds = []; this.nextAt = 400; this.enabled = true; this.r = rng(4242); }
  reset(s) { for (const h of this.herds) for (const a of h.animals) { this.scene.remove(a.obj); a.obj.traverse(o => o.geometry?.dispose()); } this.herds = []; this.nextAt = s + 200 + this.r() * 400; }
  // renvoie false si l'endroit ne convient pas (mer, falaise) : on réessaie un peu plus loin
  spawn(route, terrain, s) {
    const r = this.r, at = s + 110 + r() * 80;
    if (at > route.length - 50) return false;
    const st = sampleAt(route, at), first = r() < 0.5 ? -1 : 1;
    const rx = -Math.cos(st.head), rz = Math.sin(st.head), off = ROAD_HALF + 3 + r() * 6;
    let side = 0, cx = 0, cz = 0;
    for (const sd of [first, -first]) {                 // côté terre, à peu près au niveau de la route (visible)
      const x = st.x + rx * sd * off, z = st.z + rz * sd * off, h = terrain.sample(x, z).h;
      if (h > 1.5 && Math.abs(h - st.e) < 4) { side = sd; cx = x; cz = z; break; }
    }
    if (!side) return false;
    // espèce typique de la région (sanglier, vaches, chèvres, éléphants…) ; ?animal=xxx pour tester
    const kind = this.force || pickAnimal(regionXZ(cx, cz, st.e), r), SPc = SPECIES[kind];
    const animals = [], spread = SPc ? Math.max(6, SPc.L * 3) : 6;
    const add = (young, male) => {
      const obj = kind === 'boar' ? makeBoar(young, male) : makeAnimal(kind, young, male, 1 + Math.floor(r() * 97)); this.scene.add(obj);
      const a = { obj, x: cx + (r() - 0.5) * spread, z: cz + (r() - 0.5) * spread, dir: r() * 6.28, speed: 0, young, wander: r() * 3 };
      animals.push(a);
    };
    if (kind === 'boar') {
      const n = 1 + Math.floor(r() * 2.2), piglets = r() < 0.75 ? 2 + Math.floor(r() * 4) : 0;
      for (let k = 0; k < Math.max(1, n); k++) add(false, k === 0 && r() < 0.4);
      for (let k = 0; k < piglets; k++) add(true, false);
    } else {
      const [a0, a1] = SPc.herd, n = a0 + Math.floor(r() * (a1 - a0 + 1));
      for (let k = 0; k < n; k++) add(k > 0 && r() < 0.25 && kind !== 'donkey', k === 0 || r() < 0.3);
    }
    // une fois sur deux, la harde traverse la route quand le cycliste approche
    this.herds.push({ at, side, animals, kind, cross: r() < 0.75, state: 'graze', rx, rz, ax: st.x, az: st.z, tx: 0, tz: 0, t: 0 });
    return true;
  }
  // le cycliste s'écarte d'un animal encore sur sa trajectoire, sans quitter la chaussée (maxLat = demi-largeur utile)
  avoid(st, lane, maxLat) {
    const fx = Math.sin(st.head), fz = Math.cos(st.head), rx = -Math.cos(st.head), rz = Math.sin(st.head);
    let near = null;
    for (const h of this.herds) for (const a of h.animals) {
      const dx = a.x - st.x, dz = a.z - st.z, along = dx * fx + dz * fz;
      if (along < -1.5 || along > 24) continue;
      const lat = dx * rx + dz * rz, w = (h.kind === 'boar' ? (a.young ? 0.25 : 0.5) : SPECIES[h.kind].L * 0.45) + 0.9;
      if (Math.abs(lat - lane) > w + 0.3 || Math.abs(lat) > maxLat + w) continue;
      if (!near || along < near.along) near = { along, lat, w, sd: a.flee > 0 ? a.fleeSd : 0 };
    }
    if (!near) return null;
    const left = Math.max(-maxLat, near.lat - near.w), right = Math.min(maxLat, near.lat + near.w);
    const cand = [];
    if (near.lat - near.w >= -maxLat) cand.push(left);
    if (near.lat + near.w <= maxLat) cand.push(right);
    if (near.sd && cand.length === 2) return near.sd > 0 ? left : right;   // l'animal file d'un côté : on passe de l'autre
    if (!cand.length) return Math.abs(left - lane) < Math.abs(right - lane) ? left : right;   // pas la place : on serre au bord, l'animal se dégage
    return cand.reduce((b, c) => Math.abs(c - lane) < Math.abs(b - lane) ? c : b);
  }
  // rider = { x, z, head, v } : position du cycliste, pour que les animaux se dégagent
  update(dt, route, terrain, s, rider = null) {
    if (!this.enabled || !route) return;
    if (s > this.nextAt) this.nextAt = s + (this.spawn(route, terrain, s) ? 700 + this.r() * 1300 : 60);
    for (const h of this.herds) {
      h.t += dt;
      const ahead = h.at - s;
      const v = Math.max(3, rider?.v || 6), sp0 = h.kind === 'boar' ? 4.2 : SPECIES[h.kind].speed;
      // la traversée part assez tôt pour que l'animal ait franchi la route avant le passage du cycliste
      // (toute la file : le dernier part après les autres et les petits vont moins vite)
      const lag = (h.animals.length - 1) * (h.kind === 'boar' ? 0.35 : 0.8), young = h.animals.some(a => a.young) ? 0.85 : 1;
      const need = (2 * ROAD_HALF + 8) / (sp0 * young) + lag + 2, go = Math.max(30, Math.min(260, need * v * 1.4 + 20));
      if (h.state === 'graze' && h.cross && ahead < go) {
        // trop tard pour passer sans risque : la harde ne traverse pas, elle reste au bord de la route
        if (ahead < need * v * 1.1 + 15) { h.cross = false; }
        else {
        h.state = 'cross'; h.t = 0; this.onCross?.(h.kind);
        // cible : de l'autre côté de la route, un peu en avant
        const st = sampleAt(route, h.at);
        h.tx = st.x - h.rx * h.side * (ROAD_HALF + 14); h.tz = st.z - h.rz * h.side * (ROAD_HALF + 14);
        }
      }
      let arrived = h.state === 'cross';
      h.animals.forEach((a, k) => {
        let tx, tz, want;
        if (h.state === 'cross') {
          // file indienne : la mère d'abord, les petits suivent
          const delay = k * (h.kind === 'boar' ? 0.35 : 0.8);
          if (h.t < delay) { tx = a.x; tz = a.z; want = 0; }
          else { const sp = h.kind === 'boar' ? 4.2 : SPECIES[h.kind].speed, gap = h.kind === 'boar' ? 1.2 : SPECIES[h.kind].L * 0.8; tx = h.tx + (k % 3 - 1) * gap; tz = h.tz + (k % 2) * gap; want = a.young ? sp * 0.85 : sp; }
        } else {
          a.wander -= dt;
          if (a.wander < 0) {
            a.wander = 2 + Math.random() * 4;
            const gx = a.x + (Math.random() - 0.5) * 5, gz = a.z + (Math.random() - 0.5) * 5;
            a.goal = terrain.sample(gx, gz).d > ROAD_HALF + 2 ? [gx, gz] : [a.x, a.z];   // jamais vers la chaussée
          }
          [tx, tz] = a.goal || [a.x, a.z]; want = 0.6;
        }
        // cycliste tout près sur sa trajectoire : l'animal file sur le côté, en courant
        if (rider) {
          const fx = Math.sin(rider.head), fz = Math.cos(rider.head), rrx = -Math.cos(rider.head), rrz = Math.sin(rider.head);
          const ex = a.x - rider.x, ez = a.z - rider.z, along = ex * fx + ez * fz, lat = ex * rrx + ez * rrz;
          if (!(a.flee > 0) && along > -1 && along < 6 + rider.v * 1.5 && Math.abs(lat) < 2.2) {
            // le côté est choisi UNE fois : en traversée, l'animal continue vers l'autre bord ;
            // sinon il retourne vers son bord à lui. Il le garde jusqu'au bout (avant : il changeait
            // de côté à chaque image quand il était pile devant le vélo, d'où le tremblement)
            const latRoad = (a.x - h.ax) * h.rx + (a.z - h.az) * h.rz;
            a.fleeSd = h.state === 'cross' ? -h.side : (Math.abs(latRoad) > 0.5 ? Math.sign(latRoad) : (lat >= 0 ? 1 : -1));
            a.flee = 2.2;
          }
        }
        if (a.flee > 0) {
          a.flee -= dt;
          const fx = Math.sin(rider?.head || 0), fz = Math.cos(rider?.head || 0), sp = (h.kind === 'boar' ? 4.2 : SPECIES[h.kind].speed) * 1.8;
          tx = a.x + h.rx * a.fleeSd * 6 + fx * 2; tz = a.z + h.rz * a.fleeSd * 6 + fz * 2; want = Math.max(want || 0, sp);
        }
        const dx = tx - a.x, dz = tz - a.z, d = Math.hypot(dx, dz);
        if (h.state === 'cross' && (d > 1.5 || a.flee > 0 || h.t < 1)) arrived = false;
        const target = d < 0.3 ? 0 : want;
        a.speed += (target - a.speed) * Math.min(1, dt * 3);
        if (d > 0.05) {
          const ang = Math.atan2(dx, dz); let da = ang - a.dir; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
          a.dir += da * Math.min(1, dt * (h.state === 'cross' || a.flee > 0 ? 8 : 2));
          const step = Math.min(d, a.speed * dt); a.x += Math.sin(a.dir) * step; a.z += Math.cos(a.dir) * step;
        }
        // jamais l'un dans l'autre : si le cycliste arrive quand même sur l'animal, l'animal est poussé de côté
        if (rider) {
          const ex = a.x - rider.x, ez = a.z - rider.z, dd = Math.hypot(ex, ez), R = (h.kind === 'boar' ? 0.6 : SPECIES[h.kind].L * 0.5) + 0.45;
          if (dd < R) { const k2 = dd > 0.01 ? (R - dd) / dd : 1; const lx = dd > 0.01 ? ex : -Math.cos(rider.head), lz = dd > 0.01 ? ez : Math.sin(rider.head); a.x += lx * k2; a.z += lz * k2; }
        }
        const ground = terrain.sample(a.x, a.z);
        // sur la chaussée : posés sur l'asphalte
        a.obj.position.set(a.x, ground.d < ROAD_HALF + 1 ? ground.h + 0.48 : ground.h - 0.03, a.z);
        a.obj.rotation.y = a.dir;
        a.obj.userData.animate(dt, a.speed, h.state === 'graze' && a.speed < 0.3);
      });
      if (arrived) { h.state = 'graze'; h.cross = false; h.side = -h.side; for (const a of h.animals) { a.goal = null; a.wander = 1 + Math.random() * 3; } }
    }
    // on retire les hardes dépassées
    this.herds = this.herds.filter(h => {
      if (h.at - s > -80) return true;
      for (const a of h.animals) { this.scene.remove(a.obj); a.obj.traverse(o => o.geometry?.dispose()); }
      return false;
    });
  }
}
