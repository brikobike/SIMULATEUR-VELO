// Rendu « Cinéma » : image calculée en haute précision, anticrénelage 4×, halo lumineux (soleil, reflets de la mer),
// puis étalonnage façon photo (contraste doux, couleurs un peu plus riches, léger vignettage).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

const OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).has('oldbloom');   // essais : halo d'avant la 12.23
const SAIN = 'float sain(float x) { return x >= 0.0 ? min(x, 1000.0) : 0.0; }\n';   // une comparaison avec NaN est toujours fausse

const Grade = {
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.32 }, uSat: { value: 1.12 }, uCon: { value: 1.06 }, uWarm: { value: 0.015 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse; uniform float uVig, uSat, uCon, uWarm; varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, uSat);                         // saturation
      c = (c - 0.5) * uCon + 0.5;                        // contraste doux
      c += vec3(uWarm, uWarm * 0.4, -uWarm);             // lumière un peu plus chaude
      vec2 d = vUv - 0.5; c *= 1.0 - uVig * dot(d, d) * 1.6; // vignettage
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }`,
};

export class Post {
  constructor(renderer, scene, camera) {
    this.renderer = renderer;
    const rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.composer.addPass(new RenderPass(scene, camera));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.22, 0.55, 3.2);
    // un seul point d'image invalide (NaN ou infini, selon la carte graphique) était étalé par le halo en un grand
    // rectangle noir qui se promenait à l'écran (vu chez un utilisateur, corrigé en 12.23) : écarté avant le halo
    const hp = this.bloom.materialHighPassFilter;
    if (!OLD) hp.fragmentShader = hp.fragmentShader.replace('float v = luminance', 'texel = vec4(sain(texel.r), sain(texel.g), sain(texel.b), 1.0);\n\t\t\tfloat v = luminance').replace('void main()', SAIN + 'void main()');
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(Grade);
    this.composer.addPass(this.grade);
    this.enabled = false;
  }
  setSize(w, h) { this.composer.setPixelRatio(this.renderer.getPixelRatio()); this.composer.setSize(w, h); }
  render(dt) { this.composer.render(dt); }
}
