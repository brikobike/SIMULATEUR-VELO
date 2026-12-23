// Le vélodrome de Saint-Quentin-en-Yvelines en 3D. Piste : mesures publiées (piste-physique.js). Salle : emprise IGN (ellipse) et
// photo de l'intérieur du 1er février 2014 (Wikimedia Commons) : sièges rouges, balcon, charpente métallique, centre 3 m plus bas
// entouré de verre, deux écrans suspendus. Les hauteurs de la salle et le nombre de rangs sont estimés d'après cette photo.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { construirePublic } from './velodrome-public.js';
import { NOIRE, ROUGE } from './piste-physique.js';

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const toile = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; };
const texture = (c, aniso, rep = true) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if (rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

// lames de pin de 4 cm posées dans le sens de la marche (motif : 4 m de long, 1 m de large)
function boisTex(aniso) {
  return texture(toile(1024, 1024, (g, W, H) => {
    const n = 25, h = H / n;
    for (let i = 0; i < n; i++) {
      let x = -rnd() * W * 0.6;
      while (x < W) {
        const l = W * (0.45 + rnd() * 0.5), k = rnd();
        g.fillStyle = `hsl(${32 + k * 5},${46 + rnd() * 10}%,${66 + (rnd() - 0.5) * 8}%)`; g.fillRect(x, i * h, l, h);
        g.globalAlpha = 0.10; g.strokeStyle = '#7a4a1e'; g.lineWidth = 1;
        for (let v = 0; v < 4; v++) { const y = (i + rnd()) * h; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + l * 0.3, y + rnd() * 5 - 2.5, x + l * 0.7, y + rnd() * 5 - 2.5, x + l, y); g.stroke(); }
        g.globalAlpha = 0.45; g.fillStyle = '#6b4520'; g.fillRect(x + l - 1, i * h, 1.5, h); g.globalAlpha = 1;
        x += l;
      }
      g.globalAlpha = 0.4; g.fillStyle = '#6b4520'; g.fillRect(0, i * h, W, 1.2); g.globalAlpha = 1;
    }
  }), aniso);
}
// bandeau bas et noir autour de la piste, comme sur place
function panneauxTex(aniso) {
  const P = ['BRIKO-RIDE ULTRA', 'www.briko-bike.com'];
  return texture(toile(1024, 64, (g, W, H) => { g.fillStyle = '#16181b'; g.fillRect(0, 0, W, H); P.forEach((t, i) => { const w = W / 2; g.fillStyle = i ? '#f1f2f3' : '#f4d35e'; g.font = '700 38px "Segoe UI",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, (i + 0.5) * w, H / 2 + 2, w - 60); }); }), aniso);
}
const salle = (w, h, f, aniso) => texture(toile(w, h, f), aniso);

export function construireVelodrome(scene, renderer, an, { public: taux = 0.6, leger = false } = {}) {
  const racine = new THREE.Group(); scene.add(racine);
  const aniso = renderer.capabilities.getMaxAnisotropy(), L = an.L, W = an.largeur, P = {};
  scene.background = new THREE.Color(0x14181d); scene.fog = null;
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; scene.environmentIntensity = 0.42; pm.dispose();
  const std = (c, r = 0.8, x = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, ...x });
  const ajoute = (geo, mat, { ombre = false } = {}) => { const m = new THREE.Mesh(geo, mat); m.receiveShadow = ombre; racine.add(m); return m; };

  // ruban le long de la piste : f(s, j) = [x, y, z] pour j = 0..nj ; uv(s, j)
  function ruban(s0, s1, pas, nj, f, uv) {
    const n = Math.max(1, Math.round((s1 - s0) / pas)), pos = [], t = [], idx = [];
    for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; for (let j = 0; j <= nj; j++) { pos.push(...f(s, j)); t.push(...(uv ? uv(s, j) : [0, 0])); } }
    for (let i = 0; i < n; i++) for (let j = 0; j < nj; j++) { const a = i * (nj + 1) + j, b = a + nj + 1; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  const xyz = (s, d, haut = 0) => { an.point(s, d, P); const c = Math.cos(P.b), si = d >= 0 ? Math.sin(P.b) : 0; return [P.x - P.nx * si * haut, P.y + (d >= 0 ? c : 1) * haut, P.z - P.nz * si * haut]; };
  // point à la hauteur y, à « o » mètres du bord extérieur de la piste (à plat)
  const dehors = (s, o, y) => { an.point(s, W, P); return [P.x + P.nx * o, y, P.z + P.nz * o]; };
  const hautPiste = (s) => W * Math.sin(an.inclinaison(s));

  // ---- piste ----
  const PAS = leger ? 1 : 0.5;
  ajoute(ruban(0, L, PAS, 10, (s, j) => xyz(s, W * j / 10), (s, j) => [s / L * 62, W * j / 10]), std(0xffffff, 0.42, { map: boisTex(aniso) }), { ombre: true });
  const peint = (c, r = 0.5) => std(c, r, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  const M = { noir: peint(0x15171a), rouge: peint(0xc81f2d), bleu: peint(0x1c55b8), blanc: peint(0xf6f6f2) };
  const ligne = (d0, d1, m, s0 = 0, s1 = L) => ajoute(ruban(s0, s1, Math.min(PAS, s1 - s0), 1, (s, j) => xyz(s, j ? d1 : d0, 0.004)), m, { ombre: true });
  ligne(NOIRE, NOIRE + 0.05, M.noir); ligne(ROUGE, ROUGE + 0.05, M.rouge); ligne(an.bleue, an.bleue + 0.05, M.bleu);
  const travers = (s, l, d0, d1, m, h = 0.006) => ajoute(ruban(s - l / 2, s + l / 2, l, 12, (q, j) => xyz(q, d0 + (d1 - d0) * j / 12, h)), m, { ombre: true });
  travers(an.arrivee, 0.72, 0, W, M.blanc); travers(an.arrivee, 0.04, 0, W, M.noir, 0.009);   // arrivée : trait noir sur bande blanche
  travers(an.ligne200, 0.05, 0, W, M.blanc);                                                    // ligne des 200 m
  for (const s of an.poursuite) travers(s, 0.05, 0, W / 2, M.rouge);                            // lignes de poursuite
  // ---- côte d'azur, zone de sécurité, centre ----
  ajoute(ruban(0, L, PAS, 1, (s, j) => xyz(s, j ? 0 : -0.8)), std(0x5fb2dc, 0.55), { ombre: true });
  ajoute(ruban(0, L, PAS, 1, (s, j) => xyz(s, j ? -0.8 : -4)), std(0x8f9699, 0.6), { ombre: true });
  // centre de piste : 3 m plus bas que la piste, béton sombre et ciré ; garde-corps en verre à main courante en bois
  const FOND = -3, pan = panneauxTex(aniso), panM = new THREE.MeshStandardMaterial({ map: pan, roughness: 0.6 });
  { const sh = new THREE.Shape(); for (let i = 0; i <= 200; i++) { const p = xyz(i / 200 * L, -6.4); i ? sh.lineTo(p[0], -p[2]) : sh.moveTo(p[0], -p[2]); }
    const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, FOND, 0); { const q = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < q.count; i++) u.setXY(i, q.getX(i) / 14, q.getZ(i) / 14); }
    const bt = salle(512, 512, (c, W, H) => { c.fillStyle = '#5b6064'; c.fillRect(0, 0, W, H); for (let k = 0; k < 160; k++) { const x0 = rnd() * W, y0 = rnd() * H, r = 20 + rnd() * 70, v = rnd() < 0.5 ? '20,22,25' : '150,155,160'; for (const x of [x0 - W, x0, x0 + W]) for (const y of [y0 - H, y0, y0 + H]) { const f = c.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, `rgba(${v},.035)`); f.addColorStop(1, `rgba(${v},0)`); c.fillStyle = f; c.fillRect(x - r, y - r, r * 2, r * 2); } } c.fillStyle = 'rgba(20,22,25,.5)'; for (let k = 0; k < 4; k++) { c.fillRect(k * W / 4, 0, 1.5, H); c.fillRect(0, k * H / 4, W, 1.5); } }, aniso);
    ajoute(g, std(0xffffff, 0.32, { map: bt })); }
  { // sous la dalle : locaux vitrés et sombres
    const t = salle(512, 128, (c, W, H) => { c.fillStyle = '#17191c'; c.fillRect(0, 0, W, H); for (let k = 0; k < 8; k++) { c.fillStyle = k % 4 === 1 ? '#c9c2a8' : k % 4 === 3 ? '#2d3a42' : '#24282c'; c.fillRect(k * 64 + 5, 26, 54, 102); } }, aniso);
    ajoute(ruban(0, L, 1, 1, (s, j) => { const p = xyz(s, -6.4); p[1] = j ? -0.3 : FOND; return p; }, (s, j) => [s / L * 14, j]), std(0xffffff, 0.6, { map: t, side: THREE.DoubleSide }));
    ajoute(ruban(0, L, 1, 2, (s, j) => { const p = xyz(s, j === 2 ? -6.4 : -4); p[1] = j ? -0.3 : 0; return p; }), std(0xb8bcbf, 0.8, { side: THREE.DoubleSide })); }
  ajoute(ruban(0, L, 1, 1, (s, j) => { const p = xyz(s, -4); p[1] = j ? 1.05 : 0; return p; }), new THREE.MeshStandardMaterial({ color: 0xa8cfc6, roughness: 0.08, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false })).renderOrder = 2;
  ajoute(ruban(0, L, 1, 4, (s, j) => { const a = j / 4 * Math.PI * 2, p = xyz(s, -4 + Math.cos(a) * 0.04); p[1] = 1.08 + Math.sin(a) * 0.035; return p; }), std(0xc08a4e, 0.5, { side: THREE.DoubleSide }));

  // ---- bandeau en haut de la piste ----
  ajoute(ruban(0, L, PAS, 1, (s, j) => dehors(s, 0.03, hautPiste(s) + (j ? 0.85 : 0)), (s, j) => [1 - s / L * 21, j]), panM);
  ajoute(ruban(0, L, 1, 1, (s, j) => dehors(s, 0.1, hautPiste(s) + (j ? 0.85 : 0))).scale(1, 1, 1), std(0x2a2d31, 0.8, { side: THREE.BackSide }));
  ajoute(ruban(0, L, PAS, 4, (s, j) => { const a = j / 4 * Math.PI * 2; return dehors(s, 0.06 + Math.cos(a) * 0.035, hautPiste(s) + 0.89 + Math.sin(a) * 0.035); }), std(0xc9ced2, 0.3, { metalness: 0.6, side: THREE.DoubleSide }));

  // ---- salle : ellipse de 138 × 99 m hors tout (emprise IGN BD TOPO), toit plat ----
  const EX = 47.5, EZ = 66.5, TOIT = 16;
  const oMur = (s) => { an.point(s, W, P); const a = (P.nx / EX) ** 2 + (P.nz / EZ) ** 2, b = P.x * P.nx / EX ** 2 + P.z * P.nz / EZ ** 2, c = (P.x / EX) ** 2 + (P.z / EZ) ** 2 - 1; return (-b + Math.sqrt(b * b - a * c)) / a; };
  // ---- tribune basse : 13 rangs de niveau, coupés là où le virage monte plus haut (4 rangs restent) ----
  const RANGS = 13, H = 0.42, PROF = 0.85, Y0 = 2.1, HAUT = Y0 + (RANGS - 1) * H, beton = std(0x8d9195, 0.9, { side: THREE.DoubleSide });
  const niveau = (s, i) => Math.max(Y0 + i * H, hautPiste(s) + 0.2), recul = (s, y) => 0.9 + (y - hautPiste(s) - 0.2) / H * PROF, PG = leger ? 2.5 : 1.25;
  for (let i = 0; i < RANGS; i++) ajoute(ruban(0, L, PG, 2, (s, j) => { const y = niveau(s, i), o = recul(s, y); return j === 0 ? dehors(s, o, i ? niveau(s, i - 1) : y - H) : dehors(s, o + (j - 1) * PROF, y); }), beton);
  ajoute(ruban(0, L, PG, 1, (s, j) => j ? dehors(s, recul(s, niveau(s, 0)), Math.max(hautPiste(s), niveau(s, 0) - H)) : dehors(s, 0.08, hautPiste(s))), beton);
  // coursive derrière la tribune, mur clair à portes rouges, balcon avec trois rangs au-dessus
  const oCour = (s) => recul(s, HAUT) + PROF, oFond = (s) => Math.min(oCour(s) + 3, oMur(s) - 0.3), BAL = HAUT + 2.75, oBal = (s) => Math.min(oCour(s) + 0.6, oMur(s) - 2.7);
  const balcon = (s) => Math.abs(s - an.L / 4) > 9;   // au bout de la salle, le mur est nu derrière les écrans
  ajoute(ruban(0, L, PG, 1, (s, j) => dehors(s, j ? oFond(s) : oCour(s), HAUT)), beton);
  const murT = salle(512, 256, (c, W, H) => { c.fillStyle = '#d3d0c8'; c.fillRect(0, 0, W, H); c.fillStyle = '#b9b6ae'; for (let x = 0; x < W; x += 64) c.fillRect(x, 0, 2, H); c.fillStyle = '#b5202c'; c.fillRect(214, 58, 84, 198); }, aniso);
  ajoute(ruban(0, L, PG, 1, (s, j) => dehors(s, oFond(s), j ? BAL : HAUT), (s, j) => [s / L * 26, j]), std(0xffffff, 0.9, { map: murT, side: THREE.DoubleSide }));
  ajoute(ruban(0, L, PG, 1, (s, j) => dehors(s, oMur(s), j ? TOIT : HAUT)), std(0xc6c4bd, 0.95, { side: THREE.DoubleSide }));
  const B0 = an.L / 4 + 9, B1 = B0 + L - 18, noir = std(0x1b1d20, 0.6, { side: THREE.DoubleSide });
  ajoute(ruban(B0, B1, PG, 1, (s, j) => dehors(s, j ? oMur(s) : oBal(s), BAL)), beton);
  ajoute(ruban(B0, B1, PG, 1, (s, j) => dehors(s, oBal(s), BAL + (j ? 0.12 : -0.35))), noir);
  for (const y of [0.35, 0.6, 0.85, 1.1]) ajoute(ruban(B0, B1, PG, 1, (s, j) => dehors(s, oBal(s), BAL + y + (j ? 0.03 : 0))), noir);
  for (let i = 1; i < 3; i++) ajoute(ruban(B0, B1, PG, 2, (s, j) => dehors(s, oBal(s) + 0.5 + i * 0.75 + (j === 2 ? 3 : 0), BAL + (j ? i : i - 1) * 0.38)), beton);

  // ---- sièges rouges par blocs, séparés par des escaliers ----
  const sieges = [], pas = 0.56, rang = (y, o, ok, i) => { let reste = rnd() * pas, a = null; for (let q = 0; q <= 2000; q++) { const s = q / 2000 * L; if (!ok(s)) { a = null; continue; } const p = dehors(s, o(s), y); if (a) reste += Math.hypot(p[0] - a[0], p[2] - a[2]); a = p; if (reste < pas) continue; reste %= pas; if (s % 10.42 < 1.05) continue; sieges.push([p[0], y, p[2], Math.atan2(-P.nx, -P.nz), i, s]); } };
  for (let i = 0; i < RANGS; i++) { const y = Y0 + i * H; rang(y, (s) => recul(s, y) + 0.38, (s) => y >= hautPiste(s) + 0.2, i); }
  for (let i = 0; i < 3; i++) rang(BAL + i * 0.38, (s) => oBal(s) + 0.9 + i * 0.75, (s) => balcon(s) && (s % 41.67) > 7, 20 + i);
  const o3 = new THREE.Object3D(), coul = new THREE.Color();
  const instances = (geo, mat, liste, f) => { if (!liste.length) return null; const m = new THREE.InstancedMesh(geo, mat, liste.length); liste.forEach((e, k) => { o3.rotation.set(0, e[3], 0); o3.position.set(e[0], e[1], e[2]); o3.scale.setScalar(1); f?.(e, k); o3.updateMatrix(); m.setMatrixAt(k, o3.matrix); m.setColorAt(k, coul); }); m.frustumCulled = false; racine.add(m); return m; };
  const fusion = (gs) => { const pos = [], nor = []; for (const g0 of gs) { const g = g0.index ? g0.toNonIndexed() : g0; for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.normal.array) nor.push(v); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; };
  const gens = sieges.filter(() => rnd() < taux), debout = [];   // le public est construit plus bas, avec les gens debout au centre

  // ---- escaliers : nez de marche clairs et rampes ; panneaux de sortie ; drapeaux ----
  { const nez = [], rampes = [], barreG = (a, b, e) => { const A = new THREE.Vector3(...a), v = new THREE.Vector3(...b).sub(A), l = v.length(); return new THREE.BoxGeometry(e, l, e).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())).translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); };
    for (let q = 0; q < Math.floor(L / 10.42); q++) { const s = q * 10.42 + 0.52; let bas = null;
      for (let i = 0; i < RANGS; i++) { const y = Y0 + i * H; if (y < hautPiste(s) + 0.2) continue; const o = recul(s, y), p = dehors(s, o + 0.03, y + 0.006); nez.push(new THREE.BoxGeometry(0.95, 0.012, 0.06).rotateY(Math.atan2(P.nx, P.nz)).translate(...p)); bas ||= dehors(s, o + 0.5, y + 0.9); }
      if (bas) { const h = dehors(s, recul(s, HAUT) + 0.5, HAUT + 0.9), n = Math.max(1, Math.round(Math.hypot(h[0] - bas[0], h[2] - bas[2]) / 2)); rampes.push(barreG(bas, h, 0.045)); for (let k = 0; k <= n; k++) { const x = bas.map((v, j) => v + (h[j] - v) * k / n); rampes.push(barreG([x[0], x[1] - 0.9, x[2]], x, 0.035)); } } }
    ajoute(fusion(nez), std(0xf2d46a, 0.6)); ajoute(fusion(rampes), std(0xc4cace, 0.3, { metalness: 0.7 })); }
  { const t = salle(256, 96, (c, w, h) => { c.fillStyle = '#0c7a3e'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = '700 54px "Segoe UI",Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('SORTIE', w / 2, h / 2 + 3); }, 1), m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide }), g = new THREE.PlaneGeometry(0.9, 0.34);
    const pan2 = new THREE.InstancedMesh(g, m, 26), o = new THREE.Object3D(); for (let i = 0; i < 26; i++) { const s = (i + 0.5) * L / 26; o.position.set(...dehors(s, oFond(s) - 0.06, HAUT + 2.45)); o.rotation.y = Math.atan2(-P.nx, -P.nz); o.updateMatrix(); pan2.setMatrixAt(i, o.matrix); } racine.add(pan2); }
  // bandeau lumineux du balcon
  { const c = toile(2048, 64, (g, w, h) => { g.fillStyle = '#071019'; g.fillRect(0, 0, w, h); g.textBaseline = 'middle'; g.font = '700 44px "Segoe UI",Arial,sans-serif'; [['BRIKO-RIDE ULTRA', '#f4d35e'], ['250 m · 43,8°', '#7fc8ff'], ['www.briko-bike.com', '#ffffff'], ['SAINT-QUENTIN-EN-YVELINES', '#7fc8ff']].forEach(([t, k], i) => { g.fillStyle = k; g.textAlign = 'center'; g.fillText(t, (i + 0.5) * w / 4, h / 2 + 2, w / 4 - 40); }); });
    const t = texture(c, aniso), m = ajoute(ruban(B0, B1, PG, 1, (s, j) => dehors(s, oBal(s) - 0.03, BAL + (j ? 0.1 : -0.5)), (s, j) => [-s / 88, j]), new THREE.MeshBasicMaterial({ map: t, toneMapped: false, side: THREE.DoubleSide, color: 0xd8d8d8 })); m.name = 'bandeauLumineux'; P.defile = t; }
  // drapeaux des nations sous la charpente
  { const N = [['v', '#1f3f94', '#fff', '#d5252f'], ['h', '#ae1c28', '#fff', '#21468b'], ['v', '#118a45', '#fff', '#ce2b37'], ['v', '#111', '#f7d13d', '#ed2939'], ['h', '#111', '#d00', '#ffce00'], ['v', '#169b62', '#fff', '#ff883e'], ['h', '#fff', '#dc143c', '#dc143c'], ['h', '#aa151b', '#f1bf00', '#aa151b']];
    const c = toile(1024, 96, (g, w, h) => N.forEach(([k, ...l], i) => l.forEach((q, j) => { g.fillStyle = q; if (k === 'v') g.fillRect(i * 128 + j * 42.67, 0, 43, h); else g.fillRect(i * 128, j * 32, 128, 32); }))), geos = [], uvs = [];
    for (let k = 0; k < 32; k++) { const z = -46.5 + Math.floor(k / 2) * 6.2, x = k % 2 ? 27.5 : -27.5, g = new THREE.PlaneGeometry(2.1, 1.4, 6, 1), q = g.attributes.position, uv = g.attributes.uv; for (let i = 0; i < q.count; i++) { q.setZ(i, Math.sin(q.getX(i) * 3 + k) * 0.09); uv.setX(i, (k % 8 + 0.01 + uv.getX(i) * 0.98) / 8); } g.rotateY(Math.PI / 2).translate(x, 11.55, z); g.computeVertexNormals(); const n = g.toNonIndexed(); geos.push(n); uvs.push(...n.attributes.uv.array); }
    const f = fusion(geos); f.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); ajoute(f, std(0xffffff, 0.85, { map: texture(c, aniso, false), side: THREE.DoubleSide })); }

  // ---- charpente métallique apparente sous un toit plat, passerelles et projecteurs ----
  const BAS = 12.7, acier = std(0x7d858c, 0.55, { metalness: 0.35 });
  { const g = new THREE.CircleGeometry(1, 96); g.rotateX(Math.PI / 2); g.scale(EX, 1, EZ); g.translate(0, TOIT, 0); ajoute(g, std(0x4d545b, 0.95)); }
  { const bar = (a, b, r) => { const v = new THREE.Vector3().subVectors(b, a), l = v.length(), g2 = new THREE.BoxGeometry(r, l, r); g2.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize())); return g2.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
    const barres = [], fines = [], spots = [], v3 = (x, y, z) => new THREE.Vector3(x, y, z), h = TOIT - 0.35;
    const ferme = (n, pt, r) => { for (let k = -n; k < n; k++) { barres.push(bar(pt(k, h), pt(k + 1, h), r), bar(pt(k, BAS), pt(k + 1, BAS), r), bar(pt(k, BAS), pt(k, h), r * 0.6), bar(pt(k, k < 0 ? h : BAS), pt(k + 1, k < 0 ? BAS : h), r * 0.6)); } };
    for (let z = -54; z <= 54; z += 9) { const w = EX * Math.sqrt(1 - (z / EZ) ** 2) - 0.6, n = Math.max(2, Math.round(w / 4.4)); ferme(n, (k, y) => v3(w * k / n, y, z), 0.3); }          // fermes principales, jusqu'à 95 m sans appui
    for (const x of [-26, 0, 26]) { const w = EZ * Math.sqrt(1 - (x / EX) ** 2) - 0.6, n = Math.round(w / 4.5); ferme(n, (k, y) => v3(x, y, w * k / n), 0.2); }
    for (const x of [-39, -32, -19.5, -13, -6.5, 6.5, 13, 19.5, 32, 39]) { const w = EZ * Math.sqrt(1 - (x / EX) ** 2) - 0.6; fines.push(new THREE.BoxGeometry(0.16, 0.3, w * 2).translate(x, TOIT - 0.2, 0)); }
    for (const x of [-20, 20]) { fines.push(new THREE.BoxGeometry(1.1, 0.06, 104).translate(x, BAS - 0.15, 0)); for (const d of [-0.55, 0.55]) for (const y of [0.4, 0.9]) fines.push(new THREE.BoxGeometry(0.04, 0.04, 104).translate(x + d, BAS - 0.15 + y, 0)); }   // passerelles
    ajoute(fusion(barres), acier); ajoute(fusion(fines), std(0x9aa1a6, 0.6, { metalness: 0.3 }));
    for (let z = -49.5; z <= 49.5; z += 9) for (const x of [-34, -29, -21, -19, -9, 9, 19, 21, 29, 34]) if ((x / (EX - 6)) ** 2 + (z / (EZ - 6)) ** 2 < 1) spots.push([x + (rnd() - 0.5), BAS - 0.45, z + (rnd() - 0.5), 0]);
    const lum = instances(new THREE.CylinderGeometry(0.24, 0.24, 0.1, 12), new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), spots, () => coul.set(0xffffff)); if (lum) lum.name = 'projecteurs';
    { const h = new THREE.BufferGeometry(); h.setAttribute('position', new THREE.Float32BufferAttribute(spots.flatMap(e => [e[0], e[1] - 0.12, e[2]]), 3)); const t = texture(toile(64, 64, (g) => { const d = g.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(255,250,235,.9)'); d.addColorStop(0.18, 'rgba(255,246,225,.35)'); d.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = d; g.fillRect(0, 0, 64, 64); }), 1, false);
      const pts = new THREE.Points(h, new THREE.PointsMaterial({ map: t, size: 3.2, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0.75 })); pts.renderOrder = 3; racine.add(pts); }
    instances(new THREE.CylinderGeometry(0.2, 0.3, 0.36, 10).translate(0, 0.22, 0), std(0x202326, 0.6), spots, () => coul.set(0xffffff)); }

  // ---- vie du centre : escaliers vers la piste, quartiers des équipes, vélos d'échauffement, public debout, juges ----
  { const noirs = [], barr = [], rouges = [];
    for (const s of [an.arrivee - 14, an.arrivee + 111]) { const p = an.point(s, -7.6), g = new THREE.Group();   // plateforme et escalier de chaque ligne droite
      for (let k = 0; k < 9; k++) noirs.push(new THREE.BoxGeometry(2.2, 0.33 * (9 - k), 0.5).translate(0, FOND + 0.165 * (9 - k), 1.6 + k * 0.5).rotateY(p.cap).translate(p.x, 0, p.z)); noirs.push(new THREE.BoxGeometry(2.2, 0.15, 3).translate(0, -0.08, 0).rotateY(p.cap).translate(p.x, 0, p.z));
      for (const q of [-1.4, 1.4]) { noirs.push(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8).translate(1, 1.2, q).rotateY(p.cap).translate(p.x, 0, p.z)); rouges.push(new THREE.BoxGeometry(0.5, 0.4, 0.35).translate(1, 2.5, q).rotateY(p.cap).translate(p.x, 0, p.z)); } }
    for (const [cx, sx] of [[-11, 1], [11, -1]]) for (let k = -4; k <= 4; k++) { const z = k * 4.4; barr.push(new THREE.BoxGeometry(5, 1, 0.05).translate(cx, FOND + 0.5, z - 2.2)); if (k < 4) barr.push(new THREE.BoxGeometry(0.05, 1, 3).translate(cx + sx * 2.5, FOND + 0.5, z + 0.7)); noirs.push(new THREE.BoxGeometry(1.8, 0.06, 0.6).translate(cx - sx, FOND + 0.75, z), new THREE.BoxGeometry(1.6, 0.45, 0.4).translate(cx, FOND + 0.22, z + 1.3)); }
    for (let k = 0; k < 14; k++) { const x = -5 + (k % 7) * 1.6, z = 24 + Math.floor(k / 7) * 2; noirs.push(new THREE.BoxGeometry(0.12, 0.12, 1).translate(x, FOND + 0.55, z), new THREE.BoxGeometry(0.08, 0.95, 0.08).translate(x, FOND + 0.5, z - 0.35), new THREE.BoxGeometry(0.42, 0.06, 0.08).translate(x, FOND + 1.05, z + 0.45), new THREE.CylinderGeometry(0.24, 0.24, 0.05, 14).rotateZ(Math.PI / 2).translate(x, FOND + 0.4, z + 0.45)); }
    ajoute(fusion(noirs), std(0x1b1d20, 0.6)); ajoute(fusion(rouges), std(0xc01c28, 0.5)); ajoute(fusion(barr), std(0xe6e8e9, 0.6));
    for (let k = 0; k < (taux > 0 ? 110 : 12); k++) { const a = rnd() * 6.28, r = Math.sqrt(rnd()); debout.push([Math.cos(a) * r * 13.5, FOND, Math.sin(a) * r * 34, rnd() * 6.28]); }
    for (let k = 0; k < 3; k++) { const p = an.point(an.arrivee - 1 + k, -3.2); debout.push([p.x, 0, p.z, Math.atan2(p.nx, p.nz)]); }   // juges à l'arrivée
    // tapis d'échauffement et zones des équipes au sol
    const tapis = []; for (const [x, z, w, l, c] of [[-0.2, 25, 12.5, 4.6, 0x1c55b8], [-11, 0, 6.4, 40, 0x2b3036], [11, 0, 6.4, 40, 0x2b3036], [0, 0, 9, 18, 0x24618c]]) { const m = ajoute(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2).translate(x, FOND + 0.012, z), std(c, 0.9, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); tapis.push(m); } }
  const foule = construirePublic(racine, rnd, { sieges, gens, debout, simple: leger });

  // ---- deux grands écrans suspendus au-dessus du centre ----
  const cv = toile(1024, 576, () => {}), tab = texture(cv, aniso, false), tabM = new THREE.MeshBasicMaterial({ map: tab, toneMapped: false });
  for (const [z, a] of [[-13, Math.PI + 0.25], [13, 0.25]]) { const e = new THREE.Group(); e.position.set(0, 9.7, z); e.rotation.y = a; const f = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 4.05), tabM); f.position.z = 0.16; e.add(f, new THREE.Mesh(new THREE.BoxGeometry(7.5, 4.35, 0.3), std(0x121417, 0.6))); for (const x of [-3, 3]) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.4, 0.04), noir); c.position.set(x, 2.8, 0); e.add(c); } racine.add(e); }
  const g2 = cv.getContext('2d');
  const afficher = ({ titre, temps, ligne1 = '', ligne2 = '' }) => {
    g2.fillStyle = '#05090c'; g2.fillRect(0, 0, 1024, 576); g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillStyle = '#f4d35e'; g2.font = '700 62px "Segoe UI",Arial,sans-serif'; g2.fillText(titre, 512, 70, 980);
    g2.fillStyle = '#ffffff'; g2.font = '800 200px "Segoe UI",Arial,sans-serif'; g2.fillText(temps, 512, 252, 980);
    g2.fillStyle = '#9fd0ff'; g2.font = '700 78px "Segoe UI",Arial,sans-serif'; g2.fillText(ligne1, 512, 416, 980); g2.fillStyle = '#c8d2d8'; g2.font = '600 60px "Segoe UI",Arial,sans-serif'; g2.fillText(ligne2, 512, 510, 980); tab.needsUpdate = true;
  };
  afficher({ titre: 'BRIKO-RIDE ULTRA', temps: '0:00,0', ligne1: an.p.lieu.split(',')[0] });

  // ---- lumière : ambiance de salle + projecteur qui suit le cycliste pour l'ombre ----
  racine.add(new THREE.HemisphereLight(0xffffff, 0x8a8074, 0.75));
  const sol = new THREE.DirectionalLight(0xfff6e6, 1.45), T = 7; sol.castShadow = true; sol.shadow.mapSize.setScalar(leger ? 1024 : 2048); Object.assign(sol.shadow.camera, { left: -T, right: T, top: T, bottom: -T, near: 1, far: 30 }); sol.shadow.bias = -0.0004; sol.shadow.normalBias = 0.02; sol.shadow.radius = 4;
  racine.add(sol, sol.target);
  const suivre = (x, y, z) => { sol.target.position.set(x, y, z); sol.position.set(x + 2.5, y + 14, z + 2); };
  suivre(0, 0, 0);
  const animer = (dt, p, joie) => { foule.animer(dt, p, joie); P.defile.offset.x = (P.defile.offset.x + dt * 0.012) % 1; };
  return { racine, afficher, suivre, animer, places: sieges.length, spectateurs: gens.length, xyz };
}
