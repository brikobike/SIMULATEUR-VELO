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
  snow:     { cover: 0.03, sun: 0.2, sky: 1.1, fog: 900, rain: 0, snow: 1, wet: 0.5, grey: 0.6 },
  fog:      { cover: 0.1, sun: 0.3, sky: 1.0, fog: 320, rain: 0, wet: 0.5, grey: 0.5 },
};

// Météo à l'altitude du cycliste : au-dessus de la limite de la neige (ligne, en m), la pluie tombe en flocons ;
// « neige » ne donne que des nuages plus bas (choix de Patrick : la neige reste sur les hauteurs). Passage progressif sur 150 m.
const MONTAGNE = 150;
export function meteoA(key, alt, ligne) {
  const W = WEATHER[key] || WEATHER.sun;
  if (!W.rain && !W.snow) return W;
  let k = Math.max(0, Math.min(1, (alt - ligne) / MONTAGNE)); k = k * k * (3 - 2 * k);
  const bas = W.snow ? WEATHER.overcast : W, haut = W.snow ? W : { ...WEATHER.snow, snow: Math.min(1.6, W.rain) };
  if (k === 0) return bas;
  const o = {}; for (const c of ['cover', 'sun', 'sky', 'fog', 'rain', 'snow', 'wet', 'grey']) o[c] = (bas[c] || 0) * (1 - k) + (haut[c] || 0) * k;
  o.thunder = k < 0.5 && !!bas.thunder;
  return o;
}

// Flocons : un seul dessin, entièrement animé par la carte graphique (rien à recalculer flocon par flocon sur le processeur).
const FB = [30, 18, 30];   // boîte de flocons autour de la caméra (m)
export class Snow {
  constructor(scene, n = 6000) {
    this.n = n; this.t = 0; this.off = [0, 0, 0];
    const s = new Float32Array(n * 3), r = new Float32Array(n);
    for (let i = 0; i < n; i++) { s[i * 3] = Math.random(); s[i * 3 + 1] = Math.random(); s[i * 3 + 2] = Math.random(); r[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(s, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    this.u = { uOff: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uT: { value: 0 }, uH: { value: 800 }, uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute float aR; uniform vec3 uOff, uCam; uniform float uT, uH; varying float vA;
      void main() {
        const vec3 B = vec3(${FB.map(v => v.toFixed(1)).join(', ')});
        vec3 q = position * B + uOff;
        q.y -= uT * 0.5 * aR;                                        // les plus gros tombent plus vite
        q.x += sin(uT * (0.7 + aR) + aR * 40.0) * 0.35; q.z += cos(uT * (0.6 + 0.8 * aR) + aR * 70.0) * 0.35;
        q = mod(q, B) - B * 0.5;
        vec4 mv = viewMatrix * vec4(uCam + q, 1.0); gl_Position = projectionMatrix * mv;
        float d = max(0.05, -mv.z), px = (0.035 + 0.04 * aR) * uH * projectionMatrix[1][1] * 0.5 / d;
        vec3 e = abs(q) / (B * 0.5); float bord = max(e.x, max(e.y, e.z));
        vA = smoothstep(0.7, 1.8, d) * (1.0 - smoothstep(0.75, 1.0, bord)) * min(1.0, px / 1.6);
        gl_PointSize = clamp(px, 1.6, uH * 0.03);
      }`,
      fragmentShader: `uniform vec3 uCol; uniform float uA; varying float vA;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0, a = (1.0 - smoothstep(0.35, 1.0, r)) * vA * uA;
        if (a < 0.01) discard;
        gl_FragColor = vec4(uCol, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.mesh = new THREE.Points(g, this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; scene.add(this.mesh);
  }
  // amount 0..1,6 ; h = hauteur de l'image en pixels ; ciel = couleur de l'horizon ; vx, vz = vent (m/s)
  update(dt, cam, amount, h, ciel, night, vx = 0, vz = 0) {
    this.mesh.visible = amount > 0.02; if (!this.mesh.visible) return;
    this.t += dt;
    const c = cam.position, v = [vx, -1.1, vz], p = [c.x, c.y, c.z];
    // les flocons sont fixes dans le monde (ils ne suivent pas la caméra) ; décalage ramené dans la boîte pour rester précis
    for (let i = 0; i < 3; i++) { const B = FB[i]; this.off[i] = (((this.off[i] + v[i] * dt) % B) + B) % B; p[i] = (((this.off[i] - p[i]) % B) + B * 1.5) % B; }
    this.u.uOff.value.set(...p); this.u.uCam.value.copy(c); this.u.uT.value = this.t; this.u.uH.value = h;
    this.u.uCol.value.copy(ciel).multiplyScalar(1.6).addScalar(0.55 + 0.35 * (1 - night)); this.u.uA.value = 0.95 - 0.25 * night;
    this.mesh.geometry.setDrawRange(0, Math.floor(this.n * Math.min(1, amount / 1.3)));
  }
}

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
