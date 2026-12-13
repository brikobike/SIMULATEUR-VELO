// Nuages : une couche de cumulus procéduraux (bruit fractal) qui suit la caméra et dérive avec le vent.
import * as THREE from 'three';

const VERT = /* glsl */`
varying vec3 vW;
void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`;

const FRAG = /* glsl */`
uniform float uTime, uCover, uFar, uOpacity;
uniform vec3 uSun, uLit, uShade, uHorizon, uCam;
varying vec3 vW;
// hachage sans sin() : stable même sur les GPU de téléphone (le sin(x)·43758 y donnait un ciel en facettes)
float h(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; mat2 r = mat2(1.6, 1.2, -1.2, 1.6);
  for (int k = 0; k < 6; k++) { s += a * n(p); p = r * p; a *= 0.5; } return s; }
void main() {
  vec2 p = vW.xz * 0.00042 + vec2(uTime * 0.0035, uTime * 0.0012);
  // grandes masses + détail des bords
  float base = fbm(p) ;
  float d = base + 0.35 * (fbm(p * 3.1 + 7.3) - 0.5);
  float c = smoothstep(uCover, uCover + 0.22, d);
  if (c < 0.01) discard;
  // éclairage : bord tourné vers le soleil plus clair (décalage de l'échantillon vers le soleil)
  float toward = fbm(p + uSun.xz * 0.05);
  float lit = clamp(0.55 + (d - toward) * 3.0, 0.0, 1.0);
  vec3 col = mix(uShade, uLit, lit * 0.8 + 0.2 * (1.0 - c));
  // perspective aérienne : les nuages lointains se fondent dans l'horizon
  float dist = length(vW.xz - uCam.xz);
  float fade = 1.0 - smoothstep(uFar * 0.35, uFar, dist);
  col = mix(uHorizon, col, 0.35 + 0.65 * (1.0 - smoothstep(uFar * 0.15, uFar * 0.9, dist)));
  gl_FragColor = vec4(col, c * fade * uOpacity);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Clouds {
  constructor(sunDir, horizon) {
    this.uniforms = {
      uTime: { value: 0 }, uCover: { value: 0.5 }, uFar: { value: 16000 }, uOpacity: { value: 0.92 },
      uSun: { value: sunDir.clone() }, uCam: { value: new THREE.Vector3() },
      uLit: { value: new THREE.Color(0xfff8f0).multiplyScalar(2.6) }, uShade: { value: new THREE.Color(0x9aa6b6).multiplyScalar(1.15) },
      uHorizon: { value: horizon.clone().multiplyScalar(1.6) },
    };
    const mat = new THREE.ShaderMaterial({ precision: 'highp', vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, transparent: true, depthWrite: false, fog: false });
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(36000, 36000, 48, 48).rotateX(Math.PI / 2), mat);
    this.mesh.renderOrder = -1; this.mesh.frustumCulled = false;
    this.height = 1900;
  }
  update(dt, cam) {
    this.uniforms.uTime.value += dt;
    this.mesh.position.set(cam.position.x, cam.position.y + this.height, cam.position.z);
    this.uniforms.uCam.value.copy(cam.position);
  }
  set visible(v) { this.mesh.visible = v; }
}
