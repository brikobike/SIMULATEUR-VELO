// Villages du Maroc (Patrick, 2026-12-30, à Asni : « pas de mobilier urbain, pas de trottoir non plus, pas de passage clouté, pas de lampadaire »,
// puis « oui vêtements locaux ») : Cap Corse, dont on change la latitude pour faire croire au Maroc, bourgs seulement.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const p = await b.newPage({ viewport: { width: 320, height: 200 }, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e.stack))); p.on('console', m => { if (/shader error|WebGLProgram/i.test(m.text())) dit('dessin', false, m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?q=basse&nocafe&norivers&corse0&tod=noon&wx=sun&sea=summer`); await p.waitForFunction(() => window.__dbg?.passants?.route && __dbg.terrain()?.real && __dbg.sideRoads.terrain === __dbg.terrain() && !document.getElementById('menu').hidden, null, { timeout: 180000 });
  await p.waitForFunction(() => { __dbg.passants.init(); return true; }, null, { timeout: 60000 });
  const r = await p.evaluate(() => {
    window.requestAnimationFrame = () => 1; const D = __dbg, R = D.route(), T = D.terrain(), S = D.trottoirs, P = D.passants, L = D.lamps, V = __THREE.Vector3, o = { zones: 0, dessins: 0, meubles: 0, passages: 0, sol: 0, lampes: 0, tables: 0, vus: 0, route: 0, mur: 0, vole: 0, nan: 0, pres: 99, noms: {}, foules: 0 };
    let sd = 7; Math.random = () => { sd = sd * 16807 % 2147483647; return sd / 2147483647; };
    o.avant = Object.keys(P.foule.M).join(); R.lat0 = 31.25; R.lon0 = -7.98; for (const q of R.places) if (q.imp === 1) q.imp = 2;   // tous les bourgs, comme Asni
    S.setRoute(R, T, true, S.road); L.setRoute(R, T); P.setRoute(R); P.init(); P.drawn = (x, z) => D.sideRoads.ground(x, z); o.zones = S.zones.length; o.nues = S.zones.filter(z => z.nu).length; o.lampes = L.towns.length; o.rue = !!D.rue.maroc;
    const dans = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    const bord = (x, z) => { let d = 99; for (const i of T.fine.near(x, z, 1)) { if (i >= R.n - 1) continue; const ux = R.x[i + 1] - R.x[i], uz = R.z[i + 1] - R.z[i], q = Math.max(0, Math.min(1, ((x - R.x[i]) * ux + (z - R.z[i]) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - R.x[i] - ux * q, z - R.z[i] - uz * q) - Math.min(S.demi(i), S.demi(i + 1))); } return d; };
    const cam = new __THREE.PerspectiveCamera(60, 1.6, 0.1, 2000);
    for (const z of S.zones.slice(0, 14)) for (const s of [z.s - 120, z.s + 60]) {
      if (s < 50 || s > R.length - 300) continue; for (let k = 0; k < 400 && S.update(s, 400, 30); k++); for (const g of S.live.values()) if (g) o.dessins++; for (const m of S.meubles.values()) o.meubles += m.length; for (const c of S.pcs.values()) if (c) o.passages++;
      const i = Math.round(s / R.step), j = Math.round((s + 20) / R.step); cam.position.set(R.x[i], R.e[i] + 2, R.z[i]); cam.lookAt(R.x[j], R.e[j] + 1, R.z[j]); cam.updateMatrixWorld(); if (S.sol(R.x[i] - Math.cos(R.head[i]) * (S.demi(i) + 0.6), R.z[i] + Math.sin(R.head[i]) * (S.demi(i) + 0.6)) != null) o.sol++;
      P.reset(s); for (let k = 0; k < 40; k++) { P.update(0.1, s, cam); if (k % 8) continue; for (const g of P.G) for (const q of g.P) { o.vus++; o.noms[q.nom] = (o.noms[q.nom] || 0) + 1; const { x, y, z: Z } = q.pos; if (!isFinite(x + y + Z)) { o.nan++; continue; } const d = bord(x, Z); o.pres = Math.min(o.pres, d); if (d < 0.3) o.route++; if (S.dansMaison(x, Z)) o.mur++; const h = y - T.sample(x, Z).h; if (h < -0.4 || h > 0.75) { o.vole++; (o.ev ||= []).length < 5 && o.ev.push([Math.round(g.s), +h.toFixed(2), +d.toFixed(2)]); } } }
    }
    o.foules = P.scene.children.filter(q => q.name === 'passants').length; o.apres = Object.keys(P.foule.M).join(); R.lat0 = 42.8; R.lon0 = 9.4; P.setRoute(R); P.init(); o.retour = Object.keys(P.foule.M).join(); return o;
  });
  console.log(JSON.stringify(r));
  dit('des bourgs à contrôler, tous sans trottoir', r.zones > 3 && r.nues === r.zones); dit('ni trottoir, ni mobilier, ni passage clouté dessinés', !r.dessins && !r.meubles && !r.passages && !r.sol); dit('aucun lampadaire', !r.lampes);
  dit('des passants quand même', r.vus > 60); dit('jamais sur la chaussée ni dans un mur', !r.route && !r.mur && !r.nan, 'au plus près : ' + r.pres.toFixed(2) + ' m'); dit('pieds au sol', r.vole <= r.vus * 0.01, r.vole + ' / ' + r.vus);
  dit('vêtements locaux', Object.keys(r.noms).every(n => ['mhomme', 'mpapi', 'berger', 'nomade', 'mfille', 'garcon', 'homme'].includes(n)) && r.noms.nomade > 0 && r.noms.mhomme > 0, JSON.stringify(r.noms)); dit('retour en France : habitants d\'avant, sans reste', r.retour === r.avant && r.foules <= 2);
  await b.close(); process.exit(ko ? 1 : 0);
})();
