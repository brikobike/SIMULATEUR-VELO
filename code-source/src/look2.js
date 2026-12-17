// « Lumière et atmosphère » (essai, pas publié) : même décor, même géométrie, mêmes 6 niveaux,
// mais une autre façon d'éclairer l'image, comme les simulateurs du marché :
//  - perspective aérienne : le lointain se fond dans un voile bleuté (profondeur)
//  - arbres éclairés en volume (houppier rond : côté soleil clair, côté ombre sombre, lumière à travers les feuilles)
//  - sol et mer plus vivants, ombres bleutées, soleil plus franc
// Tout se fait dans les shaders : aucun objet ni triangle en plus. ?lk=0 = rendu actuel.
import * as THREE from 'three';

export const LK = new URLSearchParams(location.search).get('lk') !== '0';

// --- 1. perspective aérienne : brouillard exponentiel (lin. gardé pour le brouillard météo épais) ---
export function installFog() {
  if (!LK) return;
  THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
  #else
    float fogFactor = fogNear < 100.0 ? smoothstep( fogNear, fogFar, vFogDepth )
      : 1.0 - exp( -3.4 * max( vFogDepth - fogNear * 0.4, 0.0 ) / max( fogFar - fogNear * 0.4, 1.0 ) );
  #endif
  // le voile désature et bleuit avant de recouvrir
  vec3 fogC = fogColor;
  float fl = dot( gl_FragColor.rgb, vec3( 0.3, 0.55, 0.15 ) );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, vec3( fl ) * vec3( 0.9, 0.97, 1.12 ), fogFactor * 0.45 );
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogC, fogFactor );
#endif`;
}

// --- 2. arbres en volume : normales de houppier sphérique + dégradé d'ombre interne + translucidité ---
// cy : hauteur du centre du houppier (m, repère de l'arbre), lo/hi : bas/haut du feuillage en v de texture
export function crownLight(mat, cy, lo, hi, key) {
  if (!LK) return mat;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>',
      `vec3 objectNormal = normalize( vec3( position.x, max( ( position.y - ${cy.toFixed(2)} ) * 0.8, -1.6 ) + 0.6, position.z ) );`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
      #ifdef USE_MAP
      { float hv = smoothstep( ${lo.toFixed(3)}, ${hi.toFixed(3)}, vMapUv.y );
        float leafy = clamp( ( diffuseColor.g - diffuseColor.r ) * 12.0 + 0.3, 0.0, 1.0 );
        diffuseColor.rgb *= mix( 1.0, mix( 0.62, 1.12, hv ), leafy );
        diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 1.08, 1.12, 0.82 ), leafy * hv ); }
      #endif`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
      { vec3 L = directionalLights[ 0 ].direction; float tr = pow( max( dot( -normalize( vViewPosition ), L ), 0.0 ), 4.0 );
        reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3( 1.0, 1.05, 0.55 ) * directionalLights[ 0 ].color * tr * 0.22; }
      #endif`);
  };
  const pk = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'crown' + key;
  return mat;
}

// --- 3. sol : photo aérienne « développée » (vert-or plus riche, moins laiteux) ---
export const GROUND_GLSL = `
  { vec3 c = diffuseColor.rgb; float l = dot( c, vec3( 0.3, 0.55, 0.15 ) );
    float veg = clamp( ( c.g - max( c.r, c.b ) ) * 25.0 + 0.5, 0.0, 1.0 );
    c = max( vec3( 0.0 ), mix( vec3( l ), c, 1.35 ) );                       // plus de couleur
    c = mix( c, c * vec3( 1.02, 1.04, 0.72 ), veg );                         // herbe : moins de bleu laiteux, plus chaude
    c *= mix( 0.9, 1.0, smoothstep( 0.05, 0.25, l ) );                       // creux plus profonds
    diffuseColor.rgb = c; }`;

// --- 4. lumière : soleil plus franc, ciel qui débouche les ombres en bleu ---
export function afterDaylight(sun, hemi, scene, renderer, night) {
  if (!LK) return;
  const day = 1 - night;
  sun.intensity *= 1 + 0.18 * day;
  hemi.color.lerp(new THREE.Color(0xa8c4ee), 0.45 * day);
  hemi.groundColor.lerp(new THREE.Color(0x6a5a3a), 0.4 * day);
  hemi.intensity *= 1 - 0.12 * day;
  scene.environmentIntensity *= 1 + 0.6 * day;
  renderer.toneMappingExposure *= 1 + 0.1 * day;
}

// --- 5. mer : bleu méditerranéen, reflets du ciel selon l'angle, scintillement du soleil ---
export function seaLook(mat) {
  if (!LK) return mat;
  mat.color.set(0x14567a); mat.envMapIntensity = 1.6; mat.normalScale.set(0.28, 0.28);
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec3 V = normalize( vViewPosition ); float fr = pow( 1.0 - max( dot( normal, V ), 0.0 ), 4.0 );
        reflectedLight.indirectSpecular *= 0.55 + 0.9 * fr;
        reflectedLight.indirectDiffuse += vec3( 0.0, 0.05, 0.06 ) * ( 1.0 - fr );
      #if NUM_DIR_LIGHTS > 0
        vec3 H = normalize( directionalLights[ 0 ].direction + V );
        reflectedLight.directSpecular += directionalLights[ 0 ].color * pow( max( dot( normal, H ), 0.0 ), 900.0 ) * 6.0;
      #endif
      }`);
  };
  mat.customProgramCacheKey = () => 'seaLk';
  return mat;
}
