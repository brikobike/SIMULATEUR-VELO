// Maroc (12.85, Patrick : « adapter également le style des habitations locales ») : maisons en terre ou en ciment à toit plat, jamais de
// cabane en lauzes ni de toit à pans, fenêtres hors du sol ; et les régions déjà validées gardent leurs styles.
const { chromium } = require('playwright'), path = require('path'), fs = require('fs'), os = require('os'), { execFileSync } = require('child_process');
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = fs.mkdtempSync(path.join(os.tmpdir(), 'maroc-')), S = path.join(__dirname, '../../src');
  fs.writeFileSync(D + '/e.js', `export { batiAt } from '${S}/batistyle.js'; export { lampTowns } from '${S}/nightlights.js'; export { auMaroc, fetchRegion, regionV } from '${S}/region.js';`);
  execFileSync(path.join(__dirname, '../../node_modules/.bin/esbuild'), [D + '/e.js', '--bundle', '--format=esm', '--outfile=' + D + '/m.mjs', '--loader:.webp=empty', '--loader:.bin=empty', '--log-level=error']); globalThis.location = { search: '', hostname: '' }; const { batiAt, lampTowns, auMaroc, fetchRegion, regionV } = await import(D + '/m.mjs');
  for (const [n, la, lo, alt, nom] of [['Amizmiz', 31.22, -8.25, 1000, 'atlas'], ['Toulkine', 31.1, -8.35, 1500, 'atlas'], ['Marrakech', 31.63, -8, 460, 'haouz'], ['Essaouira', 31.51, -9.76, 10, 'maroc'], ['Tanger', 35.77, -5.8, 50, 'maroc'],
    ['Tarifa', 36.02, -5.6, 10, 'andalousie'], ['Oran', 35.7, -0.64, 100, 'maghreb'], ['Tenerife', 28.3, -16.5, 1100, 'maghreb'], ['Bastia', 42.7, 9.45, 10, 'corse'], ['Bédoin', 44.12, 5.18, 300, 'provence']]) dit(`${n} : style ${nom}`, batiAt(la, lo, alt).nom === nom, batiAt(la, lo, alt).nom);
  dit('Maroc sans Canaries, Espagne ni Algérie', auMaroc(33.57, -7.6) && !auMaroc(28.1, -15.4) && !auMaroc(36.14, -5.35) && !auMaroc(34.88, -1.3));
  const bourgs = (lat0, lon0) => lampTowns({ lat0, lon0, n: 100, step: 100, x: [], z: [], places: [1, 2, 3, 4].map(imp => ({ s: imp * 2000, name: 'v' + imp, imp, typ: 0 })) }, { real: { bcell: { size: 1 }, builtAround: () => ({ big: 300, church: false }) } }).map(t => t.name).join();
  dit('lampadaires : grandes villes seulement au Maroc (pas Asni), villages gardés ailleurs', bourgs(31.22, -8.25) === 'v1' && bourgs(42.7, 9.45) === 'v1,v2,v3,v4', bourgs(31.22, -8.25) + ' / ' + bourgs(42.7, 9.45));
  // mosquées : lues au Maroc seulement
  const sq = (la, lo) => [[la, lo], [la, lo + 2e-4], [la + 1e-4, lo + 2e-4], [la + 1e-4, lo], [la, lo]].map(([lat, lon]) => ({ lat, lon })), q = [];
  const lire = async (la, lo) => { globalThis.fetch = async (u, o) => { if (o?.body) q.push(decodeURIComponent(o.body)); return { ok: true, json: async () => String(u).includes('wikidata') ? { results: { bindings: [] } } : { elements: [{ type: 'way', id: 1, tags: { building: 'yes', amenity: 'place_of_worship', religion: 'muslim' }, geometry: sq(la, lo) }] } }; }; return fetchRegion([[la, lo], [la + 0.004, lo]], {}); };
  const ma = await lire(31.22, -8.25), nl = await lire(52.1, 4.26);
  dit('mosquée dessinée au Maroc', ma.ch.length === 1 && ma.ch[0][2] === 4 && ma.v === 2 && /mosque/.test(q[0])); dit('demande inchangée ailleurs', !nl.ch.length && nl.v === 1 && !/muslim/.test(q[1]) && regionV([[42.7, 9.4]]) === 1);

  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 480, height: 270 } });
  p.on('pageerror', e => dit('erreur JavaScript', false, String(e))); p.on('console', m => { if (m.type() === 'error' && /shader|WebGLProgram/i.test(m.text())) dit('dessin', false, m.text().slice(0, 300)); });
  await p.goto(`http://localhost:${process.env.PORT || 8765}/?bati=atlas&nocafe&noregion&q=basse&tod=noon`); await p.waitForFunction(() => window.__dbg?.route() && !document.getElementById('menu').hidden, null, { timeout: 90000 });
  const r = await p.evaluate(() => {
    const T = __dbg.terrain(), R = __dbg.route(), vus = new Set(), o = { bat: 0, pans: 0, sets: {}, nan: 0, sol: 0, fen: 0, tri: 0 };
    for (let i = 0; i < R.n && o.bat < 1500; i += 20) {
      const k = Math.floor(R.x[i] / 160) + ',' + Math.floor(R.z[i] / 160); if (vus.has(k)) continue; vus.add(k); const L = T.real.buildingsIn(R.x[i], R.z[i]).map(b => ({ ...b, use: 0, h: 1 })); if (!L.length) continue; o.bat += L.length;
      const g = __dbg.bati(T, L); if (!g) continue; const P = g.attributes.position, N = g.attributes.normal, I = g.attributes.aI.array, D = g.attributes.aD.array, C = g.attributes.aCell.array; o.tri += g.index.count / 3;
      for (let v = 0; v < P.count; v++) {
        if (!isFinite(P.getX(v) + P.getY(v) + P.getZ(v))) o.nan++; const n = Math.abs(N.getY(v)); if (n > 0.05 && n < 0.98) o.pans++; const s = I[v * 4 + 1]; o.sets[s] = (o.sets[s] || 0) + 1;
        if (s < 1 || s === 8 || C[v * 2] !== 0 || C[v * 2 + 2] === 0 || C[v * 2 + 3] !== C[v * 2 + 1]) continue;
        const eh = (P.getY(v + 2) - P.getY(v + 1)) / (C[v * 2 + 5] - C[v * 2 + 3]), y0 = P.getY(v) - C[v * 2 + 1] * eh, e = D[v * 4 + 2], n2 = C[v * 2 + 2]; if (e >= D[v * 4 + 3]) continue;
        for (let k = 0; k < n2; k++) { const f = (k + 0.5) / n2; o.fen++; if (T.sample(P.getX(v) + (P.getX(v + 1) - P.getX(v)) * f, P.getZ(v) + (P.getZ(v + 1) - P.getZ(v)) * f).h > y0 + (e + 0.32) * eh) o.sol++; }
      }
    }
    return o;
  });
  console.log(JSON.stringify(r)); dit('toits plats seulement, ni pans ni lauzes', r.bat > 300 && !r.pans); dit('maisons de terre et maisons récentes', r.sets[6] > 500 && r.sets[7] > 500); dit('fenêtres hors du sol, géométrie saine', r.fen > 500 && !r.sol && !r.nan);
  const m = await p.evaluate(() => { const C = __dbg.churches; C.list = C.list.slice(0, 3).map(o => ({ ...o, k: 4 })); C.build(__dbg.terrain(), false); let nan = 0; for (const q of C.group.children) for (const v of q.geometry.attributes.position.array) if (!isFinite(v)) nan++; return { n: C.list.length, nan, mats: new Set(C.group.children.map(q => q.material)).size }; });
  dit('mosquées dessinées, quatre matières au plus', m.n === 3 && !m.nan && m.mats <= 4);
  await b.close(); fs.rmSync(D, { recursive: true }); process.exit(ko ? 1 : 0);
})();
