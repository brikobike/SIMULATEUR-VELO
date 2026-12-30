// Nomades, dromadaires et palmiers dattiers du Maroc (Patrick, 2026-12-30) : seulement au Maroc, toujours sur le bas-côté (règle de Patrick :
// jamais sur la chaussée), jamais en ville, dans un mur ni sur une route voisine, et presque rien à calculer. Cap Corse, dont on change la
// latitude pour faire croire au Maroc. PACK=fichier.simvelo : même contrôle sur un vrai parcours marocain.
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const ouvrir = async (qs, pack) => {
    const p = await b.newPage({ viewport: { width: 320, height: 200 }, locale: 'fr-FR' }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e.stack))); p.on('console', m => { if (/shader error|WebGLProgram/i.test(m.text())) dit('dessin', false, m.text().slice(0, 300)); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?q=basse&nocafe&noregion&norivers&tod=noon&wx=sun&sea=summer` + qs); await p.waitForFunction(() => window.__dbg?.lamps && __dbg.terrain()?.real && !document.getElementById('menu').hidden, null, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 120000 }); await p.waitForTimeout(1000); }
    return p;
  };
  const [p, sans] = await Promise.all([ouvrir('', process.env.PACK), ouvrir('&nonomades', process.env.PACK)]);
  if (!process.env.PACK) { const c = await p.evaluate(() => { const N = __dbg.nomades; return { on: N.on, camps: N.camps.length, g: N.G.length }; }); dit('rien en Corse', !c.on && !c.camps && !c.g, JSON.stringify(c)); }
  const ici = async (q) => q.evaluate((vrai) => { const R = __dbg.route(); if (!vrai) { R.lat0 = 30.6; R.lon0 = -6.2; } __dbg.nomades.setRoute(R, __dbg.terrain(), __dbg.towns.towns); return __dbg.nomades.on; }, !!process.env.PACK);
  dit('?nonomades : décor d\'avant', !await ici(sans)); dit('des nomades au Maroc', await ici(p));
  await p.waitForFunction(() => __dbg.sideRoads.terrain === __dbg.terrain(), null, { timeout: 60000 });
  const r = await p.evaluate(async () => {
    window.requestAnimationFrame = () => 1; const D = __dbg, N = D.nomades, R = D.route(), T = D.terrain(), V = __THREE.Vector3, o = { groupes: 0, essais: 0, charrette: 0, caravane: 0, camp: 0, dromadaires: 0, chaussee: 0, voisine: 0, mur: 0, vole: 0, pres: 99, recule: 0, avance: 0, nan: 0, tropPenche: 0, fuite: 0 };
    let sd = 7; N.r = () => { sd = sd * 16807 % 2147483647; return sd / 2147483647; }; N.drawn = (x, z) => D.sideRoads.ground(x, z);
    const dans = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; }, tr = D.palmiers.trottoirs;
    const demi = (i) => { const c = R.surf ? R.surf[i] : 0; return c >= 1 && c <= 4 ? Math.max(R.surfW[i] < 12 ? R.surfW[i] / 2 : 0, [0, 1.9, 1.7, 0.8, 2][c]) : tr.demi(i); };   // largeur dessinée : piste ou goudron
    const bord = (x, z) => { let d = 99; for (const i of T.fine.near(x, z, 1)) { if (i >= R.n - 1) continue; const ux = R.x[i + 1] - R.x[i], uz = R.z[i + 1] - R.z[i], q = Math.max(0, Math.min(1, ((x - R.x[i]) * ux + (z - R.z[i]) * uz) / (ux * ux + uz * uz || 1))); d = Math.min(d, Math.hypot(x - R.x[i] - ux * q, z - R.z[i] - uz * q) - Math.min(demi(i), demi(i + 1))); } return d; };
    const v = new V(), voir = (x, y, z, m, nom) => { if (!isFinite(x + y + z)) { o.nan++; return; } const d = bord(x, z); if (d < o.pres) { o.pres = +d.toFixed(2); o.qui = nom; } if (d < m) { o.chaussee++; (o.ex ||= []).length < 6 && o.ex.push(nom + ' ' + d.toFixed(2)); } if (D.sideRoads.clearance(x, z) < 0) { o.voisine++; (o.ev ||= []).length < 6 && o.ev.push(nom + ' ' + D.sideRoads.clearance(x, z).toFixed(2)); } if (tr.maisons(x, z).some(Q => dans(Q, x, z))) o.mur++; };
    const controle = (g) => {
      for (const a of g.A) { a.obj.updateMatrixWorld(true); for (const [x, z] of [[0, 1.1], [0, -1], [0.3, 0], [-0.3, 0]]) { v.set(x, 0, z).applyMatrix4(a.obj.matrixWorld); voir(v.x, v.y, v.z, 0.05, a.kind); } { const q = a.obj.position, d = q.y - N.sol(q.x, q.z); if (d < -0.35 || d > 0.62 || (d > 0.35 && bord(q.x, q.z) > 1.7)) o.vole++; } }
      for (const q of g.P) voir(q.pos.x, q.pos.y ?? 0, q.pos.z, 0.05, q.nom); if (g.char) { g.char.updateMatrixWorld(); if (Math.abs(g.char.rotation.x) > 0.3) o.tropPenche++; for (const [x, z] of [[-0.75, 0], [0.75, 0], [-0.65, -0.8], [0.65, -0.8], [0.65, 1]]) { v.set(x, 0, z).applyMatrix4(g.char.matrixWorld); voir(v.x, v.y, v.z, 0.05, 'charrette'); } }
      if (g.type === 'camp') for (const [x, z] of [[-4.6, 2.9], [4.6, 2.9], [-3.4, -2.3], [3.4, -2.3], [2.6, 3.9], [-2.6, 3.9]]) { v.set(x, 0, z).applyMatrix4(g.O[0].matrixWorld); voir(v.x, v.y, v.z, 0.5, 'tente'); }
    };
    const cam = { position: new V() }, avant = D.nomades.scene.children.length, H = []; let k = 0;
    const camps = N.camps; N.camps = []; N.clear(); N.init();
    for (let s = 300; s < R.length - 400 && o.groupes < 70; s += 260) {
      N.force = k++ % 2 ? 'charrette' : 'caravane'; o.essais++; if (!N.spawn(s)) continue; N.next = 1e9; const g = N.G[0], d0 = g.s; o.groupes++; o[g.type]++; o.dromadaires += g.A.filter(a => a.kind === 'dromedary').length;
      for (let j = 0; j < 90; j++) { const c = Math.max(0, g.s - 60 + j); const i = Math.round(c / R.step); cam.position.set(R.x[i], R.e[i] + 1.6, R.z[i]); const t = performance.now(); N.update(j < 70 ? 1 : 0.05, g.s - 60, cam); H.push(performance.now() - t); if (j % 6 === 0) controle(g); }
      if (Math.abs(g.s - d0) > 3) o.avance++; N.clear();
    }
    N.camps = camps; o.prevus = camps.length;
    for (const c of camps) { const i = Math.round(c.s / R.step); N.next = 1e9; cam.position.set(R.x[i], R.e[i] + 1.6, R.z[i]); N.update(0.05, c.s, cam); if (!N.G.length) continue; o.camp++; N.scene.updateMatrixWorld(true); controle(N.G[0]); N.update(0, c.s + 400, cam); if (N.G.length) o.fuite++; N.clear(); }
    if (N.scene.children.length > avant + 1) o.fuite += 100; H.sort((a, b) => a - b); o.moy = +(H.reduce((a, b) => a + b, 0) / H.length).toFixed(3); o.p99 = +H[H.length * 0.99 | 0].toFixed(1);
    // sortie simulée : fréquence
    N.force = null; N.reset(0); let nb = 0, vus = new Set(); for (let s = 0; s < R.length; s += 5) { N.update(0.5, s, cam); for (const g of N.G) vus.add(g); } o.parSortie = { groupes: [...vus].filter(g => g.type !== 'camp').length, camps: [...vus].filter(g => g.type === 'camp').length, km: +(R.length / 1000).toFixed(1) }; N.clear();
    const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3; o.tri = Object.fromEntries(Object.entries(N.geo).flatMap(([n, g]) => Array.isArray(g) ? [[n, tri(g[0])]] : [[n, tri(g)]])); return o;
  });
  console.log(JSON.stringify(r));
  dit('charrettes, caravanes et campements trouvent leur place', r.charrette > 3 && r.caravane > 3 && (r.camp > 0 || r.parSortie.km < 5), `${r.charrette} charrettes, ${r.caravane} caravanes, ${r.camp} campements`);
  dit('jamais sur la chaussée ni sur une route voisine', !r.chaussee && !r.voisine, `au plus près ${r.pres} m du bord (${r.qui})`);
  dit('jamais dans un mur, posés au sol', !r.mur && !r.vole && !r.nan && !r.tropPenche); dit('ils avancent', r.avance > r.groupes * 0.8, `${r.avance} / ${r.groupes}`);
  dit('rien ne reste après leur passage', !r.fuite); dit('de temps en temps seulement', r.parSortie.groupes >= 1 && r.parSortie.groupes < r.parSortie.km / 2.4, JSON.stringify(r.parSortie));
  dit('presque rien à calculer', r.moy < 1.2 && r.p99 < 10, `${r.moy} ms par image, 99 % sous ${r.p99} ms`);
  // palmiers dattiers de l'intérieur
  const q = await sans.evaluate((vrai) => {
    const D = __dbg, P = D.palmiers, R = D.route(), T = D.terrain(), o = {}; P.setRoute(R, T, P.trottoirs, P.lamps); const A = P.tout(), tr = P.trottoirs;
    const demi = (i) => { const c = R.surf ? R.surf[i] : 0; return c >= 1 && c <= 4 ? Math.max(R.surfW[i] < 12 ? R.surfW[i] / 2 : 0, [0, 1.9, 1.7, 0.8, 2][c]) : tr.demi(i); };
    const dans = (Q, x, z) => { let c = false; for (let i = 0, j = Q.length - 1; i < Q.length; j = i++) if ((Q[i][1] > z) !== (Q[j][1] > z) && x < (Q[j][0] - Q[i][0]) * (z - Q[i][1]) / (Q[j][1] - Q[i][1]) + Q[i][0]) c = !c; return c; };
    o.n = A.length; o.route = o.mur = o.haut = o.autre = 0; for (const a of A) { let d = 99; for (const i of T.fine.near(a.x, a.z, 1)) d = Math.min(d, Math.hypot(a.x - R.x[i], a.z - R.z[i]) - demi(i)); if (d < 1 || D.sideRoads.clearance(a.x, a.z) < 0.5) o.route++; if (tr.maisons(a.x, a.z).some(Q => dans(Q, a.x, a.z))) o.mur++; if (R.e[Math.round(a.s / R.step)] > 1400) o.haut++; }
    const D2 = []; P.clear(); for (let s = 0; s < Math.min(R.length, 9000); s += 2.2) { const i = Math.round(s / R.step), t = performance.now(); P.update(R.x[i], R.z[i], 1200, true); D2.push(performance.now() - t); } D2.shift(); D2.sort((a, b) => a - b); o.moy = +(D2.reduce((a, b) => a + b, 0) / D2.length).toFixed(3); o.p99 = +D2[D2.length * 0.99 | 0].toFixed(1); return o;
  });
  dit('palmiers dattiers à l\'intérieur, jamais sur une route ni dans un mur', q.n > 5 && !q.route && !q.mur && !q.haut && q.moy < 0.6 && q.p99 < 6, JSON.stringify(q));
  // panneaux : en bois dans les villages du Maroc, nom arabe seulement s'il est dans la carte ; ordinaires dans les villes et ailleurs
  const s = await sans.evaluate((vrai) => {
    const D = __dbg, R = D.route(), T = D.terrain(), W = D.towns, o = {}; W.setRoute(R, T); const V = W.list; o.bois = V.filter(x => x.bois).length; o.sortieBois = V.filter(x => x.bois && x.exit).length; o.ville = V.filter(x => !x.bois).every(x => W.towns.find(t => t.name === x.name).imp < 3); o.pose = V.filter(x => x.bois).every(x => { const g = W.sign(x); return g.children.length >= 4 && g.children.every(m => isFinite(m.position.x + m.scale.x)); });
    if (!vrai) { R.lat0 = 42.7; R.lon0 = 9.45; W.setRoute(R, T); o.corse = W.list.filter(x => x.bois).length; } return o;
  }, !!process.env.PACK);
  dit('vieux panneaux en bois : villages du Maroc seulement', s.bois > 2 && !s.sortieBois && s.ville && s.pose && !s.corse, JSON.stringify(s));
  await b.close(); process.exit(ko ? 1 : 0);
})();
