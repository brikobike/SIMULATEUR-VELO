// Patrick, 2026-12-30, descente de la Lombarde (parcours des 7 Majeurs) : épingles en angle vif, cycliste hors de l'image dans le
// virage, chevet d'une église posé sur la chaussée. Essayé sur l'Alpe d'Huez à l'envers (en descente, comme la vidéo) et en Corse.
const { chromium } = require('playwright');
const LOT = process.env.LOT || 'epingles,corse,pierre';
(async () => {
  let ko = 0; const dit = (n, ok, d = '') => { if (!ok) ko++; console.log((ok ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ouvre = async (qs, pack) => {
    const p = await br.newPage({ viewport: { width: 330, height: 640 } }); p.on('pageerror', e => dit('erreur JavaScript', false, String(e)));
    await p.addInitScript(() => { const r = window.requestAnimationFrame.bind(window); let v = 0, l = -1; window.__on = false;   // horloge à 30 images par seconde, même sur une machine lente
      window.requestAnimationFrame = c => r(t => { if (!window.__on) { v = l = t; return c(t); } if (t !== l) { l = t; v += 1000 / 30; } c(v); }); });
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?nocafe&noregion&q=basse&tod=noon&wx=sun${pack ? '' : '&test=83&p=0'}${qs}`); await p.waitForFunction(pack => pack ? window.__dbg?.route() && !document.getElementById('menu').hidden : window.__ready, !!pack, { timeout: 180000 });
    if (pack) { const L = await p.evaluate(() => __dbg.route().length); await p.setInputFiles('#gpxfile', pack); await p.waitForFunction(l => Math.abs(__dbg.route().length - l) > 5, L, { timeout: 180000 });
      await p.evaluate(() => __dbg.deplacer(g => ({ ...g, surface: null, pts: g.pts.slice().reverse() }))); }
    return p;
  };
  const alpe = __dirname + '/../../../parcours-entrainement/montee-alpe-huez.simvelo';
  const rayons = (p) => p.evaluate(() => { const R = __dbg.route(), o = [], T = [0], cap = i => Math.atan2(R.x[i + 1] - R.x[i], R.z[i + 1] - R.z[i]); let last = -99;
    for (let i = 1; i < R.n - 1; i++) { let d = cap(i) - cap(i - 1); d -= 2 * Math.PI * Math.round(d / 2 / Math.PI); T.push(T[i - 1] + d); }
    for (let i = 6; i < R.n - 18; i++) if (Math.abs(T[i + 6] - T[i - 6]) > 2.1 && i - last > 20) { let b = i; for (let k = i; k < i + 10; k++) if (Math.abs(T[k + 6] - T[k - 6]) > Math.abs(T[b + 6] - T[b - 6])) b = k;
      let r = 1e9; for (let k = b - 6; k <= b + 6; k++) r = Math.min(r, Math.hypot(R.x[k + 1] - R.x[k], R.z[k + 1] - R.z[k]) / Math.abs(T[k] - T[k - 1])); o.push([b * R.step, r]); last = b; }
    return { o, L: R.length, up: R.up, down: R.down }; });
  const lot = {
    async epingles() {
      const p0 = await ouvre('&oldepingles', alpe), a = await rayons(p0); await p0.close();
      const p = await ouvre('', alpe), b = await rayons(p), min = (q) => Math.min(...q.o.map(v => v[1]));
      dit("Alpe d'Huez : aucune épingle ne tourne sur moins de 8 m", b.o.length >= 20 && min(b) >= 8 && min(a) < 3, `${b.o.length} épingles, la plus serrée ${min(a).toFixed(1)} → ${min(b).toFixed(1)} m`);
      dit('longueur et dénivelé du parcours inchangés', a.L === b.L && Math.abs(a.up - b.up) < 0.5 && Math.abs(a.down - b.down) < 0.5, `${a.L} m, ${a.down.toFixed(0)} m`);
      await p.click('#go'); await p.waitForFunction(() => __dbg.bike.s > 1, null, { timeout: 90000 });
      const r = await p.evaluate(async (L) => {
        __renderer.render = () => {}; __on = true; const B = __dbg.bike, cam = __cam, v = 16.7; let hors = 0, sous = 0, n = 0, pire = 0;   // 60 km/h, sans dessiner
        for (const [s] of L) { let x = s - 40, k = 0; B.s = x; B.v = v;
          await new Promise(ok => { const f = () => { const o = __dbg.rider.position.clone(); o.y += 0.9; cam.updateMatrixWorld(); const w = o.project(cam);
            if (++k > 25) { n++; pire = Math.max(pire, Math.abs(w.x)); if (Math.abs(w.x) > 0.9 || w.z >= 1) hors++; if (cam.position.y < __dbg.terrain().sample(cam.position.x, cam.position.z).h + 0.9) sous++; }
            x += v / 30; if (x > s + 38) return ok(); B.s = x; B.v = v; requestAnimationFrame(f); }; requestAnimationFrame(f); }); }
        return { hors, sous, n, pire }; }, [1, 3, 11].map(k => b.o[k]));
      dit("à 60 km/h dans les épingles, le cycliste reste à l'image (téléphone droit)", r.n > 200 && r.hors === 0 && r.sous === 0, JSON.stringify(r));
      await p.close();
    },
    mesure: (p, poser) => p.evaluate((poser) => {
        const C = __dbg.churches, T = __dbg.terrain(), R = __dbg.route(); let posees = C.list.length;
        if (poser) {   // églises dont la nef finit juste au bord de la route, chevet tourné vers elle, comme à Vinadio
          const kx = Math.cos(R.lat0 * Math.PI / 180) * 111320, L = [];
          for (let i = 60; i < R.n - 60; i += 120) { const px = -Math.cos(R.head[i]), pz = Math.sin(R.head[i]), q = px < 0 ? 1 : -1, d = 4.6 + 11; const x = R.x[i] + px * d * q, z = R.z[i] + pz * d * q; L.push([R.lat0 - z / 110540, R.lon0 + x / kx, 1, Math.atan2(pz, px), 22, 10, 9]); }
          C.maskFor(L, R, T); C.build(T, false); posees = L.length;
        }
        let pres = 99, n = 0; const mauvais = new Set();
        for (const m of C.group.children) { const P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const d = T.axisDist(P.getX(i), P.getZ(i)); if (d > 12) continue;
          const g = T.sample(P.getX(i), P.getZ(i)).h; if (P.getY(i) > g + 4.5 || P.getY(i) < g) continue; n++; pres = Math.min(pres, d); if (d < 4) { let b = 0, bd = 1e9; C.list.forEach((o, k) => { const e = Math.hypot(o.x - P.getX(i), o.z - P.getZ(i)); if (e < bd) { bd = e; b = k; } }); mauvais.add(b); } } }
        return { posees, gardees: C.list.length, plats: C.list.filter(o => o.plat).length, touchent: mauvais.size, pres: +pres.toFixed(2), n, ou: [...mauvais].map(k => C.list[k]) }; }, poser),
    async corse() {
      const mesure = lot.mesure, c0 = await ouvre('&oldbord'), a = await mesure(c0); await c0.close(); const c = await ouvre(''), b = await mesure(c); await c.close();
      dit("Cap Corse : aucune église sur l'accotement, aucune perdue", b.touchent === 0 && b.gardees >= a.gardees, JSON.stringify([a, b]));
    },
    async pierre() {
      const mesure = lot.mesure, d0 = await ouvre('&oldbord', alpe), e = await mesure(d0, true); await d0.close(); const d = await ouvre('', alpe), f = await mesure(d, true); await d.close();
      dit("églises de pierre, chevet vers la route : plus une seule sur la chaussée", e.touchent > 3 && f.touchent === 0 && f.gardees >= e.gardees * 0.95, JSON.stringify([e, f]));
    },
  };
  for (const l of LOT.split(',')) await lot[l]();
  await br.close(); process.exit(ko ? 1 : 0);
})();
