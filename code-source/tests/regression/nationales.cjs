// 2026-12-29 (Patrick : « Les bornes de jalonnement en bordure de route ne sont présentes que sur les routes Nationales »).
// Balises blanches seulement sur les nationales ; aucune ailleurs, ni quand le classement est inconnu. Réponse tardive : posées sans toucher à la route.
const { chromium } = require('playwright');
const R = __dirname + '/../../../', PORT = process.env.PORT || 8765;
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  // ---- calcul seul ----
  const { surNationale, fetchNationales } = await import('../../src/nationales.js'), q = (p) => { const o = []; let x = 0, z = 0; for (const [a, b] of p) { o.push(a * 4 - x, b * 4 - z); x = a * 4; z = b * 4; } return o; };
  const n = 401, r = { n, step: 5, lat0: 45, lon0: 5, x: Array.from({ length: n }, (_, i) => i * 5), z: new Array(n).fill(0) }, D = (...N) => ({ la0: 45, lo0: 5, N: N.map(q) }), km = (a) => a.reduce((s, v) => s + v, 0) * 5;
  dit('classement inconnu : rien', surNationale(null, r) === null);
  const A = surNationale(D([[500, 6], [1000, 6]], [[1040, 6], [1500, 6]]), r); dit('nationale suivie sur 1 km (petit trou comblé)', Math.abs(km(A) - 1000) < 60, km(A) + ' m');
  dit('nationale seulement traversée : rien', km(surNationale(D([[800, -300], [800, 300]]), r)) === 0);
  dit('nationale parallèle à 40 m : rien', km(surNationale(D([[0, 40], [2000, 40]]), r)) === 0);
  // hors de France : grandes routes d'OpenStreetMap (réponse simulée)
  const F = globalThis.fetch, dem = []; globalThis.fetch = async (u, o) => { dem.push(String(u)); const g = (a, b) => [{ lat: 40, lon: a }, { lat: 40, lon: b }]; return { ok: true, json: async () => ({ elements: [{ type: 'way', id: 1, tags: { highway: 'primary', ref: 'N-420' }, geometry: g(-3.99, -3.98) }] }) }; };
  const es = await fetchNationales(Array.from({ length: 60 }, (_, i) => [40, -4 + i * 0.0005])); globalThis.fetch = F;
  dit("Espagne : OpenStreetMap seul, grande route trouvée", es?.ok && es.N.length === 1 && dem.every(u => /overpass/.test(u)));

  // ---- dans l'appli ----
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  // toutes les balises du parcours, en balayant les tronçons de route : échantillon le plus proche de chacune
  const balayer = () => { const rt = __dbg.route(), rd = __dbg.road(), M = new __THREE.Matrix4(), s = []; let ecart = 0;
    const lire = (g) => { const m = g.userData.post; if (m) for (let k = 0; k < m.count; k++) { m.getMatrixAt(k, M); let bd = 1e9, bi = 0; for (let i = g.userData.c0; i < Math.min(rt.n, g.userData.c0 + 302); i++) { const d = Math.hypot(rt.x[i] - M.elements[12], rt.z[i] - M.elements[14]); if (d < bd) { bd = d; bi = i; } } s.push(bi); ecart = Math.max(ecart, Math.abs(bd - 4.6)); } };
    for (let c = 0; c * 300 < rt.n - 1; c++) { const g = new __THREE.Group(); rd.poseBalises(c, g); g.userData.c0 = c * 300; lire(g); }
    return { n: s.length, hors: s.filter(i => !rt.nat || !rt.nat[i]).length, km: s.map(i => i * rt.step / 1000), nat: rt.nat ? rt.nat.reduce((a, v) => a + v, 0) * rt.step / 1000 : null, long: rt.length / 1000, ecart, poses: [...rd.chunks.values()].reduce((a, g) => a + (g.userData.post?.count || 0), 0) }; };
  const page = async (qs, ign) => { const c = await b.newContext({ viewport: { width: 320, height: 200 } }), p = await c.newPage(); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await c.route(u => !u.href.startsWith('http://localhost'), rt => { const u = rt.request().url(); if (ign && /largeur_de_chaussee/.test(u)) return rt.fulfill({ json: { features: [] } }); return ign && /troncon_de_route/.test(u) && /cpx_classement/.test(u) ? ign(rt) : rt.abort(); });
    await p.goto(`http://localhost:${PORT}/?nocafe&q=basse&tod=noon${qs}`); await p.waitForFunction(() => window.__dbg?.road?.() && !document.getElementById('menu').hidden, null, { timeout: 180000 }); return p; };
  const charger = async (p, pack) => { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); await p.waitForTimeout(800); };
  await Promise.all([
    (async () => { const p = await page(''), v = await p.evaluate(balayer); await p.close();
      dit('Cap Corse, hors connexion : balises sur la T11 seulement', v.n > 0 && !v.hors && v.nat < v.long * 0.4, `${v.n} balises, ${v.nat.toFixed(1)} km de nationale sur ${v.long.toFixed(0)}`); dit('balises au bord de la route', v.ecart < 1.5, v.ecart.toFixed(2)); })(),
    (async () => { const p = await page(''); await charger(p, __dirname + '/packs/ventoux-ar.simvelo'); const v = await p.evaluate(balayer); await p.close(); dit('Ventoux, sans réponse : aucune balise', v.n === 0 && !v.poses); })(),
    (async () => { let vu = 0; const p = await page('', rt => { vu++; return rt.fulfill({ json: { features: [] } }); }); await charger(p, __dirname + '/packs/ventoux-ar.simvelo'); await p.waitForFunction(() => __dbg.route().nat, null, { timeout: 60000 }).catch(() => {}); const v = await p.evaluate(balayer); await p.close(); dit('Ventoux (départementales) : aucune balise', vu > 0 && v.nat === 0 && v.n === 0, JSON.stringify({ vu, nat: v.nat, n: v.n })); })(),
    (async () => { let pts = null, tard = null; const p = await page('', async rt => { await new Promise(r => { tard = r; }); await rt.fulfill({ json: { features: [{ type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: { cleabs: 'A', cpx_classement_administratif: 'Nationale' } }] } }).catch(() => {}); });
      await charger(p, R + 'parcours-entrainement/plat-camargue-1.simvelo'); await p.waitForTimeout(500);
      const av = await p.evaluate(() => { const r = __dbg.route(); window.__rd = __dbg.road(); const k = Math.cos(r.lat0 * Math.PI / 180) * 111320, P = []; for (let i = 0; i <= 600; i += 4) P.push([r.lon0 + r.x[i] / k, r.lat0 - r.z[i] / 110540]); return { P, nat: r.nat }; });
      pts = av.P; dit('réponse en retard : parcours ouvert sans balises', av.nat === null && !!tard); tard?.();
      await p.waitForFunction(() => __dbg.route().nat, null, { timeout: 30000 }).catch(() => {}); const v = await p.evaluate(balayer), same = await p.evaluate(() => __rd === __dbg.road()); await p.close();
      dit('réponse arrivée après : balises sur les 3 premiers km, route non refaite', v.n > 60 && !v.hors && Math.max(...v.km) < 3.1 && v.poses > 0 && same, `${v.n} balises, dernière au km ${Math.max(...v.km).toFixed(2)}`); })(),
  ]);
  await b.close(); process.exit(ko ? 1 : 0);
})();
