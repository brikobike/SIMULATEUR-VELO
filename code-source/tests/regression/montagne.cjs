// Petites routes de montagne (Patrick, 2026-12-30) : plus étroites, sans marquage, abîmées ; les nationales, les grandes routes et la
// plaine ne changent pas. Neige qui déborde sur les bords, plus de bande marron le long du goudron.
const { chromium } = require('playwright');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const { petitesRoutes } = await import('../../src/montagne.js');
  // col : 2 km de plat à 700 m, 8 km à 7 %, 1 km de replat, 8 km de descente, 3 km de plat
  const faire = (w, h0 = 700, mod = () => {}) => { const E = [h0]; for (let i = 1; i <= 4400; i++) { const s = i * 5, g = s < 2000 ? 0 : s < 10000 ? 0.07 : s < 11000 ? 0 : s < 19000 ? -0.07 : 0; E.push(E[i - 1] + g * 5); }
    const n = E.length, r = { n, step: 5, e: Float32Array.from(E), grade: Float32Array.from(E, (e, i) => ((E[i + 8] ?? E[n - 1]) - (E[i - 8] ?? E[0])) / 80), surf: new Uint8Array(n), surfW: new Float32Array(n).fill(w), clip: null }; mod(r); return r; };
  const km = (r) => r.mont ? r.mont.reduce((s, v) => s + (v > 0), 0) * 5 / 1000 : 0, en = (r, k) => r.mont ? r.mont[k * 200] : 0;
  const A = petitesRoutes(faire(0)); dit('col : petite route de bas en haut, replat du sommet compris', km(A) > 15.5 && km(A) < 18 && en(A, 6) === 1 && en(A, 10.5) === 1, km(A).toFixed(1) + ' km'); dit('ville du départ et plat de la fin : route normale', !en(A, 0.5) && !en(A, 21));
  dit('largeur inconnue : 4,8 m', Math.abs(A.surfW[6 * 200] - 4.8) < 0.01); dit('5,5 m dans le parcours, sans fiche : belle route', !petitesRoutes(faire(5.5)).mont); dit('5 m : 4,2 m', Math.abs(petitesRoutes(faire(5)).surfW[1200] - 4.2) < 0.02); dit('déjà étroite (3,5 m) : inchangée', Math.abs(petitesRoutes(faire(3.5)).surfW[1200] - 3.5) < 0.01);
  let saut = 0; for (let i = 1; i < A.n; i++) { const w = (k) => A.surfW[k] > 2 && A.surfW[k] < 6.4 ? A.surfW[k] : 6.4; saut = Math.max(saut, Math.abs(w(i) - w(i - 1))); } dit('la chaussée se resserre en douceur', saut < 0.4, saut.toFixed(2) + ' m par 5 m');
  dit('grande route de 8 m : inchangée', !petitesRoutes(faire(8)).mont); dit('nationale : inchangée', !petitesRoutes(faire(0), new Uint8Array(4401).fill(1)).mont);
  const T = petitesRoutes(faire(0, 700, r => r.surf.fill(1, 1000, 1200))); dit('piste au milieu du col : inchangée', !T.mont.slice(1000, 1200).some(v => v));
  const B = faire(5), w1 = petitesRoutes(B).surfW[1200]; petitesRoutes(B); dit('refait deux fois : même largeur', B.surfW[1200] === w1);
  // 2026-12-31 (Patrick : « certains accès aux cols possèdent des belles routes à 2 voies, comme la montée du Ventoux ») : la vraie largeur décide
  const { classeIgn, classeOsm, enMontagne, largeursRoute, fetchNationales } = await import('../../src/nationales.js');
  const V = (...z) => { const v = { c: new Uint8Array(4401), w: new Float32Array(4401) }; for (const [a, b, c, w] of z) { v.c.fill(c, a * 200, b * 200); v.w.fill(w, a * 200, b * 200); } return v; }, aspects = (r) => { let k = 0; for (let i = 1; i < r.n; i++) if ((r.mont?.[i] > 0) !== (r.mont?.[i - 1] > 0)) k++; return k; };
  dit('fiche IGN de 5,5 m (Ventoux) : belle route, même si le parcours dit 4 m', !petitesRoutes(faire(4), null, V([0, 22.005, 2, 5.5])).mont);
  const pc = petitesRoutes(faire(5.5), null, V([0, 22.005, 1, 4])); dit('fiche IGN de 4 m : petite route de 4 m, même si le parcours dit 5,5 m', en(pc, 6) === 1 && Math.abs(pc.surfW[1200] - 4) < 0.02);
  const alt = petitesRoutes(faire(5.5), null, V(...Array.from({ length: 22 }, (_, i) => [i, i + 1, i % 3 ? 2 : 1, i % 3 ? 5.5 : 4]))); dit("largeur qui change tous les km : un seul aspect", !aspects(alt), aspects(alt) + ' changements');
  const deux = petitesRoutes(faire(5.5), null, V([0, 10.5, 2, 5.5], [10.5, 22.005, 1, 4])); dit('belle montée puis petite descente : un seul changement avant la plaine', !en(deux, 6) && en(deux, 15) === 1 && aspects(deux) <= 2, aspects(deux) + ' changements');
  dit('fiches IGN et OpenStreetMap', classeIgn({ largeur_de_chaussee: 7 })[0] === 2 && classeIgn({ largeur_de_chaussee: 4 })[0] === 1 && classeIgn({ nature: 'Rond-point', largeur_de_chaussee: 7 })[0] === 0 && classeOsm({ highway: 'secondary', width: '3', lanes: '2' })[0] === 1 && classeOsm({ highway: 'tertiary', lanes: '2' })[0] === 2 && classeOsm({ highway: 'primary' })[0] === 2 && classeOsm({ highway: 'secondary' })[0] === 0 && classeOsm({ highway: 'secondary', lanes: '2', lane_markings: 'no' })[0] === 1);
  { const F = globalThis.fetch; let dem = []; globalThis.fetch = async (u) => { dem.push(decodeURIComponent(String(u))); return { ok: true, json: async () => ({ features: /largeur_de_chaussee/.test(u) ? [{ properties: { cleabs: 'a', largeur_de_chaussee: 7 }, geometry: { type: 'LineString', coordinates: [[5.2, 44.1], [5.2, 44.15]] } }] : [] }) }; };
    const pts = (h) => Array.from({ length: 200 }, (_, i) => [44.1 + i * 0.0002, 5.2, 400 + i * h]), D = await fetchNationales(pts(2)), nd = dem.length; dem = []; const E = await fetchNationales(pts(0)); globalThis.fetch = F;
    const r = { n: 400, step: 10, lat0: 44.1, lon0: 5.2, x: new Float32Array(400).fill(5), z: Float32Array.from({ length: 400 }, (_, i) => -i * 10) }, L = largeursRoute(D, r);
    dit('en montagne : largeurs demandées et posées sur la route ; en plaine : rien demandé', D?.L?.length === 1 && L.c.every(c => c === 2) && L.w[200] === 7 && !E.L && dem.every(u => !/largeur_de/.test(u)), nd + ' demandes'); }
  const plat = faire(0); plat.e.fill(1200); plat.grade.fill(0); dit('plateau : inchangé', !petitesRoutes(plat).mont);

  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const R = __dirname + '/../../../parcours-entrainement/';
  const lire = async (nom, pack, qs, km, ign) => {
    const p = await b.newPage({ viewport: { width: 480, height: 270 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e))); p.on('console', m => { if (/shader|GLSL/i.test(m.text()) && m.type() === 'error') dit('matière refusée par la carte graphique', false, m.text().slice(0, 300)); });
    await p.route(u => !u.href.startsWith('http://localhost'), rt => ign && /troncon_de_route/.test(rt.request().url()) ? rt.fulfill({ json: { features: ign }, headers: { 'access-control-allow-origin': '*' } }) : rt.abort());
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&q=basse&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.road?.() && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); if (ign) await p.waitForFunction(() => __dbg.route().nat && __dbg.route().mont, null, { timeout: 60000 }).catch(() => {});   // machine lente : largeurs reçues après l'ouverture, route refaite au menu
    await p.evaluate(s => { __dbg.bike.s = s; }, km * 1000); await p.waitForTimeout(4000);
    const v = await p.evaluate(() => { const r = __dbg.route(), g = [...__dbg.road().chunks.values()]; let m = 0, peint = 0, brun = 0, larg = 0; const mats = __dbg.road().mats;
      for (const c of g) c.traverse(o => { if (!o.isMesh) return; if (o.name === 'montagne') m++; else if (mats.includes(o.material)) peint++; if (o.material === __dbg.road().matSh) brun++; });
      const i = Math.round(__dbg.bike.s / r.step); return { m, peint, brun, km: r.mont ? r.mont.reduce((a, x) => a + (x > 0), 0) * r.step / 1000 : 0, w: r.surfW[i] }; });
    // entre deux lacets serrés, le sol ne passe plus au-dessus du bord de la route du dessous (photo de Patrick, 7 Majeurs)
    v.perce = await p.evaluate(() => { const S = __dbg.sideRoads, R = __dbg.route(), out = [];
      for (let i = 2; i < R.n - 2; i++) { if (R.br[i]) continue; const dx = R.x[i + 1] - R.x[i - 1], dz = R.z[i + 1] - R.z[i - 1], l = Math.hypot(dx, dz) || 1, w = R.surfW[i], H = w > 2 && w < 6.4 ? w / 2 : 3.2;
        for (const q of [-1, 1]) for (const o of [H * .5, H, H + .45, H + .9]) if (S.ground(R.x[i] - dz / l * o * q, R.z[i] + dx / l * o * q) - R.e[i] > 0.02) { out.push(i * 5 / 1000); break; } } return out; });
    await p.close(); return v; };
  const petite = [{ properties: { cleabs: 'x', largeur_de_chaussee: 4 }, geometry: { type: 'LineString', coordinates: [[0, 0], [0.01, 0]] } }];   // l'Alpe absente des grandes routes : toute petite route
  const [al, ca, av, pe] = await Promise.all([lire('alpe', R + 'montee-alpe-huez.simvelo', '&sealine=600', 6), lire('camargue', R + 'plat-camargue-1.simvelo', '', 3), lire('avant', R + 'montee-alpe-huez.simvelo', '&nomont&oldshoulder', 6), lire('petite', R + 'montee-alpe-huez.simvelo', '', 6, petite)]);
  dit("Alpe d'Huez (5,5 m, deux voies) : belle route peinte", !al.m && al.peint > 0 && !al.km && al.w === 5.5, JSON.stringify(al)); dit('Camargue : route normale', !ca.m && ca.peint > 0 && !ca.km, JSON.stringify(ca)); dit('lacets serrés : le sol reste sous le bord de la route', !al.perce.length && !av.perce.length, 'km ' + JSON.stringify([al.perce.slice(0, 5), av.perce.slice(0, 5)])); dit('plus de bande marron', !al.brun && !ca.brun); dit('?nomont&oldshoulder : comme avant', !av.m && av.brun > 0);
  dit('largeurs IGN reçues à l\'ouverture : toute petite route, même si le parcours dit 5,5 m', pe.m > 0 && pe.km > 11 && pe.w < 5, JSON.stringify(pe));
  await b.close(); process.exit(ko ? 1 : 0);
})();
