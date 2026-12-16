// Aperçu 3D : « Avant » à gauche, « Après » à droite, même caméra (on tourne les deux en même temps).
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

function chargerGlb(octets) {
  return new Promise((ok, ko) => {
    const buf = octets.buffer.slice(octets.byteOffset, octets.byteOffset + octets.byteLength);
    loader.parse(buf, '', (g) => ok(g.scene), ko);
  });
}

function vider(obj) {
  obj.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
    for (const m of ms) {
      for (const k in m) { const v = m[k]; if (v && v.isTexture) v.dispose(); }
      m.dispose();
    }
  });
}

function creerScene(env) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x2a2f37);
  s.environment = env;
  s.add(new THREE.HemisphereLight(0xdde8ff, 0x3a3328, 0.6));
  const soleil = new THREE.DirectionalLight(0xfff2dd, 1.6);
  soleil.position.set(4, 8, 5);
  s.add(soleil);
  const sol = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshStandardMaterial({ color: 0x3b4048, roughness: 1 }));
  sol.rotation.x = -Math.PI / 2;
  sol.name = 'sol';
  s.add(sol);
  return s;
}

// Petit bonhomme de 1,80 m pour juger de la taille réelle.
function creerRepere() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf2a33a, roughness: 0.6, transparent: true, opacity: 0.85 });
  const corps = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 1.05, 6, 16), mat);
  corps.position.y = 0.18 + 1.05 / 2;
  const tete = new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), mat);
  tete.position.y = 1.62;
  g.add(corps, tete);
  g.name = 'repere';
  return g;
}

export class Apercu {
  constructor(conteneur) {
    this.el = conteneur;
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    conteneur.appendChild(this.renderer.domElement);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scenes = [creerScene(env), creerScene(env)];
    this.modeles = [null, null];
    this.repere = [creerRepere(), creerRepere()];
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.01, 2000);
    this.camera.position.set(3, 2, 4);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.coteACote = true;
    this.avecRepere = false;
    this.hauteurAffichee = 1;
    new ResizeObserver(() => this.redimensionner()).observe(conteneur);
    this.redimensionner();
    const boucle = () => { this.controls.update(); this.rendre(); requestAnimationFrame(boucle); };
    boucle();
  }

  redimensionner() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    this.renderer.setSize(w, h);
  }

  // i = 0 (avant) ou 1 (après). L'« avant » est ramené à la taille de l'« après » pour comparer.
  async afficher(i, octets) {
    const modele = await chargerGlb(octets);
    const s = this.scenes[i];
    if (this.modeles[i]) { s.remove(this.modeles[i]); vider(this.modeles[i]); }
    this.modeles[i] = modele;
    s.add(modele);
    this.recaler();
    return modele;
  }

  vider(i) {
    if (this.modeles[i]) { this.scenes[i].remove(this.modeles[i]); vider(this.modeles[i]); this.modeles[i] = null; }
  }

  recaler(recadrer = false) {
    const ref = this.modeles[1] || this.modeles[0];
    if (!ref) return;
    // Après : déjà posé au sol à l'échelle réelle. Avant : on le pose et on l'ajuste à la même hauteur.
    ref.updateMatrixWorld(true);
    const bRef = new THREE.Box3().setFromObject(ref);
    const hRef = Math.max(1e-3, bRef.max.y - bRef.min.y);
    for (let i = 0; i < 2; i++) {
      const m = this.modeles[i];
      if (!m) continue;
      if (m !== ref) {
        m.position.set(0, 0, 0); m.scale.setScalar(1); m.updateMatrixWorld(true);
        const b = new THREE.Box3().setFromObject(m);
        const k = hRef / Math.max(1e-6, b.max.y - b.min.y);
        m.scale.setScalar(k);
        const c = b.getCenter(new THREE.Vector3());
        m.position.set(-c.x * k, -b.min.y * k, -c.z * k);
      }
      const sol = this.scenes[i].getObjectByName('sol');
      const r = Math.max(bRef.max.x - bRef.min.x, bRef.max.z - bRef.min.z, hRef) * 1.2;
      sol.scale.setScalar(r);
      const rep = this.repere[i];
      rep.position.set(-(bRef.max.x - bRef.min.x) / 2 - 0.5, 0, 0);
      if (this.avecRepere && !rep.parent) this.scenes[i].add(rep);
      if (!this.avecRepere && rep.parent) this.scenes[i].remove(rep);
    }
    if (recadrer || Math.abs(hRef - this.hauteurAffichee) / this.hauteurAffichee > 0.05) {
      this.hauteurAffichee = hRef;
      const taille = bRef.getSize(new THREE.Vector3());
      const rayon = Math.max(taille.x, taille.y, taille.z, this.avecRepere ? 1.8 : 0) * 0.75;
      const d = rayon / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 1.1;
      this.controls.target.set(0, taille.y / 2, 0);
      this.camera.position.set(d * 0.55, taille.y / 2 + d * 0.3, d * 0.8);
      this.camera.near = d / 200; this.camera.far = d * 50;
      this.camera.updateProjectionMatrix();
    }
  }

  setCoteACote(v) { this.coteACote = v; }
  setRepere(v) { this.avecRepere = v; this.recaler(true); }

  rendre() {
    const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1;
    const r = this.renderer;
    r.setScissorTest(true);
    if (this.coteACote) {
      const demi = Math.floor(w / 2);
      this.camera.aspect = demi / h; this.camera.updateProjectionMatrix();
      r.setViewport(0, 0, demi, h); r.setScissor(0, 0, demi, h); r.render(this.scenes[0], this.camera);
      r.setViewport(demi + 2, 0, w - demi - 2, h); r.setScissor(demi + 2, 0, w - demi - 2, h); r.render(this.scenes[1], this.camera);
      r.setScissor(demi, 0, 2, h); r.setClearColor(0x15181d); r.clear();
    } else {
      this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
      r.setViewport(0, 0, w, h); r.setScissor(0, 0, w, h);
      r.render(this.scenes[this.modeles[1] ? 1 : 0], this.camera);
    }
  }

  capture() { this.rendre(); return this.renderer.domElement.toDataURL('image/png'); }
}
