// Jour et nuit : position réelle du soleil selon la date, l'heure et le lieu du parcours,
// couleurs du ciel / de la lumière / du brouillard, étoiles et clair de lune la nuit.
import * as THREE from 'three';
import { LOOK_ON } from './look.js';

const RAD = Math.PI / 180;
// facteur de nuit partagé (0 jour → 1 nuit noire) : fenêtres allumées, lampadaires, feux du vélo
export const NIGHT = { value: 0 };

// position du soleil (algorithme NOAA simplifié, précision ~0,5°) → { alt, az } en degrés, az depuis le nord vers l'est
export function sunPos(date, lat, lon) {
  const jd = date.getTime() / 86400000 + 2440587.5, n = jd - 2451545.0;
  const L = (280.46 + 0.9856474 * n) % 360, g = ((357.528 + 0.9856003 * n) % 360) * RAD;
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD, eps = (23.439 - 4e-7 * n) * RAD;
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda)), dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = (280.46061837 + 360.98564736629 * n) % 360;
  const ha = ((gmst + lon) * RAD - ra);
  const la = lat * RAD;
  const alt = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(ha));
  const az = Math.atan2(-Math.sin(ha), Math.tan(dec) * Math.cos(la) - Math.sin(la) * Math.cos(ha));
  return { alt: alt / RAD, az: ((az / RAD) + 360) % 360 };
}
// heure (Date) du lever ou du coucher du jour donné, au lieu donné (recherche minute par minute)
export function sunEvent(day, lat, lon, kind) {
  const d0 = new Date(day); d0.setHours(0, 0, 0, 0);
  let prev = sunPos(d0, lat, lon).alt;
  for (let m = 5; m <= 1440; m += 5) {
    const d = new Date(d0.getTime() + m * 60000), a = sunPos(d, lat, lon).alt;
    if (kind === 'rise' && prev < -0.83 && a >= -0.83) return d;
    if (kind === 'set' && prev > -0.83 && a <= -0.83) return d;
    prev = a;
  }
  return null;
}
// direction dans la scène : x = est, y = haut, z = sud (le nord est vers -z)
export function dirFrom(alt, az, out = new THREE.Vector3()) {
  const a = alt * RAD, z = az * RAD;
  return out.set(Math.cos(a) * Math.sin(z), Math.sin(a), -Math.cos(a) * Math.cos(z));
}

// réglages selon la hauteur du soleil (degrés) : interpolés entre ces étapes
const KEYS = [
  // alt, horizon,  lumière soleil, intensité, ciel hémi, sol hémi, hémi, environnement, nuages éclairés, ombre nuages, nuit
  [-14, 0x101a2e, 0xa8b8ea, 0.7, 0x3a4c7a, 0x14141a, 0.32, 0.05, 0x1a2234, 0x0e1420, 1.0],
  [-6, 0x2e3858, 0xa8b8ea, 0.45, 0x5d6d98, 0x201e18, 0.42, 0.09, 0x8a6a78, 0x3a4258, 0.75],
  [-1, 0xa08e96, 0xff8a4c, 0.15, 0x9fb0d0, 0x4a3a28, 0.7, 0.18, 0xffb08a, 0x6a6c80, 0.25],
  [4, 0xdcb48c, 0xffb46e, 3.4, 0xd0d8e6, 0x5a4a34, 0.85, 0.26, 0xffd6b0, 0x8e95a6, 0.0],
  [14, 0xa9c0d6, 0xfff0d8, 4.8, 0xdfe9f5, 0x5a4a30, 0.9, 0.3, 0xfff8f0, 0x9aa6b6, 0.0],
];
const C1 = new THREE.Color(), C2 = new THREE.Color();
function lerpKey(alt) {
  let i = 0; while (i < KEYS.length - 2 && alt > KEYS[i + 1][0]) i++;
  const A = KEYS[i], B = KEYS[i + 1], f = Math.max(0, Math.min(1, (alt - A[0]) / (B[0] - A[0])));
  const col = (k) => C1.set(A[k]).lerp(C2.set(B[k]), f).clone(), num = (k) => A[k] + (B[k] - A[k]) * f;
  return { horizon: col(1), sunCol: col(2), sunI: num(3), hemiSky: col(4), hemiGround: col(5), hemiI: num(6), env: num(7), cLit: col(8), cShade: col(9), night: num(10) };
}

function makeStars() {
  const N = 2600, p = new Float32Array(N * 3), c = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const u = Math.random(), v = Math.random() * 0.95 + 0.05, th = u * Math.PI * 2, ph = Math.acos(1 - v);   // hémisphère haut
    const R = 12000; p[i * 3] = R * Math.sin(ph) * Math.cos(th); p[i * 3 + 1] = R * Math.cos(ph); p[i * 3 + 2] = R * Math.sin(ph) * Math.sin(th);
    const b = 0.4 + Math.pow(Math.random(), 3) * 1.6, w = Math.random();
    c[i * 3] = b * (w < 0.15 ? 1.0 : w < 0.3 ? 0.8 : 0.92); c[i * 3 + 1] = b * 0.92; c[i * 3 + 2] = b * (w < 0.15 ? 0.75 : 1.0);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const m = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, fog: false });
  const s = new THREE.Points(g, m); s.frustumCulled = false; s.renderOrder = -2;
  return s;
}
function makeMoon() {
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.34, 'rgba(240,240,230,1)'); gr.addColorStop(0.38, 'rgba(200,210,255,.35)'); gr.addColorStop(1, 'rgba(160,180,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(170,170,160,.35)'; for (const [x, y, r] of [[52, 54, 9], [74, 70, 7], [60, 78, 5], [76, 50, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, opacity: 0 }));
  s.scale.setScalar(900); s.renderOrder = -1; return s;
}

export class Daylight {
  // o : { scene, renderer, sky, envSky, pmrem, envScene, sun, hemi, clouds, sunDir, horizon }
  constructor(o) {
    Object.assign(this, o);
    this.stars = makeStars(); this.moon = makeMoon(); this.scene.add(this.stars, this.moon);
    this.lastEnv = null; this.envTex = null; this.state = null; this.lightDir = new THREE.Vector3();
  }
  update(date, lat, lon, cam) {
    const { alt, az } = sunPos(date, lat, lon), k = lerpKey(alt);
    this.alt = alt; this.az = az;
    const sd = dirFrom(alt, az);
    this.sunDir.copy(sd);
    this.sky.material.uniforms.sunPosition.value.copy(sd);
    // la nuit, la lumière vient de la lune (haute, à l'opposé du soleil)
    const moonDir = dirFrom(38, (az + 180) % 360);
    const dayF = Math.max(0, Math.min(1, (alt + 1) / 5));
    this.lightDir.copy(alt > -1 ? sd : moonDir);
    if (alt > -1 && alt < 3) this.lightDir.y = Math.max(this.lightDir.y, 0.05);
    this.sun.color.copy(k.sunCol);
    this.sun.intensity = k.sunI * (LOOK_ON ? 1.25 : 1);
    this.hemi.color.copy(k.hemiSky); this.hemi.groundColor.copy(k.hemiGround); this.hemi.intensity = k.hemiI * (LOOK_ON ? 0.8 : 1);
    this.horizon.copy(k.horizon);
    this.scene.fog.color.copy(k.horizon);
    this.scene.environmentIntensity = k.env;
    NIGHT.value = k.night;
    const cu = this.clouds.uniforms;
    cu.uSun.value.copy(alt > -1 ? sd : moonDir); cu.uLit.value.copy(k.cLit).multiplyScalar(2.6 * (0.25 + 0.75 * dayF) + (1 - dayF) * 0.1);
    cu.uShade.value.copy(k.cShade).multiplyScalar(1.15); cu.uHorizon.value.copy(k.horizon).multiplyScalar(1.6);
    // étoiles et lune
    this.stars.material.opacity = Math.max(0, Math.min(1, (-alt - 4) / 8));
    this.stars.position.copy(cam.position);
    this.moon.material.opacity = Math.max(0, Math.min(1, (-alt + 2) / 6));
    this.moon.position.copy(cam.position).addScaledVector(moonDir, 11000);
    // reflets (environnement) recalculés quand le soleil a bougé
    if (!this.lastEnv || Math.abs(this.lastEnv[0] - alt) > 1.2 || Math.abs(this.lastEnv[1] - az) > 4) {
      this.lastEnv = [alt, az];
      this.envSky.material.uniforms.sunPosition.value.copy(sd);
      const rt = this.pmrem.fromScene(this.envScene, 0, 0.1, 2000);
      this.scene.environment = rt.texture; this.envTex?.dispose(); this.envTex = rt;
    }
    return { alt, az, night: k.night };
  }
}
