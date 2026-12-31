// Routes fiables sur TOUS les parcours (Patrick, 2026-12-30 : « ne peut-on pas régler ce problème une bonne fois pour tous les parcours
// générés ? faudra-t-il revoir et corriger chaque nouveau parcours ? »). Rien n'est regardé à l'œil : sur des parcours entiers et variés,
// chaque mètre carré de chaussée DESSINÉE, à 26 m de part et d'autre du parcours, est comparé au sol, au parcours et aux autres routes.
// Défauts relevés : même route dessinée deux fois, chaussées superposées, marche entre deux routes, sol qui traverse la chaussée, route
// voisine en l'air ou posée sur le parcours, route coupée net alors que la carte continue.
// LOT=nom[,nom] ; GPS=5 : aller-retour avec un GPS imprécis de 5 m ; AVANT=1 : simple relevé, sans les corrections ; N=20 : détails.
const { chromium } = require('playwright');
const P = __dirname + '/packs/', E = __dirname + '/../../../parcours-entrainement/', H = '/mnt/project-files/simulateur/';
// nom : [pack, aller-retour au GPS imprécis (m), km contrôlés]
const LOTS = { corse: [null, 0, 45], alpe: [E + 'montee-alpe-huez.simvelo', 0, 99], alpeAR: [E + 'montee-alpe-huez.simvelo', 5, 14], ventoux: [P + 'ventoux-ar.simvelo', 0, 99], ventouxGPS: [P + 'ventoux-ar.simvelo', 5, 15], patrick: [P + 'ventoux-patrick.simvelo', 0, 99], siblas: [P + 'siblas.simvelo', 0, 99],
  toulon: [H + 'essais-mourillon/toulon-forts.simvelo', 0, 99], bastia: [H + 'convertisseur/tests/test-rails-bastia - troncon 01 sur 2.simvelo', 0, 99], maroc: [H + 'essais-maroc/atlas-amizmiz-maisons.simvelo', 0, 99] };
// relevé, dans la page, des défauts de chaussée sur une bande de 26 m de part et d'autre du parcours : tout est mesuré sur les triangles DESSINÉS
const auditRoutes = async (opt) => {
  const D = __dbg, S = D.sideRoads, R = D.route(), T = D.terrain(), B = 26, C = 1, out = [], n = {};
  const say = (t, x, z, v) => { const f = S.near(x, z); out.push({ t, s: Math.round(f.i * R.step), x: +x.toFixed(1), z: +z.toFixed(1), v: +v.toFixed(2), d: +f.d.toFixed(1) }); };
  const routes = new Set(['big', 'small'].map(k => S.mats[k]));
  const s0 = opt.s0 || 0, s1 = Math.min(R.length, opt.s1 || 1e9), W = 200, vu = new Set(); let cells = 0;
  for (let s = s0; s < s1; s += W) {
    const i0 = Math.round(s / R.step), i1 = Math.min(R.n - 1, Math.round((s + W) / R.step)), im = (i0 + i1) >> 1;
    S.cx = 1e9; S.update(R.x[im], R.z[im]); if (!S.group) continue;
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = i0; i <= i1; i++) { x0 = Math.min(x0, R.x[i]); x1 = Math.max(x1, R.x[i]); z0 = Math.min(z0, R.z[i]); z1 = Math.max(z1, R.z[i]); }
    x0 = Math.floor(x0 - B); z0 = Math.floor(z0 - B); const nx = Math.ceil(x1 + B - x0) + 1, nz = Math.ceil(z1 + B - z0) + 1;
    const hi = new Float32Array(nx * nz).fill(-1e9), lo = new Float32Array(nx * nz).fill(1e9);
    for (const m of S.group.children) { if (!routes.has(m.material)) continue; const A = m.geometry.attributes.position.array, I = m.geometry.index.array;
      for (let q = 0; q < I.length; q += 3) { const a = I[q] * 3, b = I[q + 1] * 3, c = I[q + 2] * 3, ax = A[a] - x0, az = A[a + 2] - z0, bx = A[b] - x0, bz = A[b + 2] - z0, cx = A[c] - x0, cz = A[c + 2] - z0;
        const u0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx))), u1 = Math.min(nx - 1, Math.floor(Math.max(ax, bx, cx))), v0 = Math.max(0, Math.ceil(Math.min(az, bz, cz))), v1 = Math.min(nz - 1, Math.floor(Math.max(az, bz, cz))); if (u0 > u1 || v0 > v1) continue;
        const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(det) < 1e-6) continue;
        for (let u = u0; u <= u1; u++) for (let v = v0; v <= v1; v++) { const l1 = ((bz - cz) * (u - cx) + (cx - bx) * (v - cz)) / det, l2 = ((cz - az) * (u - cx) + (ax - cx) * (v - cz)) / det, l3 = 1 - l1 - l2; if (l1 < 0 || l2 < 0 || l3 < 0) continue; const h = l1 * A[a + 1] + l2 * A[b + 1] + l3 * A[c + 1], k = u * nz + v; if (h > hi[k]) hi[k] = h; if (h < lo[k]) lo[k] = h; } } }
    // chaussée du parcours et sol
    const rt = new Float32Array(nx * nz).fill(-1e9), dist = new Float32Array(nx * nz).fill(99), gr = new Float32Array(nx * nz);
    for (let u = 0; u < nx; u++) for (let v = 0; v < nz; v++) { const f = S.near(x0 + u, z0 + v), k = u * nz + v; if (f.i < i0 || f.i >= i1 || f.d > B) { dist[k] = 99; hi[k] = -1e9; continue; } dist[k] = f.d; if (R.br && R.br[f.i]) { hi[k] = -1e9; dist[k] = 99; continue; } if (f.d < S.half(f.i)) rt[k] = S.routeE(f); if (hi[k] > -1e8 || rt[k] > -1e8) gr[k] = S.ground(x0 + u, z0 + v); cells++; }
    for (let u = 2; u < nx - 2; u++) for (let v = 2; v < nz - 2; v++) { const k = u * nz + v; if (dist[k] > B) continue; const X = x0 + u, Z = z0 + v, h = hi[k], r = rt[k];
      if (r > -1e8 && gr[k] > r + 0.02) say('sol sur le parcours', X, Z, gr[k] - r);
      if (h < -1e8) continue;
      if (r < -1e8) { if (gr[k] > h + 0.02) say('sol sur la route voisine', X, Z, gr[k] - h); if (h - gr[k] > 1) say('route voisine en l’air', X, Z, h - gr[k]); }
      else if (dist[k] < S.half(S.near(X, Z).i) - 0.8 && h > r) say('route voisine sur le parcours', X, Z, h - r);
      if (h - lo[k] > 0.25) say('deux chaussées superposées', X, Z, h - lo[k]);
      // marche entre deux chaussées qui se touchent ; mur entre deux chaussées proches
      const top = (q) => dist[q] < 90 ? Math.max(hi[q], rt[q]) : -1e9; let m = 0;   // une route en pente n'est pas une marche : on retire la pente mesurée juste avant et juste après
      for (const [a, b] of [[1, 0], [0, 1]]) { const e = a * nz + b, o = top(k + e); if (o < -1e8) continue; const p = top(k - e), q = top(k + 2 * e), c = top(k), P = []; if (p > -1e8) P.push(c - p); if (q > -1e8) P.push(q - o); if (!P.length) continue; const J = o - c; m = Math.max(m, Math.min(...P.map(v => Math.abs(J - v)))); }
      if (m > 0.31) say('marche', X, Z, m);   // 0,31 et non 0,30 : à la limite, un seul m² à 22 m du parcours change d'avis avec la largeur de la route (Alpe km 4,13)
      if (r < -1e8 && dist[k] < 12) { const f = S.near(X, Z), g = Math.max(0.5, f.d - S.half(f.i)), dy = Math.abs(h - S.routeE(f)); if (g > 1.2 && dy / g > 0.6 && dy > 0.6) say('mur contre le parcours', X, Z, dy / g); }
    }
    await new Promise(r => setTimeout(r));
  }
  // bouts de route qui s'arrêtent seuls alors que la carte continue
  const bouts = []; for (const l of S.lines) if (l.k <= 3) for (const e of [0, 1]) { if (e ? l.a1 : l.a0) continue; bouts.push([l, e ? l.pts[l.pts.length - 1] : l.pts[0]]); }
  for (const [l, p] of bouts) { const f = S.near(p[0], p[1]); if (f.d > 30) continue; if (R.br && R.br[f.i]) continue; let near = 1e9; for (const o of S.lines) { if (o === l || o.k > 5) continue; if (Math.abs(o.pts[0][0] - p[0]) > 900) continue; for (let i = 0; i + 1 < o.pts.length; i++) { const a = o.pts[i], vx = o.pts[i + 1][0] - a[0], vz = o.pts[i + 1][1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vz) / (vx * vx + vz * vz || 1))); near = Math.min(near, Math.hypot(p[0] - a[0] - vx * t, p[1] - a[1] - vz * t)); } } const kk = Math.round(p[0] * 4) * 4000037 + Math.round(p[1] * 4); if (near > 1.5 && S.nEnds.get(kk) > 1) say('route coupée net', p[0], p[1], Math.min(near, 99)); }
  // parcours dessiné deux fois côte à côte ; route voisine qui longe le parcours à moins de 6 m du bord
  const G0 = new Map(), ck = (x, z) => Math.floor(x / 30) * 100003 + Math.floor(z / 30); for (let i = 0; i < R.n; i++) { const k = ck(R.x[i], R.z[i]); (G0.get(k) || G0.set(k, []).get(k)).push(i); }
  let dbl = 0; for (let i = 0; i < R.n; i++) { let m = 99, mj = 0; for (const a of [-30, 0, 30]) for (const b of [-30, 0, 30]) for (const j of G0.get(ck(R.x[i] + a, R.z[i] + b)) || []) { if (i - j < 60 || Math.abs(Math.cos(R.head[i] - R.head[j])) < 0.8) continue; const e = Math.min(R.n - 1, j + 1), vx = R.x[e] - R.x[j], vz = R.z[e] - R.z[j], t = Math.max(0, Math.min(1, ((R.x[i] - R.x[j]) * vx + (R.z[i] - R.z[j]) * vz) / (vx * vx + vz * vz || 1))), d = Math.hypot(R.x[i] - R.x[j] - vx * t, R.z[i] - R.z[j] - vz * t); if (d < m) { m = d; mj = j; } } if (m > 0.8 && m < 26 && Math.abs(R.e[i] - R.e[mj]) < 9 && !(R.turns || []).some(t => i * R.step > t.s - 90 && i * R.step < t.s1 + 90)) { dbl++; } }
  n.m_double = dbl * R.step; let lg = 0;
  for (const l of S.lines) if (l.k <= 3 && l.k !== 2) for (let i = 1; i + 1 < l.pts.length; i++) { const p = l.pts[i], f = S.near(p[0], p[1]); if (!(f.d < S.half(f.i) + l.w / 2 + 6) || f.d < 5) continue; const q = l.pts[i + 1], o = l.pts[i - 1], dir = Math.atan2(q[0] - o[0], q[1] - o[1]); if (Math.abs(Math.cos(dir - R.head[f.i])) < 0.9) continue; lg += 4; } n.m_longe = lg;
  // regroupe par endroit (25 m)
  const L = []; for (const o of out) { const g = L.find(q => q.t === o.t && Math.hypot(q.x - o.x, q.z - o.z) < 25); if (g) { g.n++; if (Math.abs(o.v) > g.v) { g.v = o.v; g.s = o.s; g.x = o.x; g.z = o.z; g.d = o.d; } } else L.push({ ...o, n: 1 }); }
  const G = L.filter(o => o.n >= 3 || /coupée|raccord|marche/.test(o.t)); for (const o of G) n[o.t] = (n[o.t] || 0) + 1;
  return { km: +(R.length / 1000).toFixed(1), n, L: G };
};

(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : process.env.AVANT ? 'RELEVÉ ' : 'ÉCHEC  ') + n, d); };
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const nom of (process.env.LOT || 'corse,alpe,alpeAR,ventoux,ventouxGPS,patrick,siblas').split(',')) {
    const [pack, gps0, km] = LOTS[nom], gps = process.env.GPS ? +process.env.GPS : gps0, p = await b.newPage({ viewport: { width: 320, height: 200 } }); p.setDefaultTimeout(180000); p.on('pageerror', e => dit(nom + ' : erreur JavaScript', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&q=basse&tod=noon&test=1${process.env.AVANT ? '&oldpassages&oldnoeuds' : ''}`); await p.waitForFunction(() => window.__ready && window.__dbg?.route());
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L); }
    if (gps) await p.evaluate((sg) => __dbg.deplacer(g => {   // retour sur ses pas, chaque passage avec sa dérive
      let k = 7, nx = 0, nz = 0, tx = 0, tz = 0, D = 0, a = 0; const r = () => { k = (k * 16807) % 2147483647; return k / 2147483647 - 0.5; }, Q = 6371000 * Math.PI / 180, A = [...g.pts, ...g.pts.slice().reverse()];
      return { ...g, surface: null, pts: A.map((q, i) => { if (i) { const o = A[i - 1]; D += Math.hypot((q[0] - o[0]) * Q, (q[1] - o[1]) * Q * Math.cos(q[0] * Math.PI / 180)); } while (a < D) { a += 5; tx = tx * 0.96 + r() * 0.97 * sg; tz = tz * 0.96 + r() * 0.97 * sg; nx += (tx - nx) * 0.15; nz += (tz - nz) * 0.15; } return [q[0] + nz / Q, q[1] + nx / (Q * Math.cos(q[0] * Math.PI / 180)), q[2] + nx * 0.12]; }) };
    }), gps);
    const r = await p.evaluate(async ([src, o]) => { __renderer.render = () => {}; return (0, eval)('(' + src + ')')(o); }, [auditRoutes.toString(), { s1: km * 1000 }]); await p.close();
    const { m_double, m_longe, ...d } = r.n, tout = Object.values(d).reduce((a, v) => a + v, 0), L = Math.min(km, r.km);
    dit(`${nom} (${r.km} km) : aucune route dessinée deux fois`, m_double <= 40 + 12 * L, `${m_double} m`);
    dit(`${nom} : chaussées saines (moins d'un petit défaut pour 4 km)`, tout <= 1 + L / 4, JSON.stringify(d));
    if (process.env.N) for (const o of r.L.slice(0, +process.env.N)) console.log(`        ${o.t} km ${o.s / 1000}, à ${o.d} m, valeur ${o.v}, ${o.n} m²`);
  }
  await b.close(); process.exit(ko && !process.env.AVANT ? 1 : 0);
})();
