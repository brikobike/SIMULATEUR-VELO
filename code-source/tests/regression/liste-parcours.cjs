// « Mes parcours » (12.95, Patrick : « afficher tous les parcours sans avoir besoin de scroller », « adapter à chaque taille d'écran ») :
// pas de zone qui défile à part, rien ne déborde ni ne se chevauche, tout tient d'un coup sur un écran de PC. LOT=pc, grand ou tel : une partie. CAPT=dossier : captures.
const { chromium } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/?tod=noon&sea=summer`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const ECRANS = [['tel-etroit', 320, 640, 1], ['telephone', 390, 780, 1], ['tel-paysage', 844, 390, 1], ['tablette', 820, 1180, 1], ['tablette-paysage', 1180, 820, 1], ['portable', 1366, 768], ['pc', 1920, 950, 0, 1], ['pc-plein-ecran', 1920, 1080, 0, 1], ['grand', 2560, 1300, 0, 1], ['4k', 3840, 2160, 0, 1]];
const noms = ['BikingMan Maroc 2027', 'BikingMan 555 Maroc 2027', 'Le Touquet - La Napoule', 'Mont Ventoux par Bédoin', 'BikingMan Corsica', 'Alpe d\'Huez', 'Tour du Mont-Blanc', 'Col du Galibier et du Télégraphe', 'San Bernardino', 'Gravel Camargue', 'Route des Grandes Alpes', 'Calanques de Piana', 'Col de la Bonette', 'Vercors'];
const liste = [];
noms.forEach((nom, i) => { const tot = [20, 11, 53, 0, 11, 0, 4][i] || 0, km = 40 + i * 37;
  if (!tot) liste.push({ id: 'e' + i, name: nom, kind: 'pack', km, dplus: 900 + i * 210, at: 1e12 - i });
  for (let n = 1; n <= tot; n++) liste.push({ id: `e${i}-${n}`, name: `${nom} (${n}/${tot})`, kind: 'pack', km: 50, dplus: 640, at: 1e12 - i, serie: { id: 's' + i, n, total: tot, km0: (n - 1) * 50, km_total: tot * 50, nom } }); });
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  for (const mobile of /^(pc|grand)$/.test(process.env.LOT) ? [0] : process.env.LOT === 'tel' ? [1] : [0, 1]) {
    const c = await b.newContext({ viewport: { width: mobile ? 390 : 1920, height: mobile ? 780 : 1080 }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: D && mobile ? 2 : 1, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e)));
    const pret = () => p.waitForFunction(() => window.__rideMap && !document.getElementById('menu').hidden, null, { timeout: 90000 });
    await p.goto(URL0); await pret();
    await p.evaluate((l) => new Promise((oui, non) => { const r = indexedDB.open('simvelo', 1); r.onupgradeneeded = () => r.result.createObjectStore('packs'); r.onerror = () => non(r.error); r.onsuccess = () => { const x = r.result.transaction('packs', 'readwrite'); x.objectStore('packs').put(l, 'libindex'); x.oncomplete = () => { r.result.close(); oui(); }; }; }), liste);
    await p.reload(); await pret();
    // décor 3D ralenti derrière le menu (sans carte graphique il occupe tout le processeur en 4K)
    await p.evaluate(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 1500); document.querySelector('.mnav [data-tab=parcours]').click(); });
    // + le Cap Corse, + le Nouvel An jusqu'au 31 janvier 2027
    await p.waitForFunction((n) => document.querySelectorAll('#lib .libname').length === n, noms.length + 1 + (Date.now() < Date.UTC(2027, 1, 1) ? 1 : 0), { timeout: 30000 });
    for (const [nom, width, height, tel, entier] of ECRANS) {
      if (!!tel !== !!mobile || process.env.LOT && !tel && (width > 2000) !== (process.env.LOT === 'grand')) continue;
      await p.setViewportSize({ width, height });
      for (const ouvert of [false, true]) {
        if (ouvert) { await p.evaluate(() => document.querySelector('.trtete').click()); await p.waitForSelector('.trliste'); } await p.evaluate(() => { document.querySelector('#menu .mbody').scrollTop = 0; }); await p.waitForTimeout(400);
        const m = await p.evaluate(() => {
          const lib = document.getElementById('lib'), R = (e) => e.getBoundingClientRect(), it = [...lib.children], v = [];
          const L = R(lib); for (const i of it) { const r = R(i), k = [...i.querySelectorAll('.libname,.libcur,.trtete,.librow button')].map(e => [e, R(e)]);
            for (const [e, q] of k) if (e.getClientRects().length) if (q.left < r.left - 1 || q.right > r.right + 1 || q.bottom > r.bottom + 1 || e.scrollWidth > e.clientWidth + 2 && e.clientWidth) v.push('déborde ' + e.className + ' ' + e.textContent);
            for (let a = 0; a < k.length; a++) for (let b = a + 1; b < k.length; b++) { const x = k[a][1], y = k[b][1]; if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) v.push('chevauche ' + k[a][0].textContent + ' / ' + k[b][0].textContent); }
            if (r.right > L.right + 1) v.push('sort de la liste'); }
          const body = document.querySelector('#menu .mbody');
          return { v, defile: lib.scrollHeight - lib.clientHeight, cache: getComputedStyle(lib).overflowY, large: body.scrollWidth - body.clientWidth, bas: Math.max(...it.map(i => R(i).bottom)), fin: R(body).bottom, col: new Set(it.map(i => Math.round(R(i).left))).size };
        });
        const n = `${nom} ${width}×${height}${ouvert ? ', tronçons ouverts' : ''}, ${m.col} colonne(s)`;
        ok(n + ' : ni défilement à part, ni débordement', !m.v.length && m.defile <= 1 && m.large <= 0, m);
        if (entier && !ouvert) ok(n + ' : tous les parcours visibles d\'un coup', m.bas <= m.fin, m);
        if (D) await p.screenshot({ path: `${D}/${nom}${ouvert ? '-troncons' : ''}.png` });
        if (ouvert) { await p.evaluate(() => document.querySelector('.trtete').click()); await p.waitForFunction(() => !document.querySelector('.trliste')); }
      }
    }
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
