// Silhouette du fantôme : le cycliste habituel, d'une seule matière transparente et lumineuse, sans textures ni ombre
// (aucune image de plus envoyée à la carte graphique : la mémoire des iPad est déjà juste).
import * as THREE from 'three';
export const matiere = () => {
  const u = { value: 1 }, m = new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uOp = u;
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uOp;')
      .replace('#include <opaque_fragment>', `float bord = pow(1.0 - abs(dot(normalize(vViewPosition), normalize(normal))), 1.6);
gl_FragColor = vec4(mix(vec3(0.16, 0.55, 0.95), vec3(0.75, 0.97, 1.0), bord), uOp * (0.34 + 0.58 * bord));`);
  };
  m.customProgramCacheKey = () => 'fantome'; m.userData.op = u; return m;
};
export function enFantome(obj, m) {
  obj.traverse(o => { if (!o.isMesh) return; o.castShadow = o.receiveShadow = false; if (/^(contactRoues|ombre)/.test(o.name)) o.visible = false; else o.material = m; });
  return obj;
}
