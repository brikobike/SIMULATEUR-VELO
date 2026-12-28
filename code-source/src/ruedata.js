// Vie des villes et villages traversés (12.76, Patrick : « quelques devantures de magasins et de terrasses de café aux endroits
// réels, mettre également les cimetières à leur place et indiquer les points d'eau réels sur le parcours »).
// Cherchés à l'ouverture du parcours, même converti il y a longtemps : commerces, terrasses et eau potable dans OpenStreetMap ;
// cimetières et fontaines aussi dans l'IGN BD TOPO en France. Ne dépend ni du moteur 3D ni de la page (essais dans node).
import { Trace, wfs, overpass, chain, thin, inFrance, KZ } from './region.js';
export const RUE_V = 1;
const SHOP_D = 60, CEM_D = 350, EAU_D = 120;     // m autour de la route

// genre de devanture : dessin et couleurs dans rue.js
const SHOP = { bakery: 'pain', pastry: 'pain', confectionery: 'pain', chocolate: 'pain', butcher: 'boucher', cheese: 'epicerie', deli: 'epicerie', seafood: 'epicerie', convenience: 'epicerie', supermarket: 'epicerie',
  greengrocer: 'epicerie', farm: 'epicerie', wine: 'epicerie', alcohol: 'epicerie', beverages: 'epicerie', tobacco: 'tabac', newsagent: 'tabac', kiosk: 'tabac', florist: 'fleurs', garden_centre: 'fleurs', bicycle: 'velo',
  hairdresser: 'coiffeur', beauty: 'coiffeur', cosmetics: 'coiffeur', books: 'livres', stationery: 'livres', gift: 'livres', toys: 'livres', art: 'livres' };
const AMEN = { cafe: 'cafe', bar: 'cafe', pub: 'cafe', restaurant: 'resto', fast_food: 'resto', ice_cream: 'resto', pharmacy: 'pharmacie', bank: 'banque', post_office: 'banque' };
const NOT = /^(vacant|no|car|car_repair|car_parts|tyres|motorcycle|trade|storage_rental|funeral_directors|boat|caravan|gas|fuel|agrarian|vending_machine|doityourself|hardware|industrial|wholesale|yes)$/;
export function shopKind(t) {
  if (AMEN[t.amenity]) return AMEN[t.amenity];
  const s = (t.shop || '').split(';')[0]; return !s || NOT.test(s) ? null : SHOP[s] || 'boutique';
}
// 2 : eau potable confirmée ; 1 : fontaine, potable ou non on ne sait pas ; 0 : rien à indiquer
export function waterKind(t) {
  if (/^(no|untreated|conditional)$/.test(t.drinking_water || '') || t['drinking_water:legal'] === 'no' || /^(private|no|customers)$/.test(t.access || '') || t.disused === 'yes') return 0;
  if (t.amenity === 'drinking_water' || t.drinking_water === 'yes' || t.man_made === 'drinking_fountain') return 2;
  return t.amenity === 'fountain' && !/^(splash_pad|decorative)$/.test(t.fountain || '') ? 1 : 0;
}
const enc = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { const i = Math.round(a * 4), j = Math.round(b * 4); o.push(i - x, j - z); x = i; z = j; } return o; };
const mid = (p) => [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length];
const inside = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
// sorte de tombes : 0 stèles sans croix (juif, musulman…), 1 avec croix, 2 militaire (rangées de croix blanches), 3 religion inconnue
const cemKind = (t) => /military|war/.test((t.cemetery || '') + (t.historic || '') + (t.military || '')) ? (/^(jewish|muslim)$/.test(t.religion || '') ? 0 : 2) : t.religion === 'christian' ? 1 : t.religion && t.religion !== 'multifaith' ? 0 : 3;

async function osm(T) {
  const line = thin(T.p, 15), S = [], C = [], W = [], seen = new Set(), step = 220;
  for (let i = 0; i < line.length - 1; i += step) {
    const P = line.slice(i, i + step + 1).map(([x, z]) => (T.la0 - z / KZ).toFixed(5) + ',' + (T.lo0 + x / T.kx).toFixed(5)).join(','), A = (r) => `(around:${r},${P})`;
    const q = `[out:json][timeout:50];(nwr["shop"]${A(SHOP_D + 15)};nwr["amenity"~"^(cafe|bar|pub|restaurant|fast_food|ice_cream|pharmacy|bank|post_office)$"]${A(SHOP_D + 15)};`
      + `nwr["amenity"~"^(drinking_water|fountain)$"]${A(EAU_D + 15)};node["drinking_water"="yes"]${A(EAU_D + 15)};node["man_made"="drinking_fountain"]${A(EAU_D + 15)};);out tags center;`
      + `(way["landuse"="cemetery"]${A(CEM_D)};way["amenity"="grave_yard"]${A(CEM_D)};relation["landuse"="cemetery"]${A(CEM_D)};);out tags geom;`;
    for (const e of await overpass(q)) {
      if (seen.has(e.type + e.id)) continue; seen.add(e.type + e.id); const t = e.tags || {};
      if (t.landuse === 'cemetery' || t.amenity === 'grave_yard') {
        const G = (m) => m.geometry.filter(Boolean).map(g => [g.lon, g.lat]);
        const R = e.type === 'relation' ? chain((e.members || []).filter(m => m.type === 'way' && m.role !== 'inner' && m.geometry).map(G), true) : e.geometry ? [G(e)] : [];
        for (const r of R) if (r.length > 3) C.push({ k: cemKind(t), r: r.map(p => T.xz(p[1], p[0])) });
        continue;
      }
      const la = e.lat ?? e.center?.lat, lo = e.lon ?? e.center?.lon; if (la == null) continue;
      const k = shopKind(t), w = waterKind(t), xz = T.xz(la, lo);
      if (k && T.dist(la, lo, SHOP_D) < SHOP_D) S.push([Math.round(xz[0] * 10), Math.round(xz[1] * 10), k, (t.name || '').slice(0, 40), (k === 'cafe' || k === 'resto') && t.outdoor_seating !== 'no' && (k === 'cafe' || t.outdoor_seating || t.amenity === 'restaurant') ? 1 : 0]);
      else if (w && T.dist(la, lo, EAU_D) < EAU_D) W.push([Math.round(xz[0] * 10), Math.round(xz[1] * 10), w, (t.name || '').slice(0, 40)]);
    }
  }
  return { S, C, W };
}
async function ign(T) {
  const [cem, eau] = await Promise.all([wfs('cimetiere', '', T.boxes(CEM_D, 6000), 'geometrie', 'nature'), wfs('detail_hydrographique', "nature = 'Fontaine'", T.boxes(EAU_D, 4000), 'geometrie', 'nature,toponyme')]);
  const C = [], W = [];
  for (const f of cem) for (const p of f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates) C.push({ k: /^Militaire/.test(f.properties.nature || '') ? 2 : /Isra|Musul/.test(f.properties.nature || '') ? 0 : 1, r: p[0].map(q => T.xz(q[1], q[0])) });
  for (const f of eau) { const c = f.geometry.type === 'Point' ? f.geometry.coordinates : f.geometry.coordinates[0]; if (T.dist(c[1], c[0], EAU_D) < EAU_D) { const p = T.xz(c[1], c[0]); W.push([Math.round(p[0] * 10), Math.round(p[1] * 10), 1, (f.properties.toponyme || '').slice(0, 40)]); } }
  return { C, W };
}

// pts : [[lat, lon, …]…]. Rend { v, ok, la0, lo0, S: [[x, z, genre, nom, terrasse]…], C: [[sorte, contour…]…], W: [[x, z, 2 potable / 1 fontaine, nom]…] }
// x, z en décimètres ; contours en quarts de mètre, différences successives
export async function fetchRue(pts, { log = () => {} } = {}) {
  const T = new Trace(pts), fr = pts.some((p, i) => i % 50 === 0 && inFrance(p[0], p[1])); let ok = true;
  const [o, g] = await Promise.all([osm(T).catch(e => { ok = false; log('OpenStreetMap : ' + (e?.message || e)); return null; }), fr ? ign(T).catch(e => { ok = false; log('IGN : ' + (e?.message || e)); return null; }) : null]);
  if (!o && !g) return null;
  // le même cimetière ou la même fontaine dans les deux sources : l'emprise IGN et l'eau OpenStreetMap (la seule à dire « potable »)
  const C = (g?.C || []).slice(); for (const c of o?.C || []) { const m = mid(c.r); if (!C.some(q => { const n = mid(q.r); return Math.hypot(m[0] - n[0], m[1] - n[1]) < 40 || inside(q.r, m[0], m[1]) || inside(c.r, n[0], n[1]); })) C.push(c); }
  const W = []; for (const w of [...(o?.W || []), ...(g?.W || [])].sort((a, b) => b[2] - a[2])) if (!W.some(q => Math.hypot(q[0] - w[0], q[1] - w[1]) < 250)) W.push(w);
  return { v: RUE_V, ok, la0: T.la0, lo0: T.lo0, S: o?.S || [], C: C.map(c => [c.k, ...enc(thin(c.r, 0.4))]), W };
}
