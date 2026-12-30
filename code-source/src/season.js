// Saisons du décor : printemps (arbres en fleurs, vert tendre), été (image d'origine, inchangée),
// automne (feuillages roux/jaunes, prés jaunis), hiver (arbres toujours feuillus, vert plus sombre, sommets enneigés).
// Tout se fait dans les shaders existants (quelques lignes de calcul, aucune géométrie ni texture en plus).
import * as THREE from 'three';
const VOLUME = typeof location === 'undefined' || new URLSearchParams(location.search).get('vol') !== '0';

// x = printemps, y = automne, z = hiver (0..1), w = limite de la neige (m ; > 8000 = pas de neige)
export const SEASON_U = { uSea: { value: new THREE.Vector4(0, 0, 0, 9000) }, uDry: { value: 0 } };   // uDry = sécheresse de la région (climat.js), 0 en France

const DAY = 86400e3;
const bell = (d, c, w) => { let x = Math.abs(d - c); x = Math.min(x, 365 - x); return Math.max(0, 1 - x / w); };
// saison selon la date et l'hémisphère ; valeurs progressives (ex. début octobre = automne qui commence)
export function seasonFromDate(date, lat = 45) {
  let doy = (date - new Date(date.getFullYear(), 0, 1)) / DAY;
  if (lat < 0) doy = (doy + 182.5) % 365;
  const sm = (x) => x * x * (3 - 2 * x);
  const spring = sm(Math.min(1, bell(doy, 115, 55) * 1.6));    // pic fin avril
  const autumn = sm(Math.min(1, bell(doy, 295, 48) * 1.7));    // pic fin octobre
  const winter = sm(Math.min(1, bell(doy, 20, 75) * 1.5));     // pic fin janvier
  // limite de la neige : ~900 m en janvier, ~3 200 m en juillet (latitude 45°), plus haut vers l'équateur
  const k = Math.cos((doy - 25) / 365 * 2 * Math.PI);          // 1 fin janvier, -1 fin juillet
  const line = 2050 - 1150 * k + (45 - Math.min(70, Math.abs(lat))) * 70;
  return { spring, autumn, winter, line };
}
export const SEASONS = {
  spring: { spring: 1, autumn: 0, winter: 0, line: 1900 },
  summer: { spring: 0, autumn: 0, winter: 0, line: 9000 },
  autumn: { spring: 0, autumn: 1, winter: 0, line: 2400 },
  winter: { spring: 0, autumn: 0, winter: 1, line: 1000 },
};
export function seasonKey(s) {
  const m = Math.max(s.spring, s.autumn, s.winter);
  if (m < 0.3) return 'summer';
  return m === s.winter ? 'winter' : m === s.autumn ? 'autumn' : 'spring';
}
export const SNOW_MIN = 600;
export function setSeason(s) {
  // choix de Patrick : la neige reste sur les hauteurs, jamais au bord de mer
  SEASON_U.uSea.value.set(s.spring, s.autumn, s.winter, Math.max(SNOW_MIN, s.line));
}

// y a-t-il de la neige au sol à cette altitude ? Le bord dessiné est découpé (seaSnow) : premières plaques 200 m sous la limite
export const solEnneige = (alt, marge = 200) => { const w = SEASON_U.uSea.value.w; return w <= 8000 && alt > w - marge; };

// ---------- GLSL commun ----------
const COMMON = `
uniform vec4 uSea; uniform float uDry;
float seaH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float seaN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(seaH(i), seaH(i + vec2(1.0, 0.0)), f.x), mix(seaH(i + vec2(0.0, 1.0)), seaH(i + vec2(1.0, 1.0)), f.x), f.y); }
// part de neige au sol : au-dessus de la limite (bord découpé), pas sur les pentes raides
float seaSnow(vec3 wp, float slope) {
  if (uSea.w > 8000.0) return 0.0;
  float n = seaN(wp.xz / 90.0) * 0.65 + seaN(wp.xz / 17.0) * 0.35;
  float s = smoothstep(uSea.w - 60.0, uSea.w + 140.0, wp.y + (n - 0.5) * 280.0);
  return s * (1.0 - smoothstep(0.42, 0.66, slope + (n - 0.5) * 0.25));
}
const vec3 SEA_SNOW = vec3(0.80, 0.83, 0.88);
// teinte du sol selon la saison (avant le grain de détail)
vec3 seaGround(vec3 c, vec3 wp) {
  if (uSea.x + uSea.y + uSea.z < 0.001) return c;
  float l = dot(c, vec3(0.3, 0.55, 0.15));
  float green = clamp((c.g - max(c.r, c.b)) * 28.0 + 0.1, 0.0, 1.0);
  float dense = green * (1.0 - smoothstep(0.07, 0.17, l));       // bois et forêts (vert sombre)
  float field = green - dense;                                   // prés, cultures
  float n = seaN(wp.xz / 38.0), n2 = seaN(wp.xz / 11.0 + 7.3);
  if (uSea.x > 0.0) c = mix(c, c * vec3(0.92, 1.12, 0.78) + vec3(0.0, 0.006, 0.0), uSea.x * green);
  if (uSea.y > 0.0) {
    vec3 pal = mix(mix(vec3(1.0, 0.42, 0.10), vec3(0.95, 0.70, 0.16), n2), vec3(0.62, 0.20, 0.08), smoothstep(0.6, 0.85, n));
    float leafy = smoothstep(0.32, 0.55, n + 0.12 * n2);          // des résineux restent verts
    c = mix(c, pal * l * 2.1, uSea.y * dense * leafy * 0.9);
    c = mix(c, vec3(1.15, 0.98, 0.52) * l, uSea.y * field * 0.5);
  }
  if (uSea.z > 0.0) {
    float bare = smoothstep(0.3, 0.5, n);                         // bois de feuillus : gris-brun ; résineux : vert sombre
    c = mix(c, vec3(1.05, 0.92, 0.80) * l * 0.95, uSea.z * dense * bare * 0.85);
    c = mix(c, vec3(1.08, 1.0, 0.70) * l * 0.92, uSea.z * field * 0.55);
  }
  return c;
}
`;
const VERT_WP = `
{ vec4 sp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  sp = instanceMatrix * sp; vSeaI = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#else
  vSeaI = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
#endif
  vSeaW = (modelMatrix * sp).xyz; }`;

// neige qui déborde sur la chaussée (Patrick, 2026-12-30 : bord « vraiment trop net ») : langues irrégulières, puis poudre éparse ;
// d = mètres depuis le bord du goudron (> 0 : sur la chaussée)
export const SNOW_EDGE = `
float seaEdge(vec2 p, float d) {
  if (d > 2.0) return 0.0;
  vec2 q = vec2(0.8 * p.x - 0.6 * p.y, 0.6 * p.x + 0.8 * p.y), r = vec2(0.45 * p.x + 0.89 * p.y, -0.89 * p.x + 0.45 * p.y);   // chaque échelle tournée : pas de damier
  float g = seaN(p / 0.21) * 0.5 + seaN(q / 0.083) * 0.3 + seaN(r / 0.034) * 0.2;
  float a = seaN(q / 5.3) * 0.5 + seaN(r / 1.4) * 0.32 + seaN(p / 0.47) * 0.18;
  float lim = -0.08 + 1.05 * smoothstep(0.28, 0.85, a) + (g - 0.5) * 0.5;
  return max(1.0 - smoothstep(lim - 0.12, lim + 0.06, d), 0.5 * smoothstep(0.5, 0.72, g) * (1.0 - smoothstep(lim - 0.1, lim + 0.7, d)));
}
`;

// sol (tuiles proches avec photo / couleurs, tuiles lointaines) : code à placer dans le shader de sol
export const SEA_GLSL = COMMON;

// Ajoute les saisons à un matériau : kind = 'pine' | 'broad' | 'bush' | 'grass' | 'flower' | 'rock'
// vol = hauteur (m) d'un arbre en volume (arbres.js) : la place dans l'arbre se lit alors dans l'espace, pas dans l'image
export function seasonize(mat, kind, vol = 0) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, SEASON_U);
    sh.vertexShader = 'varying vec3 vSeaW; varying vec3 vSeaI;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_WP);
    sh.fragmentShader = 'varying vec3 vSeaW; varying vec3 vSeaI;\n' + COMMON + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    if (uSea.x + uSea.y + uSea.z > 0.001 || uSea.w < 8000.0 || uDry > 0.0) {
      vec3 c = diffuseColor.rgb; float l = dot(c, vec3(0.3, 0.55, 0.15));
      float leaf = clamp((c.g - c.r) * 14.0 + 0.35, 0.0, 1.0);
      float h = seaH(floor(vSeaI.xz * 0.5) + 0.37), h2 = seaH(floor(vSeaI.xz * 0.5) + 5.1);
      ${vol ? uvBlock(kind).replace(/#ifdef USE_MAP[^]*?#endif/, `vec2 suv = vec2((vSeaW.x + 0.7 * vSeaW.z) / 7.0, (vSeaW.y - vSeaI.y) / ${vol.toFixed(1)});`) : uvBlock(kind)}
      float sn = seaSnow(vSeaI, 0.0);
      ${dryBlock(kind)}
      ${snowBlock(kind, vol)}
      diffuseColor.rgb = c;
    }`);
  };
  const pk = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => (pk ? pk() : '') + 'sea_' + kind + (vol || '');
  return mat;
}
function uvBlock(kind) {
  const uv = '#ifdef USE_MAP\n vec2 suv = vMapUv;\n#else\n vec2 suv = vSeaW.xz;\n#endif\n';
  if (kind === 'broad') return uv + `
      vec3 pal = h2 < 0.33 ? vec3(1.0, 0.45, 0.10) : h2 < 0.66 ? vec3(0.95, 0.75, 0.18) : vec3(0.75, 0.18, 0.08);
      float n = seaN(suv * 9.0 + h * 13.0);
      // printemps : 1 arbre sur 5 en fleurs (blanc rosé), les autres vert tendre
      c = mix(c, h > 0.84 ? mix(vec3(1.0, 0.52, 0.62), vec3(1.0, 0.95, 0.9), step(0.5, h2)) * (0.32 + l * 2.2) : c * vec3(0.9, 1.15, 0.75), uSea.x * leaf * (h > 0.84 ? smoothstep(0.3, 0.6, n) : 1.0));
      // automne : roux, jaunes, rouges (un sur huit reste vert : chêne vert, olivier…)
      c = mix(c, pal * l * 2.3 * (0.8 + 0.4 * n), uSea.y * leaf * (h < 0.12 ? 0.15 : 0.95));
      // hiver : tous les arbres gardent leur feuillage, d'un vert un peu plus sombre (Patrick, 25/12 : plus d'arbres nus)
      c = mix(c, c * vec3(0.88, 0.9, 0.92), uSea.z * leaf);`;
  if (kind === 'bush') return uv + `
      float n = seaN(suv * 9.0 + h * 13.0);
      c = mix(c, c * vec3(0.92, 1.12, 0.8), uSea.x * leaf);
      c = mix(c, (h2 < 0.5 ? vec3(0.95, 0.42, 0.12) : vec3(0.8, 0.6, 0.18)) * l * 2.0, uSea.y * leaf * (h < 0.4 ? 0.85 : 0.2));
      c = mix(c, vec3(0.75, 0.62, 0.45) * l * 1.3, uSea.z * leaf * (h < 0.5 ? 0.6 : 0.15));`;
  if (kind === 'grass') return uv + `
      c = mix(c, c * vec3(0.92, 1.12, 0.8), uSea.x);
      c = mix(c, vec3(1.1, 0.92, 0.5) * l * 1.2, uSea.y * 0.6);
      c = mix(c, vec3(0.95, 0.82, 0.6) * l * 1.1, uSea.z * 0.7);`;
  if (kind === 'flower') return uv + `
      c = mix(c, vec3(1.1, 0.92, 0.5) * l * 1.2, uSea.y * 0.7);
      c = mix(c, vec3(0.95, 0.82, 0.6) * l * 1.1, uSea.z * 0.85);`;
  if (kind === 'pine') return uv + `
      float n = seaN(suv * 9.0 + h * 13.0);
      c = mix(c, c * vec3(0.95, 1.06, 0.9), uSea.x * leaf);
      c = mix(c, c * vec3(0.85, 0.9, 0.95), uSea.z * leaf * 0.6);`;
  if (kind === 'larch') return uv + `
      float n = seaN(suv * 9.0 + h * 13.0);
      c = mix(c, c * vec3(1.05, 1.25, 0.8), uSea.x * leaf);
      c = mix(c, vec3(1.45, 0.95, 0.22) * l * 1.7, uSea.y * leaf);          // automne : aiguilles dorées
      c = mix(c, vec3(1.32, 1.0, 0.58) * l * 0.85, uSea.z * leaf * 0.8);    // hiver : brun paille, jamais nu (Patrick, 25/12)`;
  return uv + 'float n = seaN(suv * 9.0);';
}
// régions sèches : herbe paille, feuillage gris-vert (chêne vert, genévrier, arganier) au lieu du vert tendre
function dryBlock(kind) {
  if (kind === 'grass' || kind === 'flower') return 'if (uDry > 0.0) { float dl = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(1.45, 1.1, 0.6) * dl * 1.25, min(1.0, uDry * 1.3)); }';
  if (kind === 'rock') return 'c = mix(c, c * vec3(1.15, 0.95, 0.76), uDry * 0.8);';
  return 'if (uDry > 0.0) { float dl = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(c, vec3(1.1, 1.04, 0.62) * dl * 1.5, uDry * 0.9); }';
}
function snowBlock(kind, vol) {
  // arbre en volume : la neige tient sur le dessus de chaque touffe ou de chaque branche, le dessous reste vert
  if (vol) return `float up = (vec4(normalize(vNormal), 0.0) * viewMatrix).y, m2 = seaN(vMapUv * vec2(66.0, 44.0) + h * 17.0) * 0.6 + seaN(vMapUv * vec2(190.0, 130.0) + h * 31.0) * 0.4;
      if (gl_FrontFacing) c = mix(c, SEA_SNOW * (0.84 + 0.16 * m2 + l), sn * leaf * smoothstep(0.5, 0.64, 0.3 * vHa + 0.3 * up + 0.62 * m2 + l * 1.5 + 0.06) * 0.95);`;
  if (kind === 'rock') return 'c = mix(c, SEA_SNOW, sn * 0.75);';
  if (kind === 'grass' || kind === 'flower') return 'if (sn > 0.35) discard;';   // l’herbe est sous la neige : plus de touffes grises (« fantômes », 2026-12-30)
  if (VOLUME && kind !== 'bush') return `float m2 = seaN(suv * vec2(14.0, 34.0) + h * 17.0) * 0.6 + seaN(suv * vec2(33.0, 80.0) + h * 31.0) * 0.4;   // au loin : même neige en paquets sur les branches
      c = mix(c, SEA_SNOW * (0.8 + 0.16 * m2 + l), sn * leaf * smoothstep(0.5, 0.64, 0.12 + 0.62 * m2 + l * 3.0) * 0.95);`;
  // neige posée sur le dessus du feuillage (le haut de l'image), en plaques
  return `float top = smoothstep(0.15, 0.9, suv.y) * 0.6 + 0.4;
      c = mix(c, SEA_SNOW * (0.75 + 0.25 * n), sn * leaf * smoothstep(0.45, 0.8, 0.45 * n + l * 5.0 + 0.25 * top) * 0.9);`;
}
