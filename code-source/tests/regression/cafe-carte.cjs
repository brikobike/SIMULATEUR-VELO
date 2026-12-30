// 13.30 (Patrick, copain sur les 7 Majeurs, « je n'arrive pas à avoir la carte réelle ») : la carte du café et la grande carte
// gardent un vrai fond en Italie, où l'IGN n'a plus de tuile de près ; en France, le fond reste celui de l'IGN.
// Tuiles fausses et unies, sans réseau : IGN France vert, IGN de loin jaune, IGN blanc près de la frontière, OpenStreetMap bleu. CAPT=dossier : captures.
const { chromium } = require('playwright');
const BASE = `http://localhost:${process.env.PORT || 8765}`, CAPT = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const LIEUX = { Vinadio: [44.31, 7.17, 0], Sampeyre: [44.58, 7.19, 0], Larche: [44.45, 6.85, 1], Corse: [42.7, 9.43, 1] };
const svg = (coul) => `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="${coul}"/></svg>`;
const COUL = { france: '#00a000', loin: '#e0c000', blanc: '#ffffff', osm: '#0050e0' };
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const essai = async (nom, { osm = true, page = 'cafe' } = {}) => {
    const [la, lo, fr] = LIEUX[nom], c = await b.newContext({ viewport: { width: 360, height: 754 }, deviceScaleFactor: CAPT ? 2 : 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    const H = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': '*' };
    const image = (r, k) => r.fulfill({ status: 200, headers: H, contentType: 'image/svg+xml', body: svg(COUL[k]) });
    await c.route('https://data.geopf.fr/**', (r) => { const u = new URL(r.request().url()), z = +u.searchParams.get('TILEMATRIX'), photo = /ORTHO/.test(u.searchParams.get('LAYER'));
      if (z <= (photo ? 12 : 13)) return image(r, 'loin'); if (fr) return image(r, 'france');
      return nom === 'Vinadio' ? image(r, 'blanc') : r.fulfill({ status: 404, headers: H, body: '' }); });
    await c.route('https://tile.openstreetmap.org/**', (r) => osm ? image(r, 'osm') : r.abort());
    const trace = Array.from({ length: 60 }, (_, i) => [la + (i - 20) * 0.002, lo, i * 0.222]);
    const seance = { plateforme: 'pc', appareil: 'z', parcours: 'Les 7 Majeurs', km: 4.44, km_total: 13.1, watts: 200, kmh: 0, fc: 140, depuis_min: 9, en_cours: true, il_y_a_s: 2, debut: Date.now() / 1000 - 600, lat: la, lon: lo, carte: true };
    await c.route('https://convertir.briko-bike.com/**', (r) => { const p = new URL(r.request().url()).pathname, J = (x) => r.fulfill({ status: 200, headers: H, contentType: 'application/json', body: JSON.stringify(x) });
      if (p.includes('/direct')) return J({ pseudo: 'Patrick', ma_seance: null, copains_en_route: 1, copains: [{ pseudo: 'Marco', seance, derniere: null }], demandes: [], envoyees: [], bloques: [], mes_sorties: [], comptoir: 0 });
      if (p.includes('/trace/')) return J({ trace }); if (p.includes('/fil/')) return J({ seance, messages: [] }); return J({ ok: true, copains: [], posts: [], parcours: [] }); });
    await c.addInitScript(() => { localStorage.setItem('simvelo:jeton', 'J'); localStorage.setItem('simvelo:secu', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); localStorage.setItem('simvelo:cafeSuivis', '["Marco"]'); });
    const p = await c.newPage(); p.setDefaultTimeout(90000); p.on('pageerror', (e) => ok(nom + ' : page sans erreur', false, e.message));
    // part de chaque fond dans la carte affichée
    const fonds = (sel) => p.evaluate(({ sel, COUL }) => { const v = document.querySelector(sel), d = v.getContext('2d').getImageData(0, 0, v.width, v.height).data, n = {}; let t = 0;
      const K = Object.entries(COUL).map(([k, h]) => [k, [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))]);
      for (let i = 0; i < d.length; i += 4 * 37) { t++; for (const [k, q] of K) if (Math.abs(d[i] - q[0]) + Math.abs(d[i + 1] - q[1]) + Math.abs(d[i + 2] - q[2]) < 12) n[k] = (n[k] || 0) + 1; }
      for (const k in n) n[k] = Math.round(n[k] / t * 100); return n; }, { sel, COUL });
    const attendre = async (sel, k) => { let f; for (let i = 0; i < 40; i++) { f = await fonds(sel); if ((f[k] || 0) > 60) break; await p.waitForTimeout(250); } return f; };
    const cap = async (n) => { if (CAPT) await p.screenshot({ path: `${CAPT}/${n}.png` }); };
    if (page === 'grande') {
      await p.addInitScript(() => { const I = window.Image; window.Image = function (...a) { const im = new I(...a); im.crossOrigin = 'anonymous'; return im; }; });   // sinon la toile ne se relit pas
      await p.goto(BASE + '/?tod=noon&nocafe=1'); await p.waitForFunction(() => window.__routeMap && document.getElementById('boot').hidden);
      await p.evaluate((t) => window.__routeMap(t.map(q => [q[0], q[1], 1000]), { name: 'Essai' }), trace.slice(18, 24));
      const f = await attendre('#rmapCv', fr ? 'france' : 'osm'), a = await p.textContent('#rmapAtt'); await cap('grande-' + nom);
      ok(`grande carte à ${nom} : fond ${fr ? 'IGN' : 'OpenStreetMap'}`, (f[fr ? 'france' : 'osm'] || 0) > 60 && !(f.blanc > 20) && (fr ? /IGN/ : /OpenStreetMap/).test(a), [f, a]);
    } else {
      await p.goto(BASE + '/cafe.html'); await p.waitForSelector('.cmap canvas');
      const att = () => p.textContent('.cmap .att'), veut = fr ? 'france' : osm ? 'osm' : 'loin';
      const f = await attendre('.cmap canvas', veut), a = await att(); await p.evaluate(() => document.querySelector('.cmap').scrollIntoView()); await cap(`cafe-${nom}${osm ? '' : '-sans-osm'}`);
      ok(`café, copain à ${nom}${osm ? '' : ', OpenStreetMap injoignable'} : vrai fond de carte (${veut})`, (f[veut] || 0) > 60 && !(f.blanc > 20), f);
      ok(`café, ${nom}${osm ? '' : ', sans OpenStreetMap'} : source de la carte juste`, (veut === 'osm' ? /OpenStreetMap/ : /IGN/).test(a), a);
      if (osm) { await p.click('.cmap [data-a=lay]'); const v = fr ? 'france' : 'loin', g = await attendre('.cmap canvas', v); ok(`café, ${nom} : bouton photo`, (g[v] || 0) > 60 && /photos/.test(await att()), g); }
      if (nom === 'Vinadio' && osm) {   // onglet vu vide sur le Samsung : jamais transparent, l'entrée ne rejoue pas
        await p.evaluate(() => document.querySelector('#nav [data-v=copains]').click()); const o = await p.evaluate(() => { document.querySelector('#nav [data-v=direct]').click(); return [...document.getElementById('main').children].map(e => getComputedStyle(e).opacity); });
        await p.waitForTimeout(700); const k = await p.evaluate(() => document.getElementById('main').className);
        ok('retour sur « En direct » : contenu visible tout de suite, animation finie', o.length > 1 && o.every(v => v === '1') && !/de-/.test(k), [o, k]);
      }
    }
    await c.close();
  };
  await Promise.all([essai('Vinadio'), essai('Sampeyre'), essai('Larche'), essai('Corse'), essai('Sampeyre', { osm: false })]);
  await Promise.all([essai('Vinadio', { page: 'grande' }), essai('Larche', { page: 'grande' })]);
  await b.close(); console.log(ko ? `${ko} ÉCHEC(S)` : 'TOUT EST BON'); process.exit(ko ? 1 : 0);
})();
