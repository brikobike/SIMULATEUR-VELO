// Rendu amélioré EXPÉRIMENTAL (?gfx=1) : aucun objet, aucune passe de rendu en plus, seulement des calculs dans les shaders
// existants (coût : quelques opérations par pixel, compatible téléphone).
// 1) perspective atmosphérique : brume exponentielle qui dépend de l'altitude (plus épaisse dans les vallées et sur la mer,
//    plus fine en montagne), bleutée au loin, dorée du côté du soleil (au lieu d'un brouillard gris linéaire) ;
// 2) relief fin du sol : la texture de détail sert aussi de carte de relief (ombres des mottes, cailloux, rochers) près du cycliste ;
// 3) étalonnage : léger contraste en S, ombres un peu froides et hautes lumières un peu chaudes (dans le tone mapping, pas de passe).
import * as THREE from 'three';

// ?gfx=1 active, ?gfx=0 désactive ; la page d'essai essai-graphismes/ l'active par défaut (window.SIMVELO_GFX)
const GFXQ = new URLSearchParams(location.search).get('gfx');
export const GFX = GFXQ === '1' || (GFXQ !== '0' && !!window.SIMVELO_GFX);
// diagnostic : ?gfxoff=fog,sol,tex,boule,vent… coupe un effet à la fois
export const GFXOFF = new Set((new URLSearchParams(location.search).get('gfxoff') || '').split(','));

// partagés par référence (un Float32Array n'est pas recopié par UniformsUtils.clone) : mis à jour à chaque image
const SUN = new Float32Array([0, 1, 0]), SUNCOL = new Float32Array([1, 0.9, 0.75]);

export function gfxInit() {
  if (!GFX) return;
  for (const k of ['standard', 'physical', 'lambert', 'phong', 'basic', 'toon', 'matcap']) {
    const u = THREE.ShaderLib[k]?.uniforms; if (!u) continue;
    u.aeroSun = { value: SUN }; u.aeroSunCol = { value: SUNCOL };
  }
  const C = THREE.ShaderChunk;
  if (!GFXOFF.has('fog')) {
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
  }
  // étalonnage dans la fonction ACES existante (après la saturation de 11.33) : courbe en S douce + ombres froides / lumières chaudes
  C.tonemapping_pars_fragment = C.tonemapping_pars_fragment.replace(
    /(vec3 ACESFilmicToneMapping\( vec3 color \) \{[\s\S]*?)return (saturate\([\s\S]*?\));\n/,
    `$1vec3 cg = $2; float lg = dot(cg, vec3(0.2126, 0.7152, 0.0722));
      cg = mix(cg, cg * cg * (3.0 - 2.0 * cg), 0.22);
      cg *= mix(vec3(0.97, 0.995, 1.04), vec3(1.035, 1.0, 0.955), smoothstep(0.15, 0.75, lg));
      return saturate(cg);\n`);
}

// relief fin du sol (à insérer après <normal_fragment_maps> dans le shader du sol ; variables vWp, vWn, uG, uR, uS, uDetail du sol)
export const GROUND_BUMP = !GFX || GFXOFF.has('sol') ? '' : `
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

export function gfxFrame(sun, scene, coverR, treeDist) {
  if (!GFX) return;
  GFXU.uTime.value = performance.now() / 1000; if (coverR) GFXU.uCoverR.value = coverR;
  if (treeDist) GFXU.uLod.value = THREE.MathUtils.clamp(treeDist * 0.35, 100, 330);   // basse ≈ 110 m, moyenne ≈ 170 m, haute ≈ 245 m
  const d = sun.position.clone().sub(sun.target.position).normalize();
  SUN[0] = d.x; SUN[1] = d.y; SUN[2] = d.z;
  const day = THREE.MathUtils.smoothstep(d.y, -0.05, 0.12), warm = 1 - THREE.MathUtils.smoothstep(d.y, 0.05, 0.6);
  // soleil bas = halo plus orangé ; de nuit, pas de halo
  SUNCOL[0] = day * 1.0; SUNCOL[1] = day * (0.86 - 0.22 * warm); SUNCOL[2] = day * (0.68 - 0.36 * warm);
  if (scene.fog && scene.fog.far < 1000) { SUNCOL[0] *= 0.3; SUNCOL[1] *= 0.3; SUNCOL[2] *= 0.3; }   // brouillard épais : halo diffus
}

// ======================================================================================================
// Arbres et herbe (?gfx=1). Même géométrie, même placement, mêmes instances : seuls les images et les shaders changent.
// - feuillages redessinés (2× plus fins) : houppier en lobes, intérieur plus sombre, trouées où l'on voit les branches ;
// - normales « en boule » sur les plans croisés : côté soleil éclairé, côté opposé dans l'ombre (volume au lieu d'une découpe plate) ;
// - lumière qui traverse les feuilles à contre-jour, pied de l'arbre plus sombre ;
// - vent : balancement doux (houppier, buissons, herbe), en rafales cohérentes sur tout le paysage ;
// - feuillage qui ne « maigrit » pas au loin (alpha corrigé selon le niveau de mipmap) ;
// - herbe : brins effilés, pied sombre, pointe claire ; fondu progressif en bord de zone au lieu d'apparitions.
// ======================================================================================================
function rngG(seed) { let s = seed | 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) | 0; return (s >>> 0) / 4294967296; }; }
const cvG = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const texG = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; return t; };
const rgb = (c, k) => `rgb(${Math.max(0, Math.min(255, c[0] * k)) | 0},${Math.max(0, Math.min(255, c[1] * k)) | 0},${Math.max(0, Math.min(255, c[2] * k)) | 0})`;

// écorce : tronc effilé avec ombre propre et stries
function barkTrunk(g, r, x0, yb, yt, w, col) {
  const gr = g.createLinearGradient(x0 - w, 0, x0 + w, 0);
  gr.addColorStop(0, rgb(col, 1.25)); gr.addColorStop(0.45, rgb(col, 1.0)); gr.addColorStop(1, rgb(col, 0.45));
  g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - w, yb); g.quadraticCurveTo(x0 - w * 0.5, (yb + yt) / 2, x0 - w * 0.3, yt);
  g.lineTo(x0 + w * 0.3, yt); g.quadraticCurveTo(x0 + w * 0.5, (yb + yt) / 2, x0 + w, yb); g.fill();
  g.strokeStyle = 'rgba(20,12,6,.35)'; g.lineWidth = 1.2;
  for (let k = 0; k < 40; k++) { const y = yt + r() * (yb - yt), f = (y - yt) / (yb - yt), ww = w * (0.3 + 0.7 * f); const x = x0 + (r() * 2 - 1) * ww * 0.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 2, y + 6 + r() * 14); g.stroke(); }
}
function branch(g, x0, y0, x1, y1, w, col) {
  g.strokeStyle = rgb(col, 0.9); g.lineCap = 'round'; g.lineWidth = w;
  g.beginPath(); g.moveTo(x0, y0); g.quadraticCurveTo((x0 + x1) / 2 + (y1 - y0) * 0.15, (y0 + y1) / 2, x1, y1); g.stroke();
}
// un lobe de feuillage : couches du fond (sombres) vers l'avant (claires), lumière venant d'en haut, bords plus clairs
function lobe(g, r, cx, cy, rx, ry, base, n, leaf, depthK) {
  for (let layer = 0; layer < 3; layer++) {
    const m = n * (layer === 0 ? 0.45 : layer === 1 ? 0.35 : 0.2) | 0;
    for (let k = 0; k < m; k++) {
      const a = r() * 6.283, d = Math.pow(r(), 0.6 - layer * 0.12), px = cx + Math.cos(a) * d * rx, py = cy + Math.sin(a) * d * ry;
      const up = (cy - py) / ry, side = (cx - px) / rx;   // haut / gauche = plus clair
      let sh = (0.66 + layer * 0.3) + 0.3 * up + 0.08 * side + 0.25 * d * (layer === 2 ? 1 : 0);
      sh *= depthK * (0.86 + r() * 0.28);
      const tint = r() < 0.15 ? [base[0] * 1.15, base[1] * 1.05, base[2] * 0.8] : base;
      g.fillStyle = rgb(tint, sh);
      const s = leaf * (0.6 + r() * 0.8), ang = r() * 3.14;
      g.beginPath(); g.ellipse(px, py, s, s * 0.42, ang, 0, 6.283); g.fill();
    }
  }
}
// touffe d'aiguilles de pin : traits rayonnants
function needles(g, r, cx, cy, rad, base, depthK) {
  for (let k = 0; k < 90; k++) {
    const a = -Math.PI / 2 + (r() * 2 - 1) * 1.9, l = rad * (0.4 + r() * 0.6), d = r() * rad * 0.35;
    const x0 = cx + Math.cos(a) * d, y0 = cy + Math.sin(a) * d * 0.7, x1 = cx + Math.cos(a) * l, y1 = cy + Math.sin(a) * l * 0.75;
    const up = Math.max(0, -Math.sin(a)); g.strokeStyle = rgb(base, depthK * (0.45 + 0.55 * up + (r() - 0.5) * 0.25)); g.lineWidth = 1 + r() * 1.3;
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke();
  }
}
export function gfxFoliage() {
  const W = 512, H = 1024;
  // pin (laricio / maritime) : long fût, branches, houppier en parasol étagé (même silhouette que l'ancien, coordonnées ×2)
  const p = cvG(W, H), gp = p.getContext('2d'), rp = rngG(121), bark = [104, 74, 54];
  barkTrunk(gp, rp, 256, 1024, 290, 22, bark);
  for (let k = 0; k < 9; k++) { const y = 300 + k * 22, s = k % 2 ? 1 : -1; branch(gp, 256, y + 30, 256 + s * (70 + rp() * 90), y - 30 - rp() * 30, 7 - k * 0.4, bark); }
  const pine = [50, 82, 42];
  for (let pass = 0; pass < 3; pass++) for (let k = 0; k < 60; k++) {
    const y = 100 + rp() * 240, spread = 70 + (y - 90) * 0.8, x = 256 + (rp() * 2 - 1) * spread;
    const depth = pass === 0 ? 0.75 : 1.0 + 0.25 * (1 - (y - 100) / 240);
    needles(gp, rp, x, y, 30 + rp() * 26, pine, depth);
  }
  // chêne vert / feuillu : couronne en lobes, branches visibles dans les trouées
  const o = cvG(W, H), go = o.getContext('2d'), ro = rngG(133), bark2 = [92, 72, 56];
  barkTrunk(go, ro, 256, 1024, 600, 28, bark2);
  for (let k = 0; k < 7; k++) { const tx = 110 + k * 48 + (ro() - 0.5) * 30, ty = 330 + ro() * 160; branch(go, 256, 700, tx, ty, 11 - Math.abs(k - 3) * 1.5, bark2); }
  const oak = [56, 82, 38], lobes = [];
  for (let k = 0; k < 22; k++) { const a = ro() * 6.283, d = Math.sqrt(ro()) * 185; lobes.push([256 + Math.cos(a) * d * 1.2, 440 + Math.sin(a) * d * 0.72, 48 + ro() * 36]); }
  lobes.sort((a, b) => a[1] - b[1]).reverse();   // lobes du bas d'abord (derrière)
  for (const [x, y, rr] of lobes) { const depth = 0.75 + 0.35 * (430 - y) / 200; lobe(go, ro, x, y, rr, rr * 0.85, oak, 1300, 5.5, Math.max(0.7, depth)); }
  // maquis (arbousier, lentisque, ciste) : buisson bas, dense, teintes mélangées
  const m = cvG(W, 512), gm = m.getContext('2d'), rm = rngG(145);
  for (let k = 0; k < 6; k++) branch(gm, 256, 512, 90 + k * 66, 300 + rm() * 80, 5, [80, 64, 48]);
  for (let k = 0; k < 18; k++) {
    const x = 80 + rm() * 352, y = 250 + rm() * 210 - (1 - Math.abs(x - 256) / 256) * 120;
    const tint = rm() < 0.3 ? [92, 100, 66] : rm() < 0.5 ? [70, 92, 44] : [56, 80, 40];
    lobe(gm, rm, x, y, 70 + rm() * 30, 58 + rm() * 22, tint, 800, 4.5, 0.8 + 0.3 * (400 - y) / 200);
  }
  return [texG(p), texG(o), texG(m)];
}
export function gfxGrassTuft() {
  const W = 512, H = 256, c = cvG(W, H), g = c.getContext('2d'), r = rngG(177);
  for (let k = 0; k < 520; k++) {
    const x = 30 + r() * 452, env = 1 - Math.abs(x - 256) / 290, h = (60 + r() * 170) * env, lean = (r() - 0.5) * 90 * (0.4 + r()), w = 2 + r() * 3.5;
    const t = r(), tip = t < 0.4 ? [150, 160, 80] : t < 0.75 ? [100, 140, 62] : [196, 182, 120];
    const gr = g.createLinearGradient(0, H, 0, H - h); gr.addColorStop(0, rgb(tip, 0.32)); gr.addColorStop(0.5, rgb(tip, 0.75)); gr.addColorStop(1, rgb(tip, 1.1));
    g.fillStyle = gr; g.beginPath(); g.moveTo(x - w, H);
    g.quadraticCurveTo(x - w * 0.6 + lean * 0.3, H - h * 0.55, x + lean, H - h);
    g.quadraticCurveTo(x + w * 0.6 + lean * 0.3, H - h * 0.55, x + w, H); g.fill();
  }
  return texG(c);
}

// normales « en boule » pour les plans croisés des arbres (centre et rayons du houppier en mètres, avant mise à l'échelle)
export function roundTreeNormals(geos) {
  if (GFXOFF.has('boule')) return;
  const crowns = [[0, 10.9, 0, 4.0, 2.4], [0, 6.2, 0, 3.0, 2.8], [0, 1.4, 0, 1.6, 1.0]];
  geos.forEach((g, i) => {
    const [cx, cy, cz, rh, rv] = crowns[i] || crowns[2], p = g.attributes.position, n = g.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      let x = (p.getX(k) - cx) / rh, y = (p.getY(k) - cy) / rv, z = (p.getZ(k) - cz) / rh;
      if (y < -1) y = -0.3;   // tronc : normale horizontale
      const l = Math.hypot(x, y, z) || 1, ox = n.getX(k), oy = n.getY(k), oz = n.getZ(k);
      const nx = 0.55 * x / l + 0.45 * ox, ny = 0.55 * y / l + 0.45 * oy + 0.3, nz = 0.55 * z / l + 0.45 * oz, ll = Math.hypot(nx, ny, nz);
      n.setXYZ(k, nx / ll, ny / ll, nz / ll);
    }
    n.needsUpdate = true;
  });
}

export const GFXU = { uTime: { value: 0 }, uCoverR: { value: 100 }, uLod: { value: 170 } };
// kind : 'tree' | 'bush' | 'grass' | 'tree3d' ; lod : 'near' (arbres 3D, en deçà de uLod) | 'far' (plans croisés, au-delà)
export function gfxVegetation(mat, kind, key, lod) {
  if (!GFX || GFXOFF.has('vege')) return mat;
  const prev = mat.onBeforeCompile;
  const amp = kind === 'tree' || kind === 'tree3d' ? 0.0009 : kind === 'bush' ? 0.006 : 0.12;   // ≈ 15 cm en haut d'un pin de 14 m, 5 cm pour un buisson, 7 cm pour l'herbe
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, GFXU);
    sh.vertexShader = 'uniform float uTime; uniform float uLod; varying float vLy; varying float vGd; varying float vLodD;\n' + sh.vertexShader.replace('#include <project_vertex>', `
      vLy = transformed.y;
      vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
        vec3 org = instanceMatrix[3].xyz;
      #else
        vec3 org = vec3(0.0);
      #endif
      { // vent : rafales qui traversent le paysage (même direction partout), balancement proportionnel à la hauteur²
        float hh = max(transformed.y, 0.0), ph = dot(org.xz, vec2(0.013, 0.021));
        float gust = 0.55 + 0.45 * sin(uTime * 0.45 - org.x * 0.012 - org.z * 0.008);
        float sway = (sin(uTime * 1.7 + ph * 6.0) + 0.35 * sin(uTime * 3.9 + ph * 17.0)) * gust;
        float ag = ${amp.toFixed(3)} * hh * hh;
        mvPosition.xz += vec2(0.8, 0.6) * sway * ag;
        ${kind === 'grass' ? 'mvPosition.y -= abs(sway) * ag * 0.25;' : ''}
        ${kind === 'tree3d' ? 'mvPosition.xyz += 0.03 * sin(uTime * 4.0 + dot(transformed, vec3(3.1, 1.7, 2.3))) * smoothstep(1.5, 5.0, hh) * (0.5 + gust);   // frémissement des feuilles' : ''}
      }
      vLodD = distance(org, cameraPosition);
      vGd = distance(mvPosition.xyz, cameraPosition);
      mvPosition = modelViewMatrix * mvPosition;
      gl_Position = projectionMatrix * mvPosition;
      ${lod === 'near' ? 'if (vLodD > uLod + 12.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);   // hors rayon : triangles écrasés hors écran' : ''}
      ${lod === 'far' ? 'if (vLodD < uLod - 12.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);' : ''}`);
    sh.fragmentShader = 'uniform float uCoverR; uniform float uLod; varying float vLy; varying float vGd; varying float vLodD;\n' + (GFXOFF.has('fog') ? 'uniform vec3 aeroSun; uniform vec3 aeroSunCol;\n' : '#ifndef USE_FOG\nuniform vec3 aeroSun; uniform vec3 aeroSunCol;\n#endif\n') + sh.fragmentShader
      .replace('#include <alphatest_fragment>', `
      #ifdef USE_MAP
      { // le feuillage ne maigrit pas au loin : alpha renforcé selon le niveau de mipmap
        vec2 tsz = vec2(textureSize(map, 0)); vec2 du = dFdx(vMapUv * tsz), dv = dFdy(vMapUv * tsz);
        float mip = max(0.0, 0.5 * log2(max(dot(du, du), dot(dv, dv))));
        diffuseColor.a *= 1.0 + mip * 0.22;
      }
      #endif
      ${kind === 'grass' ? `{ float f = clamp((uCoverR - vGd) / (uCoverR * 0.25), 0.0, 1.0);   // fondu en bord de zone (pointillés)
        if (f < 1.0 && fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453) > f) discard; }` : ''}
      ${lod ? `{ float lf = clamp((uLod - vLodD) / 24.0 + 0.5, 0.0, 1.0), hz = fract(sin(dot(floor(gl_FragCoord.xy), vec2(12.9898, 78.233))) * 43758.5453);   // fondu 3D ↔ plans croisés
        if (${lod === 'near' ? 'hz > lf' : 'hz <= lf'}) discard; }` : ''}
      #include <alphatest_fragment>
      ${kind === 'tree' ? 'diffuseColor.rgb *= mix(0.55, 1.0, smoothstep(0.0, 3.5, vLy));   // pied de l\'arbre / sous le houppier plus sombre' : ''}
      ${kind === 'bush' ? 'diffuseColor.rgb *= mix(0.6, 1.0, smoothstep(0.0, 1.2, vLy));' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      ${kind === 'tree3d' ? '#ifdef DOUBLE_SIDED\n normal *= faceDirection;   // grappes recto-verso : même normale « en boule » des deux côtés\n#endif' : ''}
      ${kind === 'grass' || kind === 'tree3d' ? '' : 'normal = normalize(normal + vec3(0.0, 0.0, 0.9));   // normales tirées vers le spectateur : à contre-jour, le côté soleil des plans ne s\'allume plus'}`)
      .replace('#include <opaque_fragment>', `
      { // lumière à travers les feuilles quand on regarde vers le soleil
        vec3 sv = normalize(mat3(viewMatrix) * aeroSun), ev = normalize(-vViewPosition);
        float bl = pow(max(dot(-ev, sv), 0.0), 4.0) * (1.0 - smoothstep(60.0, 250.0, vGd));   // de près seulement
        outgoingLight += diffuseColor.rgb * vec3(1.0, 0.95, 0.55) * aeroSunCol * bl * ${kind === 'grass' ? '1.4' : '0.9'};
      }
      #include <opaque_fragment>`);
  };
  const pk = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'gfxv_' + kind + (key || '') + (lod || '');
  return mat;
}
