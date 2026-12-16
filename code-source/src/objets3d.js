// Objets 3D perso (faits avec le logiciel BRIKO Photo 3D, ou tout fichier .glb) posés au bord du parcours.
// Les fichiers et leurs emplacements restent sur cet appareil (IndexedDB). Un emplacement = un parcours (routeKey),
// une distance depuis le départ, un côté, un écart au bord de la route, une orientation et une échelle.
// Les objets ne sont construits qu'autour du cycliste (−0,5 km / +3 km).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { sampleAt } from './route.js';
import { ROAD_HALF } from './road.js';

const DB = 'simvelo-objets3d';
const MAX_OCTETS = 40 * 1024 * 1024;
const AVANT = 3000, ARRIERE = 500;

function ouvrirBase() {
  return new Promise((ok, ko) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      if (!d.objectStoreNames.contains('glb')) d.createObjectStore('glb', { keyPath: 'id' });
      if (!d.objectStoreNames.contains('poses')) d.createObjectStore('poses', { keyPath: 'id', autoIncrement: true }).createIndex('k', 'k');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
}
let base = null;
const db = () => (base ||= ouvrirBase());
async function req(store, mode, fn) {
  const d = await db();
  return new Promise((ok, ko) => {
    const tx = d.transaction(store, mode), r = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(r && 'result' in r ? r.result : undefined);
    tx.onerror = () => ko(tx.error);
  });
}

async function empreinte(buf) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf));
  return Array.from(h.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const parse = (buf) => new Promise((ok, ko) => loader.parse(buf.slice(0), '', ok, ko));

export class Objets3D {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group(); this.group.name = 'objets3d';
    scene.add(this.group);
    this.modeles = new Map();   // id -> Promise<{scene, taille}>
    this.poses = [];
    this.construits = new Map(); // id de pose -> Object3D
    this.route = null; this.terrain = null; this.k = '';
    this.ombres = true; this.s = 0; this.gen = 0;
  }

  // ---------- fichiers ----------
  async importer(fichier) {
    const buf = await fichier.arrayBuffer();
    if (buf.byteLength > MAX_OCTETS) throw new Error('fichier trop lourd (plus de 40 Mo) : compressez-le avec BRIKO Photo 3D');
    if (new DataView(buf).getUint32(0, true) !== 0x46546c67) throw new Error('ce n\'est pas un objet 3D .glb');
    const g = await parse(buf);                       // vérifie qu'il se lit
    const ex = (g.scene.userData && g.scene.userData.briko) || {};
    const b = new THREE.Box3().setFromObject(g.scene), t = b.getSize(new THREE.Vector3());
    const id = await empreinte(buf);
    const o = {
      id, octets: buf, ajout: Date.now(),
      nom: ex.nom || fichier.name.replace(/\.glb$/i, ''),
      categorie: ex.categorie || 'decor',
      hauteur: +(ex.hauteur || t.y).toFixed(2), largeur: +(ex.largeur || t.x).toFixed(2),
      faces: ex.faces || 0, briko: !!ex.v,
    };
    await req('glb', 'readwrite', (s) => s.put(o));
    return o;
  }
  async liste() {
    const l = await req('glb', 'readonly', (s) => s.getAll());
    return (l || []).map(({ octets, ...o }) => ({ ...o, poids: octets.byteLength })).sort((a, b) => b.ajout - a.ajout);
  }
  async supprimer(id) {
    const poses = await req('poses', 'readonly', (s) => s.getAll());
    await req('poses', 'readwrite', (s) => { for (const p of poses || []) if (p.obj === id) s.delete(p.id); });
    await req('glb', 'readwrite', (s) => s.delete(id));
    this.modeles.delete(id);
    await this.recharger();
  }
  modele(id) {
    if (!this.modeles.has(id)) {
      this.modeles.set(id, req('glb', 'readonly', (s) => s.get(id)).then(async (o) => {
        if (!o) return null;
        const g = await parse(o.octets);
        g.scene.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
        const b = new THREE.Box3().setFromObject(g.scene);
        return { scene: g.scene, taille: b.getSize(new THREE.Vector3()), min: b.min.clone(), max: b.max.clone() };
      }).catch(() => null));
    }
    return this.modeles.get(id);
  }

  // ---------- emplacements ----------
  async poser(p) {
    const pose = { k: this.k, obj: p.obj, s: Math.max(0, +p.s || 0), cote: p.cote === -1 ? -1 : 1, ecart: Math.max(0, +p.ecart || 0), rot: +p.rot || 0, ech: Math.max(0.05, +p.ech || 1) };
    pose.id = await req('poses', 'readwrite', (s) => s.add(pose));
    await this.recharger();
    return pose;
  }
  async retirer(idPose) { await req('poses', 'readwrite', (s) => s.delete(idPose)); await this.recharger(); }
  posesIci() { return this.poses.slice().sort((a, b) => a.s - b.s); }

  async setRoute(route, terrain, k) {
    this.route = route; this.terrain = terrain; this.k = k;
    await this.recharger();
  }
  async recharger() {
    const gen = ++this.gen;
    let l = [];
    try { l = this.k ? await req('poses', 'readonly', (s) => s.index('k').getAll(this.k)) : []; } catch (e) { l = []; }
    if (gen !== this.gen) return;
    this.poses = l || [];
    for (const o of this.construits.values()) if (o) this.group.remove(o);
    this.construits.clear();
    this.update(this.s, true);
  }

  setOmbres(v) { this.ombres = v; this.group.traverse((m) => { if (m.isMesh) m.castShadow = v; }); }

  update(s, force = false) {
    this.s = s;
    if (!this.route || !this.terrain) return;
    if (!force && this.dernier != null && Math.abs(s - this.dernier) < 100) return;
    this.dernier = s;
    const garder = new Set();
    for (const p of this.poses) {
      if (p.s < s - ARRIERE || p.s > s + AVANT) continue;
      garder.add(p.id);
      if (this.construits.has(p.id)) continue;
      this.construits.set(p.id, null);
      this.construire(p);
    }
    for (const [id, o] of this.construits) if (!garder.has(id)) { if (o) this.group.remove(o); this.construits.delete(id); }
  }

  async construire(p) {
    const m = await this.modele(p.obj);
    if (!m || !this.construits.has(p.id) || this.construits.get(p.id)) return;
    const R = this.route, st = sampleAt(R, Math.min(p.s, R.length - 1));
    const rx = -Math.cos(st.head), rz = Math.sin(st.head);
    const demi = Math.max(m.max.x - m.min.x, m.max.z - m.min.z) * p.ech / 2;
    const off = ROAD_HALF + 0.6 + p.ecart + demi;
    const x = st.x + rx * p.cote * off, z = st.z + rz * p.cote * off;
    // posé sur le sol : point le plus bas sous l'emprise (pas d'objet qui flotte dans une pente)
    let h = this.terrain.sample(x, z).h;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; h = Math.min(h, this.terrain.sample(x + Math.cos(a) * demi * 0.7, z + Math.sin(a) * demi * 0.7).h); }
    const g = new THREE.Group();
    const o = m.scene.clone(true);
    o.scale.setScalar(p.ech);
    g.add(o);
    g.position.set(x, h - 0.05, z);
    // face avant de l'objet (+Z du fichier) tournée vers la route, puis rotation choisie
    g.rotation.y = Math.atan2(-rx * p.cote, -rz * p.cote) + (p.rot || 0) * Math.PI / 180;
    g.userData.pose = p.id;
    g.traverse((c) => { if (c.isMesh) c.castShadow = this.ombres; });
    this.group.add(g);
    this.construits.set(p.id, g);
  }
}
