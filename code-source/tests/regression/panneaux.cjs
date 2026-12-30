// Panneaux au milieu de la route (Patrick, 2026-12-30, Hilo km 0 : panneau « Musée des Tsunamis du Pacifique » planté sur la route de
// droite, au carrefour). Tout ce qui est planté au bord de la route est relevé sur le parcours entier, et chaque pied est comparé à la
// chaussée du parcours (tous les passages), aux routes voisines TELLES QU'ELLES SONT DESSINÉES (rayon vertical), aux ronds-points et aux murs.
// Lieux connus et points d'eau fictifs tous les 300 m environ : les vrais viennent d'internet. LOT=nom : un seul parcours. AVANT=1 : simple relevé.
const { chromium } = require('playwright');
const P = __dirname + '/packs/', E = __dirname + '/../../../parcours-entrainement/', H = '/mnt/project-files/simulateur/';
const LOTS = { corse: null, hilo: P + 'hilo-ancien.simvelo', siblas: P + 'siblas.simvelo', calanques: P + 'calanques.simvelo', ventoux: P + 'ventoux-ar.simvelo', patrick: P + 'ventoux-patrick.simvelo', alpe: E + 'montee-alpe-huez.simvelo', camargue1: E + 'plat-camargue-1.simvelo', camargue2: E + 'plat-camargue-2.simvelo',
  maroc: H + 'essais-maroc/atlas-amizmiz-maisons.simvelo', serie1: H + 'tests-troncons/test-serie-1.simvelo', serie2: H + 'tests-troncons/test-serie-2.simvelo', gravel: H + 'convertisseur/tests/test-gravel-corse-v2.simvelo', bastia: H + 'convertisseur/tests/test-routes-bastia-v1.simvelo', rails: H + 'convertisseur/tests/test-rails-bastia - troncon 01 sur 2.simvelo' };
const noms = (process.env.LOT || 'corse,hilo,siblas,calanques,ventoux,alpe,camargue1').split(',');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : process.env.AVANT ? 'RELEVÉ ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const un = async (nom) => {
    const pack = LOTS[nom], p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.on('pageerror', e => dit(nom + ' : erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&q=basse&tod=noon&test=1${process.env.QS || ''}`); await p.waitForFunction(() => window.__ready && window.__dbg?.route(), null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 180000 }); }
    const r = await p.evaluate(() => {
      const D = __dbg, R = D.route(), T = D.terrain(), S = D.sideRoads, THREE = __THREE, out = [], n = {}, kx = Math.cos(R.lat0 * Math.PI / 180) * 111320;
      const lieu = (s, lat) => { const i = Math.min(R.n - 2, Math.round(s / R.step)), h = R.head[i]; return [R.x[i] - Math.cos(h) * lat, R.z[i] + Math.sin(h) * lat]; };
      // lieux connus et points d'eau fictifs
      const F = [], W = []; for (let s = 185, k = 0; s < R.length - 10; s += 305, k++) { const [x, z] = lieu(s, k % 2 ? 45 : -45); F.push({ n: 'Lieu ' + k, sc: 70, k: 'museum', la: R.lat0 - z / 110540, lo: R.lon0 + x / kx }); }
      for (let s = 300, k = 0; s < R.length - 10; s += 430, k++) { const [x, z] = lieu(s, (k % 2 ? 1 : -1) * (2 + k % 4 * 3)); W.push([x * 10, z * 10, 1 + k % 2, '']); }
      D.sights.setRoute(F, R, T, false); D.rue.setRoute({ la0: R.lat0, lo0: R.lon0, S: [], C: [], W }, R, T, []);
      const pied = (t, s, x, z, r = 0.05) => { n[t] = (n[t] || 0) + 1; out.push({ t, s, x, z, r }); };
      const pieds = (t, s, g) => { if (!g) return; g.updateMatrixWorld(true); const v = new THREE.Vector3(); for (const c of g.children) if (c.geometry.type === 'CylinderGeometry' || c.geometry.type === 'BoxGeometry') { v.setFromMatrixPosition(c.matrixWorld); pied(t, s, v.x, v.z); } };
      for (const q of D.sights.pass) if (D.sights.signAt(q) != null) pieds('lieu', q.s, D.sights.sign(q, D.sights.signAt(q)));
      for (const q of D.towns.list) pieds('ville', q.s, D.towns.sign(q));
      for (const q of D.kmPosts.list) pieds('borne km', q.s, D.kmPosts.borne(q));
      for (const q of D.rue.pass) if (q.at != null) pieds('eau (panneau)', q.at, D.rue.signe(q, q.at));
      for (const o of D.rue.eaux) if (T.sample(o.x, o.z).h > 0.3) pied('point d’eau', -1, o.x, o.z, 0.2);
      const vus = new Set(); for (let s = 0; s < R.length; s += 2000) { D.lamps.build(s); for (const l of D.lamps.lamps) if (!vus.has(l.s)) { vus.add(l.s); pied('lampadaire', l.s, l.x, l.z); } }
      const nat = R.nat, G = D.road(), M = new THREE.Matrix4(), v = new THREE.Vector3(); R.nat = new Array(R.n).fill(1); for (let c = 0; c * G.chunkLen < R.n; c++) { const g = new THREE.Group(); G.poseBalises(c, g); const m = g.userData.post; if (m) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); v.setFromMatrixPosition(M); pied('balise', c * G.chunkLen * R.step, v.x, v.z); } } R.nat = nat;
      for (const q of S.signs) pied(q.t, -1, q.x, q.z);
      if (R.trottoirs) for (let c = 0; c * 150 < R.length; c++) for (const o of D.trottoirs.meublesDe(c)) pied(o.type, o.s, o.x, o.z);
      if (D.banners.libre) for (let s = 250; s < R.length - 40; s += 170) { const x = D.banners.libre(s); if (x == null) continue; const g = D.banners.arch(x, 5.2, 1, D.banners.post); g.updateMatrixWorld(true); for (const c of g.children) if (c.geometry.type === 'CylinderGeometry') { v.setFromMatrixPosition(c.matrixWorld); pied('banderole', x, v.x, v.z); } }
      // position le long du parcours, chaussées, murs
      const ray = new THREE.Raycaster(), bas = new THREE.Vector3(0, -1, 0), routes = new Set(['big', 'small', 'gravel', 'dirt', 'paint'].map(k => S.mats[k])), bad = [];
      const prop = (x, z) => { let m = 1e9; for (const i of T.fine.near(x, z, 1)) { if (i + 1 >= R.n) continue; const vx = R.x[i + 1] - R.x[i], vz = R.z[i + 1] - R.z[i], t = Math.max(0, Math.min(1, ((x - R.x[i]) * vx + (z - R.z[i]) * vz) / (vx * vx + vz * vz || 1))); m = Math.min(m, Math.hypot(x - R.x[i] - vx * t, z - R.z[i] - vz * t) - Math.max(S.half(i), S.half(i + 1))); } return m; };
      const inP = (P, x, z) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; };
      out.sort((a, b) => a.x - b.x); S.cx = 1e9;
      const cases = new Map(); for (const o of out) { const k = Math.floor(o.x / 100) + ',' + Math.floor(o.z / 100); (cases.get(k) || cases.set(k, []).get(k)).push(o); }
      const t0 = performance.now();
      for (const L of cases.values()) {
        S.update(L[0].x, L[0].z); const G = (S.group?.children || []).filter(m => routes.has(m.material)); S.group?.updateMatrixWorld(true);
        // triangles des routes voisines dans la case : bien plus rapide que de tout tester
        const tri = [], x0 = Math.min(...L.map(o => o.x)) - 1, x1 = Math.max(...L.map(o => o.x)) + 1, z0 = Math.min(...L.map(o => o.z)) - 1, z1 = Math.max(...L.map(o => o.z)) + 1;
        for (const m of G) { const A = m.geometry.attributes.position.array, I = m.geometry.index.array; for (let i = 0; i < I.length; i += 3) { const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3; if (Math.max(A[a], A[b], A[c]) < x0 || Math.min(A[a], A[b], A[c]) > x1 || Math.max(A[a + 2], A[b + 2], A[c + 2]) < z0 || Math.min(A[a + 2], A[b + 2], A[c + 2]) > z1) continue; tri.push([[A[a], A[a + 2]], [A[b], A[b + 2]], [A[c], A[c + 2]]]); } }
        for (const o of L) {
          const w = []; if (prop(o.x, o.z) < 0.05) w.push('chaussée'); if (tri.some(t => inP(t, o.x, o.z))) w.push('route voisine');
          for (const q of R.turns || []) if (Math.hypot(o.x - q.x, o.z - q.z) < q.r + 0.4) w.push('rond-point');
          if (S.islands.some(q => Math.abs(Math.hypot(o.x - q.x, o.z - q.z) - q.r) < 3)) w.push('anneau');
          if (T.real?.bcell && [-160, 0, 160].some(i => [-160, 0, 160].some(j => T.real.buildingsIn(o.x + i, o.z + j).some(b => inP(b.pts, o.x, o.z))))) w.push('mur');
          if (w.length) { o.dbg = { libre: +S.clearance(o.x, o.z, T.axisDist(o.x, o.z)).toFixed(2), axe: +T.axisDist(o.x, o.z).toFixed(1), k: [...new Set(S.lines.filter(l => l.pts.some(p => Math.hypot(p[0] - o.x, p[1] - o.z) < 9)).map(l => `k${l.k} w${l.w} ${l.a0 ? 1 : 0}${l.a1 ? 1 : 0} ${(l.m || []).map(m => m ? (m.mute ? "muet" : "m") : "-").join("")}`))], x: o.x, z: o.z }; let m = 1e18, i0 = 0; for (let i = 0; i < R.n; i++) { const d = (R.x[i] - o.x) ** 2 + (R.z[i] - o.z) ** 2; if (d < m) { m = d; i0 = i; } } bad.push({ t: o.t, km: +(i0 * R.step / 1000).toFixed(2), w: w.join('+'), d: +prop(o.x, o.z).toFixed(1), dbg: o.dbg }); }
        }
      }
      return { n, bad, km: +(R.length / 1000).toFixed(1), ms: Math.round(performance.now() - t0), lieux: D.sights.pass.length }; });
    await p.close();
    const C = {}; for (const q of r.bad) { const k = q.t + ' / ' + q.w; C[k] = (C[k] || 0) + 1; }
    dit(`${nom} (${r.km} km) : rien de planté sur une chaussée ni dans un mur`, !r.bad.length, JSON.stringify(C)); console.log('        relevé : ' + JSON.stringify(r.n));
    if (r.bad.length) console.log('        ' + r.bad.slice(0, +process.env.N || 12).map(q => `${q.t} km ${q.km} ${q.w} (${q.d})${process.env.DBG ? JSON.stringify(q.dbg) : ""}`).join(' ; '));
    dit(`${nom} : les panneaux ne disparaissent pas`, (r.n.lieu || 0) >= 1.9 * r.lieux, `${(r.n.lieu || 0) / 2} panneaux pour ${r.lieux} lieux`);
  };
  const Q = [...noms]; await Promise.all([1, 2].map(async () => { while (Q.length) { const n = Q.shift(); await un(n).catch(e => dit(n + ' : essai interrompu', false, String(e).slice(0, 300))); } }));
  await b.close(); process.exit(ko ? 1 : 0);
})();
