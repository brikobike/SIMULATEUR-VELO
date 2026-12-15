// Bâtiments réels (emprises BD TOPO / OSM) extrudés, posés sur le relief.
// Style selon la région (regions.js) : pierre corse, chalets, briques et ardoises du Nord, bois scandinave,
// maisons chinoises, etc. ; immeubles en ville (bâtiments hauts ou très grands).
// Une fenêtre par travée de 3,4 m et par étage de 3 m ; toits à quatre pans (pente et débord selon la région) ou plats.
import * as THREE from 'three';
import { LOOK_ON } from './look.js';
import { PH } from './phtex.js';
import { ROAD_HALF } from './road.js';
import { facades, roofTiles, flatRoof } from './textures.js';
import { regionXZ } from './regions.js';
import { STYLES, facadePainter, roofPainter, paint } from './housetex.js';

// emplacement des matériaux : façades méditerranéennes d'origine (6), puis 4 façades par style, puis les toits, puis le toit plat
const FAC_STYLES = ['corse', 'alpes', 'nord', 'scandi', 'chine', 'afrique', 'inde', 'usa', 'austral', 'ville', 'vieux'];
const ROOF_NAMES = ['tile', 'slate', 'lauze', 'shingle', 'chinatile', 'metal', 'thatch', 'asphalt'];
const NV = { vieux: 6 }, FAC0 = {}; { let o = 6; for (const k of FAC_STYLES) { FAC0[k] = o; o += NV[k] || 4; } }
const ROOF0 = 6 + FAC_STYLES.reduce((a, k) => a + (NV[k] || 4), 0), FLAT = ROOF0 + ROOF_NAMES.length, NMAT = FLAT + 1;
let MATS = null;
const PLACE = new THREE.DataTexture(new Uint8Array([200, 190, 180, 255]), 1, 1); PLACE.needsUpdate = true;
export function makeBuildingMaterials() {
  const f = facades(), mats = [];
  for (let i = 0; i < 6; i++) { const m = new THREE.MeshStandardMaterial({ map: f[i], roughness: 0.9 }); m.userData.facade = true; mats.push(m); }
  for (const st of FAC_STYLES) for (let n = 0; n < (NV[st] || 4); n++) { const m = new THREE.MeshStandardMaterial({ map: PLACE, roughness: 0.9 }); m.userData = { facade: true, lazy: () => paint(facadePainter(st, n), 300 + FAC0[st] + n) }; mats.push(m); }
  ROOF_NAMES.forEach((rn, i) => { const m = new THREE.MeshStandardMaterial({ map: i === 0 ? (LOOK_ON ? PH.roof : roofTiles()) : PLACE, normalMap: i === 0 && LOOK_ON ? PH.roofN : null, roughness: rn === 'metal' ? 0.45 : 0.85, metalness: rn === 'metal' ? 0.4 : 0, side: THREE.DoubleSide }); if (i) m.userData.lazy = () => paint(roofPainter(rn), 500 + i); mats.push(m); });
  mats.push(new THREE.MeshStandardMaterial({ map: flatRoof(), roughness: 0.95, side: THREE.DoubleSide }));
  // pied des murs assombri (occlusion au contact du sol) et relief tiré de la texture (fenêtres en retrait, tuiles)
  for (const m of mats) {
    m.bumpScale = m.userData.facade ? 1.2 : 0.8; if (m.map !== PLACE && !m.normalMap) m.bumpMap = m.map;
    const prev = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => {
      prev?.call(m, sh, r);
      sh.vertexShader = 'attribute float aH; varying float vAH;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAH = aH;');
      sh.fragmentShader = 'varying float vAH;\n' + sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= mix(0.5, 1.0, smoothstep(-0.3, 3.2, vAH));');
    };
    const pk = m.customProgramCacheKey?.bind(m);
    m.customProgramCacheKey = () => (pk ? pk() : '') + 'ao';
  }
  MATS = mats;
  return mats;
}
// peint la texture d'un matériau la première fois qu'il sert
function ensure(i) { const m = MATS && MATS[i]; if (m && m.userData.lazy) { m.map = m.bumpMap = m.userData.lazy(); m.userData.lazy = null; m.needsUpdate = true; } }

function hashi(n) { n = Math.imul(n ^ (n >>> 15), 2246822507); n = Math.imul(n ^ (n >>> 13), 3266489909); return (n ^ (n >>> 16)) >>> 0; }

// emplacements des repères (tours, phares) : le bâtiment générique y est remplacé par le repère
let MASK = [];
export function setBuildingMask(m) { MASK = m || []; }
// Patrick (10.75) : sur les parcours convertis, pas de longues barres d'immeubles mais des maisons individuelles
// et des petits bâtiments de 2-3 étages, de styles et couleurs variés (Cap Corse intégré : hauteurs IGN réelles)
let SMALL = false;
export function setBuildingSmall(v) { SMALL = !!v && !new URLSearchParams(location.search).has('realh'); }
// nettoie une emprise : points en double (arrondis du pack, point de fermeture) et pointes aller-retour
function cleanRing(pts) {
  const out = [];
  for (const p of pts) { const q = out[out.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.35) out.push(p); }
  while (out.length > 2 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) <= 0.35) out.pop();
  for (let k = 0; k < out.length && out.length > 3; ) {   // a-b-a : pointe de largeur nulle
    const a = out[(k + out.length - 1) % out.length], c = out[(k + 1) % out.length];
    if (Math.hypot(a[0] - c[0], a[1] - c[1]) < 0.35) { out.splice(k, 1); } else k++;
  }
  return out;
}
export function buildBuildings(terrain, list) {
  // un tampon par matériau
  const B = Array.from({ length: NMAT }, () => ({ pos: [], uv: [], h: [] }));
  for (const b of list) {
    let pts = cleanRing(b.pts);
    if (pts.length < 3) continue;
    let area = 0;
    for (let i = 0; i < pts.length; i++) { const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length]; area += x1 * z2 - x2 * z1; }
    if (area < 0) pts = pts.slice().reverse();   // même sens pour tous : murs tournés vers l'extérieur
    area = Math.abs(area) / 2;
    if (area < 6) continue;
    if (MASK.length) { let mx = 0, mz = 0; for (const [x, z] of pts) { mx += x; mz += z; } mx /= pts.length; mz /= pts.length; if (MASK.some(([x, z, r]) => Math.hypot(x - mx, z - mz) < r)) continue; }
    let ymin = Infinity, ymax = -Infinity, tooClose = false, cx = 0, cz = 0;
    const gh = [];   // sol à chaque coin (pied de mur assombri)
    for (const [x, z] of pts) {
      const s = terrain.sample(x, z); gh.push(s.h);
      if (s.d < ROAD_HALF + 1.2) { tooClose = true; break; }
      ymin = Math.min(ymin, s.h); ymax = Math.max(ymax, s.h); cx += x; cz += z;
    }
    if (tooClose || ymin < 0.3) continue;
    cx /= pts.length; cz /= pts.length;
    const hsh = hashi(b.id + 1);
    let hgt = Math.max(3, Math.min(45, b.h || 6));
    const smallOn = SMALL && b.use !== 4 && b.use !== 3;
    let villa = false;
    if (smallOn) {
      villa = area < 220;                                                        // maison individuelle : 1 ou 2 niveaux
      hgt = villa ? ((hsh >>> 11) % 3 ? 6.2 : 3.4) : Math.min(hgt, (hsh >>> 11) % 3 ? 9.4 : 6.4);   // sinon 2 ou 3 étages au plus
    }
    const y0 = ymin - 0.8, top = Math.max(ymin + hgt, ymax + 2.6);
    // style : région du bâtiment ; en ville (haut ou très grand) : immeuble
    let style = regionXZ(cx, cz, ymin);
    const big = !villa && (hgt >= 12 || area > 450 || (smallOn && hgt > 7));
    // vieux centres (Corse, Méditerranée) : immeubles anciens de 3 à 8 étages, pas des tours modernes.
    // La hauteur vient de l'IGN (BD TOPO) ; seuls les très hauts ou très grands bâtiments gardent l'allure moderne.
    const euro = style === 'corse' || style === 'med' || style === 'nord' || style === 'alpes';
    const oldTown = big && euro && b.use !== 4 && hgt < 30 && area < 1600;
    let wi;
    if (oldTown && (style === 'corse' || style === 'med')) wi = (hsh >>> 4) % 10 < 7 ? FAC0.vieux + (hsh % 6) : hsh % 6;
    else if (oldTown) wi = FAC0[style] + (hsh % 4);
    else if (big && b.use !== 4) wi = FAC0.ville + (hsh % 4);
    else if (style === 'med' || (style === 'corse' && (hsh >>> 3) % 2)) wi = b.use === 4 ? 3 : hsh % 6;
    else wi = FAC0[style] + (hsh % 4);
    // façades possibles pour découper une longue barre en « maisons » mitoyennes de couleurs différentes
    const mixF = style === 'med' || style === 'corse' ? [0, 1, 2, 4, 5, FAC0.vieux, FAC0.vieux + 1, FAC0.vieux + 2, FAC0.vieux + 3, FAC0.vieux + 4, FAC0.vieux + 5]
      : [0, 1, 2, 4, 5, FAC0[style], FAC0[style] + 1, FAC0[style] + 2, FAC0[style] + 3];
    let run = (hsh % 7) * 0.37, seg = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x1, z1] = pts[i], [x2, z2] = pts[(i + 1) % pts.length], L = Math.hypot(x2 - x1, z2 - z1);
      const n = smallOn && !villa && L > 14 ? Math.round(L / 10) : 1;
      for (let j = 0; j < n; j++) {
        const fa = j / n, fb = (j + 1) / n, ax = x1 + (x2 - x1) * fa, az = z1 + (z2 - z1) * fa, bx = x1 + (x2 - x1) * fb, bz = z1 + (z2 - z1) * fb, l = L / n;
        const W = B[n > 1 ? mixF[hashi(b.id * 131 + seg) % mixF.length] : wi]; seg++;
        const u0 = run / 3.4, u1 = (run + l) / 3.4, v0 = (y0 - ymin) / 3, v1 = (top - ymin) / 3;
        W.pos.push(ax, y0, az, bx, top, bz, bx, y0, bz, ax, y0, az, ax, top, az, bx, top, bz);
        W.uv.push(u0, 1 - v0, u1, 1 - v1, u1, 1 - v0, u0, 1 - v0, u0, 1 - v1, u1, 1 - v1);
        const ga = gh[i] + (gh[(i + 1) % pts.length] - gh[i]) * fa, gb = gh[i] + (gh[(i + 1) % pts.length] - gh[i]) * fb;
        W.h.push(y0 - ga, top - gb, y0 - gb, y0 - ga, top - ga, top - gb);
        run += l;
      }
    }
    const ST = STYLES[style] || STYLES.med;
    const house = villa || (b.use === 1 || b.use === 0 || b.use === 6 || b.use === 2) && area < 450 && hgt < 15 && ((hsh >>> 5) % 100) / 100 >= ST.flat;
    const pitched = house || ((oldTown || (smallOn && big)) && area < 1200 && (hsh >>> 7) % 10 !== 0);   // immeubles anciens : toit à pans, quelques terrasses
    if (pitched) {
      // lauze (schiste) : petites maisons des villages de montagne corses seulement ; tuiles ailleurs en Corse
      const rname = !house ? (style === 'nord' ? 'slate' : 'tile') : ST.roof2 && (hsh >>> 9) % 3 === 0 ? ST.roof2 : (style === 'corse' && ymin > 400 && area < 250 ? 'lauze' : ST.roof);
      const R = B[ROOF0 + ROOF_NAMES.indexOf(rname)], rh = house ? Math.min(style === 'nord' || style === 'scandi' ? 5 : 3.2, Math.sqrt(area) * ST.pitch) : Math.min(style === 'nord' ? 4 : 2.4, Math.sqrt(area) * (style === 'nord' ? 0.2 : 0.11));
      // débord du toit : rives repoussées vers l'extérieur et un peu plus bas
      const rp = pts.map(([x, z]) => { const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz) || 1; return [x + dx / d * ST.over, z + dz / d * ST.over]; });
      const ey = top - ST.over * rh / Math.max(2, Math.sqrt(area) * 0.5);
      for (let i = 0; i < rp.length; i++) {
        const [x1, z1] = rp[i], [x2, z2] = rp[(i + 1) % rp.length];
        const ex = x2 - x1, ez = z2 - z1, L = Math.hypot(ex, ez) || 1;
        // coordonnées de texture : le long de la rive, et selon la pente
        const ux = ex / L, uz = ez / L, along = (cx - x1) * ux + (cz - z1) * uz;
        const dist = Math.hypot(cx - x1 - ux * along, cz - z1 - uz * along), slope = Math.hypot(dist, rh);
        R.pos.push(x1, ey, z1, cx, top + rh, cz, x2, ey, z2);
        R.uv.push(0, 0, along / 1.6, slope / 1.6, L / 1.6, 0); R.h.push(99, 99, 99);
      }
      // cheminée sur une maison sur deux (enduit de la façade, chapeau en tuiles)
      if (house && (hsh >>> 13) % 2 === 0 && area > 40) {
        const k = (hsh >>> 15) % pts.length, [px, pz] = pts[k], t = 0.45 + ((hsh >>> 17) % 20) / 100;
        const hx = cx + (px - cx) * t, hz = cz + (pz - cz) * t, w = 0.35, yb = top + rh * (1 - t) - 0.4, yt = top + rh + 0.7;
        const Wc = B[wi], C = [[hx - w, hz - w], [hx + w, hz - w], [hx + w, hz + w], [hx - w, hz + w]];
        for (let e = 0; e < 4; e++) {
          const [x1, z1] = C[e], [x2, z2] = C[(e + 1) % 4];
          Wc.pos.push(x1, yb, z1, x2, yt, z2, x2, yb, z2, x1, yb, z1, x1, yt, z1, x2, yt, z2);
          Wc.uv.push(0.02, 0.98, 0.2, 0.75, 0.2, 0.98, 0.02, 0.98, 0.02, 0.75, 0.2, 0.75); Wc.h.push(99, 99, 99, 99, 99, 99);
        }
        const yc = yt + 0.12, c = w + 0.1;
        R.pos.push(hx - c, yc, hz - c, hx + c, yc, hz + c, hx + c, yc, hz - c, hx - c, yc, hz - c, hx - c, yc, hz + c, hx + c, yc, hz + c);
        R.uv.push(0, 0, 0.4, 0.4, 0.4, 0, 0, 0, 0, 0.4, 0.4, 0.4); R.h.push(99, 99, 99, 99, 99, 99);
      }
    } else {
      const F = B[FLAT];
      const tri = THREE.ShapeUtils.triangulateShape(pts.map(([x, z]) => new THREE.Vector2(x, z)), []);
      if (tri.length) for (const [a, bb, cc] of tri) for (const k of [a, bb, cc]) { F.pos.push(pts[k][0], top, pts[k][1]); F.uv.push(pts[k][0] / 6, pts[k][1] / 6); F.h.push(99); }
      else for (let i = 0; i < pts.length; i++) { const p1 = pts[i], p2 = pts[(i + 1) % pts.length]; F.pos.push(cx, top, cz, p2[0], top, p2[1], p1[0], top, p1[1]); F.uv.push(cx / 6, cz / 6, p2[0] / 6, p2[1] / 6, p1[0] / 6, p1[1] / 6); F.h.push(99, 99, 99); }   // emprise tordue : toit en éventail
    }
  }
  const pos = [], uv = [], hh = [], g = new THREE.BufferGeometry();
  let start = 0;
  B.forEach((buf, m) => {
    if (!buf.pos.length) return;
    ensure(m);
    for (const v of buf.pos) pos.push(v); for (const v of buf.uv) uv.push(v); for (const v of buf.h) hh.push(v);
    const n = buf.pos.length / 3; g.addGroup(start, n, m); start += n;
  });
  if (!pos.length) return null;
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aH', new THREE.Float32BufferAttribute(hh, 1));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}
