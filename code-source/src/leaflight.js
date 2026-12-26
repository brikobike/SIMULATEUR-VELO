// 12.36 (Patrick, « image détériorée ») : feuillage face au soleil. Un arbre est fait de plans croisés : soleil bas de face,
// ceux que l'on voit par la tranche viraient au beige (reflet du soleil, sans la couleur des feuilles) et les autres au noir.
// À contre-jour : 1) les feuilles ne renvoient plus de reflet blanc ; 2) tous les plans d'un arbre reçoivent la même lumière,
// un peu adoucie, comme un feuillage traversé par le soleil. Soleil dans le dos : image inchangée.
const OLD = new URLSearchParams(location.search).has('oldleaf');   // essais : rendu d'avant la 12.36
export function leafLight(mat) {
  if (OLD) return mat;
  const prev = mat.onBeforeCompile, pk = mat.customProgramCacheKey.bind(mat);
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
    float leafBack = 0.0, leafGloss = 1.0;
    #if NUM_DIR_LIGHTS > 0
      float leafSun = -dot(normalize(vViewPosition), directionalLights[0].direction);   // 1 = on regarde droit vers le soleil
      leafBack = smoothstep(0.15, 0.75, leafSun); leafGloss = 1.0 - smoothstep(-0.3, 0.3, leafSun);
      normal = normalize(mix(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), 0.9 * leafBack));
    #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
    material.specularColor *= leafGloss; material.specularF90 *= leafGloss;`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
    reflectedLight.directDiffuse *= 1.0 - 0.35 * leafBack;`);
  };
  mat.customProgramCacheKey = () => pk() + 'leaf';
  return mat;
}
