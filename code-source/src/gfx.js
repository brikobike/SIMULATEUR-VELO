// Rendu amélioré EXPÉRIMENTAL (?gfx=1) : aucun objet, aucune passe de rendu en plus, seulement des calculs dans les shaders
// existants (coût : quelques opérations par pixel, compatible téléphone).
// 1) perspective atmosphérique : brume exponentielle qui dépend de l'altitude (plus épaisse dans les vallées et sur la mer,
//    plus fine en montagne), bleutée au loin, dorée du côté du soleil (au lieu d'un brouillard gris linéaire) ;
// 2) relief fin du sol : la texture de détail sert aussi de carte de relief (ombres des mottes, cailloux, rochers) près du cycliste ;
// 3) étalonnage : léger contraste en S, ombres un peu froides et hautes lumières un peu chaudes (dans le tone mapping, pas de passe).
import * as THREE from 'three';

export const GFX = new URLSearchParams(location.search).get('gfx') === '1';

// partagés par référence (un Float32Array n'est pas recopié par UniformsUtils.clone) : mis à jour à chaque image
const SUN = new Float32Array([0, 1, 0]), SUNCOL = new Float32Array([1, 0.9, 0.75]);

export function gfxInit() {
  if (!GFX) return;
  for (const k of ['standard', 'physical', 'lambert', 'phong', 'basic', 'toon', 'matcap']) {
    const u = THREE.ShaderLib[k]?.uniforms; if (!u) continue;
    u.aeroSun = { value: SUN }; u.aeroSunCol = { value: SUNCOL };
  }
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogView;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vFogDepth = - mvPosition.z; vFogView = mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
 uniform vec3 fogColor; varying float vFogDepth; varying vec3 vFogView; uniform vec3 aeroSun; uniform vec3 aeroSunCol;
 #ifdef FOG_EXP2
  uniform float fogDensity;
 #else
  uniform float fogNear; uniform float fogFar;
 #endif
#endif`;
  // fogNear / fogFar gardent leur sens (météo, qualité, brouillard épais) : à fogFar, la brume est quasi totale
  C.fog_fragment = `#ifdef USE_FOG
 {
  vec3 vd = transpose(mat3(viewMatrix)) * vFogView; float dist = length(vd); vd /= max(dist, 1e-4);
  #ifdef FOG_EXP2
   float tau = fogDensity * fogDensity * dist * dist;
  #else
   float tau = 4.2 * pow(max(dist - fogNear * 0.3, 0.0) / max(fogFar - fogNear * 0.3, 1.0), 1.25);
  #endif
  // densité qui décroît avec l'altitude (échelle 1,2 km) : intégrale le long du rayon caméra → point
  float y0 = cameraPosition.y, dy = vd.y * dist, hs = 1.0 / 1200.0;
  float hf = abs(dy) > 1.0 ? (exp(-max(y0, 0.0) * hs) - exp(-max(y0 + dy, 0.0) * hs)) / (dy * hs) : exp(-max(y0, 0.0) * hs);
  tau *= clamp(hf, 0.25, 1.6);
  float fogFactor = 1.0 - exp(-tau);
  #ifndef FOG_EXP2
   fogFactor = max(fogFactor, smoothstep(fogFar * 0.98, fogFar * 1.12, dist));   // rien ne « pique » au-delà de la distance d'affichage
  #endif
  // couleur : horizon (déjà réglé par l'heure et la météo), plus bleu dans la brume légère, doré vers le soleil
  float sd = max(dot(vd, aeroSun), 0.0);
  vec3 haze = mix(fogColor * vec3(0.84, 0.95, 1.12), fogColor, fogFactor * fogFactor);
  haze += aeroSunCol * (0.45 * pow(sd, 8.0) + 0.12 * pow(sd, 2.0)) * (0.35 + 0.65 * fogFactor);
  // extinction un peu plus forte dans le rouge que dans le bleu (relief lointain bleuté, pas grisé)
  vec3 ext = exp(-tau * vec3(1.12, 1.0, 0.86));
  gl_FragColor.rgb = gl_FragColor.rgb * ext + haze * (1.0 - ext);
 }
#endif`;
  // étalonnage dans la fonction ACES existante (après la saturation de 11.33) : courbe en S douce + ombres froides / lumières chaudes
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
    /(vec3 ACESFilmicToneMapping\( vec3 color \) \{[\s\S]*?)return (saturate\([\s\S]*?\));\n/,
    `$1vec3 cg = $2; float lg = dot(cg, vec3(0.2126, 0.7152, 0.0722));
      cg = mix(cg, cg * cg * (3.0 - 2.0 * cg), 0.22);
      cg *= mix(vec3(0.97, 0.995, 1.04), vec3(1.035, 1.0, 0.955), smoothstep(0.15, 0.75, lg));
      return saturate(cg);\n`);
}

// relief fin du sol (à insérer après <normal_fragment_maps> dans le shader du sol ; variables vWp, vWn, uG, uR, uS, uDetail du sol)
export const GROUND_BUMP = !GFX ? '' : `
 { float bd = distance(vWp, cameraPosition), bf = 1.0 - smoothstep(20.0, 120.0, bd);
   if (bf > 0.0) {
     // relief = grain de l'herbe/terre + bosses de 1–2 m ; gradient par différences finies en coordonnées monde (pas de dFdx : lisse)
     float sl = smoothstep(0.22, 0.5, 1.0 - vWn), e = 0.12;
     #define GH(p) (dot(texture2D(uG, (p) / 3.5, 1.0).rgb, vec3(0.33)) * (1.0 - sl) + 0.8 * texture2D(uDetail, (p) / 6.0, 1.0).r)
     vec2 P = vWp.xz; float h0 = GH(P), hx = GH(P + vec2(e, 0.0)), hz = GH(P + vec2(0.0, e));
     vec2 gr = vec2(hx - h0, hz - h0) / e * (0.06 + 0.1 * sl) * bf;
     vec3 tx = mat3(viewMatrix) * vec3(1.0, 0.0, 0.0), tz = mat3(viewMatrix) * vec3(0.0, 0.0, 1.0);
     normal = normalize(normal - gr.x * tx - gr.y * tz);
     diffuseColor.rgb *= mix(1.0, 0.8 + 0.35 * clamp(h0, 0.0, 1.0), bf * 0.5);   // creux plus sombres
   } }`;

export function gfxFrame(sun, scene) {
  if (!GFX) return;
  const d = sun.position.clone().sub(sun.target.position).normalize();
  SUN[0] = d.x; SUN[1] = d.y; SUN[2] = d.z;
  const day = THREE.MathUtils.smoothstep(d.y, -0.05, 0.12), warm = 1 - THREE.MathUtils.smoothstep(d.y, 0.05, 0.6);
  // soleil bas = halo plus orangé ; de nuit, pas de halo
  SUNCOL[0] = day * 1.0; SUNCOL[1] = day * (0.86 - 0.22 * warm); SUNCOL[2] = day * (0.68 - 0.36 * warm);
  if (scene.fog && scene.fog.far < 1000) { SUNCOL[0] *= 0.3; SUNCOL[1] *= 0.3; SUNCOL[2] *= 0.3; }   // brouillard épais : halo diffus
}
