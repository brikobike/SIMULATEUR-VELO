// « Plans de bâtiment » écrits par Claude dans le convertisseur (champ "plans" du pack), d'après les photos de
// l'utilisateur, la vue aérienne et l'emprise. Format purement déclaratif (aucun code n'est exécuté) :
//   { name, lat, lon, cap, y0?, ring?: [[lon, lat]…], parts: [ … ] }
// Repère du plan : origine = (lat, lon) au niveau du sol le plus bas sous l'emprise ; x = le long de la façade
// principale (vers la droite quand on la regarde), y = haut, z = vers l'avant (la façade principale regarde le cap
// « cap », en degrés depuis le nord, sens horaire). Toutes les longueurs en mètres, les angles en degrés.
// Pièces (t = type) — mêmes règles que simvelo/plans.py (rendu d'aperçu du convertisseur) :
//   box    x y z w h d [ry]                     pavé : centre (x, z), bas à y, tailles w (x) h (y) d (z)
//   roof   x y z w d rise style [ry] [ov] [wall] toit posé à la hauteur y (égout) sur w × d :
//            style gable (faîtage selon x), gablez (faîtage selon z), hip (4 pans), shed (monte vers -z),
//            flat (dalle), ov = débord, wall = couleur des pignons (triangles sous le toit)
//   cyl    x y z r h                            cylindre (pilier, cheminée ronde, citerne)
//   win    x y z w h [ry] [n] [gap]             rangée de n fenêtres w × h sur une façade (vitrage sombre)
//   rail   x1 z1 x2 z2 y h                      garde-corps (main courante + barreaux)
//   awning x y z w depth drop [ry] c2 [text] [fg]  store rayé (couleurs c et c2) accroché à y devant z
//   sign   x y z w h text [ry] [bg] [fg]        panneau / enseigne avec texte (face vers +z après rotation)
// Chaque pièce : c = couleur "#rrggbb", m = matière (plaster, stone, wood, tile, metal, glass, slate, concrete).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const D2R = Math.PI / 180;
const num = (v, d = 0, lo = -200, hi = 200) => { v = +v; return Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d; };
const col = (c, d = '#cccccc') => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : d);
const MATS = ['plaster', 'stone', 'wood', 'tile', 'metal', 'glass', 'slate', 'concrete'];
const ROUGH = { plaster: 0.9, stone: 0.95, wood: 0.85, tile: 0.8, metal: 0.45, glass: 0.12, slate: 0.7, concrete: 0.95 };

// repère du plan → monde (x = est, z = sud) : la façade (local +z) regarde le cap
export function planFrame(p, route) {
  const kx = Math.cos(route.lat0 * D2R) * 111320, kz = 110540, b = num(p.cap, 180, -720, 720) * D2R;
  return { cx: (p.lon - route.lon0) * kx, cz: -(p.lat - route.lat0) * kz, ux: -Math.cos(b), uz: -Math.sin(b), kx, kz };
}
export function planRadius(p) {
  let r = 4;
  for (const q of p.parts || []) {
    const x = Math.abs(num(q.x)) + num(q.w, 0, 0) / 2 + num(q.depth, 0, 0), z = Math.abs(num(q.z)) + num(q.d, 0, 0) / 2 + num(q.depth, 0, 0);
    r = Math.max(r, Math.hypot(x, z), Math.hypot(num(q.x1), num(q.z1)), Math.hypot(num(q.x2), num(q.z2)));
  }
  return Math.min(r, 80);
}
export function cleanPlans(list) {
  if (!Array.isArray(list)) return [];
  return list.filter(p => p && Number.isFinite(+p.lat) && Number.isFinite(+p.lon) && Array.isArray(p.parts)).slice(0, 200)
    .map(p => ({ ...p, lat: +p.lat, lon: +p.lon, parts: p.parts.filter(q => q && typeof q.t === 'string').slice(0, 1500) }));
}

function textTex(text, bg, fg, stripes) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = stripes ? 256 : 256;
  const g = c.getContext('2d');
  if (stripes) { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? stripes[1] : stripes[0]; g.fillRect(i * 64, 0, 64, 256); } }
  else { g.fillStyle = bg; g.fillRect(0, 0, 1024, 256); }
  if (text) {
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
    let s = 150; g.font = `bold ${s}px Arial, sans-serif`;
    while (s > 20 && g.measureText(text).width > 960) { s -= 8; g.font = `bold ${s}px Arial, sans-serif`; }
    if (stripes) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, 128 - s * 0.6, 1024, s * 1.2); g.fillStyle = fg; }
    g.fillText(String(text).slice(0, 60), 512, 132);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// géométries d'un plan, en repère local (y = 0 au sol) : liste de { geo, key, mat }
export function planGeometries(p) {
  const out = [];
  const add = (geo, q, extra) => {
    const m = MATS.includes(q.m) ? q.m : 'plaster', c = col(q.c);
    out.push({ geo, key: extra?.key || m + c, m, c, tex: extra?.tex });
  };
  const place = (g, q, x, y, z) => { g.rotateY(num(q.ry, 0, -720, 720) * D2R); g.translate(x, y, z); return g; };
  for (const q of p.parts || []) {
    const x = num(q.x), y = num(q.y, 0, -30, 200), z = num(q.z);
    switch (q.t) {
      case 'box': {
        const w = num(q.w, 1, 0.02, 160), h = num(q.h, 1, 0.02, 200), d = num(q.d, 1, 0.02, 160);
        const g = new THREE.BoxGeometry(w, h, d); g.translate(0, h / 2, 0); add(place(g, q, x, y, z), q); break;
      }
      case 'cyl': {
        const r = num(q.r, 0.3, 0.02, 30), h = num(q.h, 1, 0.02, 200);
        const g = new THREE.CylinderGeometry(r, r, h, 12); g.translate(x, y + h / 2, z); add(g, q); break;
      }
      case 'roof': {
        const w = num(q.w, 4, 0.2, 160), d = num(q.d, 4, 0.2, 160), ov = num(q.ov, 0.4, 0, 3), rise = num(q.rise, 2, 0, 40);
        const style = ['gable', 'gablez', 'hip', 'shed', 'flat'].includes(q.style) ? q.style : 'gable';
        const W = w / 2 + ov, Dd = d / 2 + ov, w2 = w / 2, d2 = d / 2;
        const tri = [], wall = [];
        const T = (arr, ...pts) => { for (const v of pts) arr.push(...v); };
        const th = 0.18;
        if (style === 'flat') { const g = new THREE.BoxGeometry(w + 2 * ov, Math.max(0.15, rise || 0.3), d + 2 * ov); g.translate(0, Math.max(0.15, rise || 0.3) / 2, 0); add(place(g, q, x, y, z), q); break; }
        if (style === 'gable' || style === 'gablez') {
          // faîtage selon x (gable) ou z (gablez) : deux pans + deux pignons
          const alongX = style === 'gable';
          const P = (a, h, b) => (alongX ? [a, h, b] : [b, h, a]);
          const A = alongX ? W : Dd, B = alongX ? Dd : W, a2 = alongX ? w2 : d2, b2 = alongX ? d2 : w2;
          const r = rise * (B / b2);   // le pan continue sur le débord
          T(tri, P(-A, rise - r, B), P(A, rise - r, B), P(A, rise, 0), P(-A, rise - r, B), P(A, rise, 0), P(-A, rise, 0));
          T(tri, P(A, rise - r, -B), P(-A, rise - r, -B), P(-A, rise, 0), P(A, rise - r, -B), P(-A, rise, 0), P(A, rise, 0));
          T(wall, P(a2, 0, b2), P(a2, 0, -b2), P(a2, rise, 0), P(-a2, 0, -b2), P(-a2, 0, b2), P(-a2, rise, 0));
        } else if (style === 'hip') {
          const L = Math.max(0, W - Dd);   // faîtage le long de x
          const rr = rise * (Dd / d2);
          T(tri, [-W, rise - rr, Dd], [W, rise - rr, Dd], [L, rise, 0], [-W, rise - rr, Dd], [L, rise, 0], [-L, rise, 0]);
          T(tri, [W, rise - rr, -Dd], [-W, rise - rr, -Dd], [-L, rise, 0], [W, rise - rr, -Dd], [-L, rise, 0], [L, rise, 0]);
          T(tri, [W, rise - rr, Dd], [W, rise - rr, -Dd], [L, rise, 0], [-W, rise - rr, -Dd], [-W, rise - rr, Dd], [-L, rise, 0]);
        } else {   // shed : bas à l'avant (+z), haut à l'arrière (-z)
          const s = rise / d, lo = -ov * s, hi = rise + ov * s;
          T(tri, [-W, lo, Dd], [W, lo, Dd], [W, hi, -Dd], [-W, lo, Dd], [W, hi, -Dd], [-W, hi, -Dd]);
          T(wall, [w2, 0, d2], [w2, 0, -d2], [w2, rise, -d2], [-w2, 0, -d2], [-w2, 0, d2], [-w2, rise, -d2], [-w2, 0, -d2], [w2, 0, -d2], [w2, rise, -d2], [-w2, 0, -d2], [w2, rise, -d2], [-w2, rise, -d2]);
        }
        const mk = (arr) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3)); g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array(arr.length / 3 * 2).fill(0), 2)); return g; };
        const rg = mk(tri); add(place(rg, q, x, y, z), q, { key: 'roof' + (MATS.includes(q.m) ? q.m : 'tile') + col(q.c), double: true });
        out[out.length - 1].double = true; out[out.length - 1].m = MATS.includes(q.m) ? q.m : 'tile';
        // épaisseur visible : sous-face un peu plus bas
        const under = tri.slice(); for (let i = 1; i < under.length; i += 3) under[i] -= th;
        const ug = mk(under); add(place(ug, q, x, y, z), { c: '#6b6157', m: 'wood' });
        out[out.length - 1].double = true;
        if (wall.length) { const wg = mk(wall); add(place(wg, q, x, y, z), { c: col(q.wall, '#e8e2d6'), m: 'plaster' }); out[out.length - 1].double = true; }
        break;
      }
      case 'win': {
        const n = Math.round(num(q.n, 1, 1, 60)), w = num(q.w, 1, 0.2, 20), h = num(q.h, 1.3, 0.2, 20), gap = num(q.gap, w, 0, 40);
        for (let k = 0; k < n; k++) {
          const g = new THREE.BoxGeometry(w, h, 0.12); g.translate((k - (n - 1) / 2) * (w + gap), h / 2, 0);
          add(place(g, q, x, y, z), { c: col(q.c, '#2a3138'), m: 'glass' });
        }
        break;
      }
      case 'rail': {
        const x1 = num(q.x1), z1 = num(q.z1), x2 = num(q.x2), z2 = num(q.z2), h = num(q.h, 1, 0.3, 3), L = Math.hypot(x2 - x1, z2 - z1);
        if (L < 0.1) break;
        const ry = Math.atan2(-(z2 - z1), x2 - x1), qq = { c: col(q.c, '#1a1a1a'), m: MATS.includes(q.m) ? q.m : 'metal' };
        const bar = (bx, by, bw, bh) => { const g = new THREE.BoxGeometry(bw, bh, 0.05); g.translate(bx, by + bh / 2, 0); g.rotateY(ry); g.translate((x1 + x2) / 2, y, (z1 + z2) / 2); add(g, qq); };
        bar(0, h - 0.06, L, 0.06); bar(0, 0.1, L, 0.05);
        const nb = Math.min(200, Math.floor(L / 0.3));
        for (let k = 0; k <= nb; k++) bar(-L / 2 + k * L / Math.max(1, nb), 0, 0.035, h);
        break;
      }
      case 'awning': {
        const w = num(q.w, 4, 0.3, 80), dep = num(q.depth, 1.5, 0.2, 8), drop = num(q.drop, 0.6, 0, 4), c1 = col(q.c, '#c8202a'), c2 = col(q.c2, '#f4f1ea');
        const g = new THREE.BoxGeometry(w, 0.04, Math.hypot(dep, drop)); g.rotateX(Math.atan2(drop, dep)); g.translate(0, -drop / 2, dep / 2);
        const key = 'awn' + c1 + c2 + (q.text || '') + col(q.fg, '#222222');
        add(place(g, q, x, y, z), q, { key, tex: () => textTex('', null, null, [c1, c2]) }); out[out.length - 1].double = true;
        const v = new THREE.PlaneGeometry(w, 0.45); v.translate(0, -drop - 0.22, dep + 0.01);
        add(place(v, q, x, y, z), q, { key: key + 'v', tex: () => textTex(q.text ? String(q.text) : '', null, col(q.fg, '#222222'), [c1, c2]) });
        out[out.length - 1].double = true;
        break;
      }
      case 'sign': {
        const w = num(q.w, 2, 0.2, 40), h = num(q.h, 0.6, 0.1, 10), bg = col(q.bg, '#efe6d2'), fg = col(q.fg, '#2a2a2a'), text = String(q.text || '').slice(0, 60);
        const g = new THREE.BoxGeometry(w, h, 0.06); g.translate(0, h / 2, 0.03);
        add(place(g, q, x, y, z), q, { key: 'sign' + bg + fg + text, tex: () => textTex(text, bg, fg) });
        break;
      }
    }
  }
  return out;
}

const texCache = new Map();
function material(e) {
  const k = e.key + (e.double ? 'd' : '');
  if (texCache.has(k)) return texCache.get(k);
  const o = { color: e.tex ? 0xffffff : new THREE.Color(e.c), roughness: ROUGH[e.m] ?? 0.85, metalness: e.m === 'metal' ? 0.5 : e.m === 'glass' ? 0.3 : 0 };
  if (e.tex) o.map = e.tex();
  if (e.double) o.side = THREE.DoubleSide;
  const m = new THREE.MeshStandardMaterial(o); texCache.set(k, m); return m;
}

// tous les plans du pack, fusionnés par matière, posés sur le terrain (un maillage)
export function buildPlans(plans, route, terrain, shadows) {
  const groups = new Map(); let count = 0;
  for (const p of cleanPlans(plans)) {
    const F = planFrame(p, route);
    let near = Infinity;
    for (let i = 0; i < route.n; i += 4) near = Math.min(near, Math.hypot(route.x[i] - F.cx, route.z[i] - F.cz));
    if (near > 3000) continue;
    // sol : hauteur du terrain au centre de l'emprise (les socles du plan descendent sous le sol si la pente l'exige)
    let y0 = terrain.sample(F.cx, F.cz).h;
    y0 += num(p.y0, 0, -20, 20);
    const rot = -Math.atan2(F.uz, F.ux);
    for (const e of planGeometries(p)) {
      let g = e.geo.index ? e.geo.toNonIndexed() : e.geo;
      for (const a of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(a)) g.deleteAttribute(a);
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.rotateY(rot); g.translate(F.cx, y0, F.cz);
      const k = e.key + (e.double ? 'd' : '');
      if (!groups.has(k)) groups.set(k, { mat: material(e), geos: [] });
      groups.get(k).geos.push(g);
    }
    count++;
  }
  if (!groups.size) return null;
  const geos = [], mats = [];
  for (const { mat, geos: gs } of groups.values()) { geos.push(mergeGeometries(gs)); mats.push(mat); }
  const mesh = new THREE.Mesh(mergeGeometries(geos, true), mats);
  mesh.castShadow = shadows; mesh.receiveShadow = true; mesh.userData.count = count;
  return mesh;
}
// cercles [x, z, r] où les bâtiments génériques BD TOPO sont retirés (le plan les remplace)
export function planMask(plans, route) {
  return cleanPlans(plans).map(p => { const F = planFrame(p, route); return [F.cx, F.cz, planRadius(p) + 2]; });
}
