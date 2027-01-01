// Drapeaux de nationalité à côté des noms (demande de Patrick, 2026-12-28) : choix du pays (ou aucun), pays de connexion tant que rien n'est choisi (2027-01-01), envoi au groupe,
// affichage au-dessus des cyclistes, dans la liste, dans les courses et au café ; rien ne casse avec une ancienne appli ou un ancien serveur.
// Serveur simulé. CAPT=dossier : captures.
const { chromium, devices } = require('playwright');
const URL0 = `http://localhost:${process.env.PORT || 8765}/`, D = process.env.CAPT;
let ko = 0; const ok = (n, v, d = '') => { if (!v) ko = 1; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : JSON.stringify(d)); };
const envois = [], recu = []; let vieux = false, ici = 'ch', nPays = 0, s0 = 0, pairs = [];
const T = Date.now() / 1000;
const seance = { plateforme: 'pc', appareil: 'z', parcours: 'Cap Corse', km: 12.4, km_total: 48, watts: 212, kmh: 31.2, fc: 141, depuis_min: 25, en_cours: true, il_y_a_s: 3, debut: T - 1500, lat: null, lon: null, carte: false, dplus: 180, pente: 2.1 };
async function mock(ctx) {
  await ctx.route('https://convertir.briko-bike.com/**', async (route) => {
    const r = route.request(), p = decodeURIComponent(new URL(r.url()).pathname), m = r.method();
    const J = (o, st = 200) => route.fulfill({ status: st, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify(o) });
    if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'GET,POST,PUT' } });
    const dr = (o) => vieux ? o : { ...o, drapeaux: { Patrick: 'fr', Marco: 'it', Emma: 'be', Jonas: 'de', Luc: '' } };
    if (p === '/api/sante') return J({ ok: true, version: vieux ? '1.14.1' : '1.15.0', cafe: true, put: true });
    if (p === '/api/pays') { nPays++; return vieux ? J({ erreur: 'introuvable' }, 404) : J({ pays: ici }); }
    if (p.startsWith('/api/groupe/')) { const b = JSON.parse(r.postData()); if (b.m) { envois.push(b.m); s0 = b.m.s; } return J({ intervalle: 1000, pairs: Object.fromEntries(pairs.map(([id, x]) => [id, { age: 0, m: { s: s0 + x.d, v: 7, p: x.p, c: 88, h: 0, j: x.j, x: x.x, z: 0, n: x.n, ...(x.y !== undefined ? { y: x.y } : {}) } }])) }); }
    if (p === '/api/courses') return J({ maintenant: T, admin: false, courses: [], finies: [{ id: 'abababababab', titre: 'Course du dimanche', etat: 'finie', depart: T - 7200, d0: 0, d1: 20000, distance: 20000, inscrits: 3, parcours: 'corse' }] });
    if (p === '/api/courses/abababababab') return J({ id: 'abababababab', etat: 'finie', resultats: [['Marco', 'it', 1800], ['Patrick', 'fr', 1822], ['Luc', undefined, 1900]].map(([pseudo, pays, temps], i) => ({ place: i + 1, dossard: i + 1, pseudo, pays, temps, distance: 20000, statut: 'fini', points: 100 - i * 20, maillot: i })) });
    if (p === '/api/cafe/pays') { recu.push(JSON.parse(r.postData()).pays); return vieux ? J({ erreur: 'introuvable' }, 404) : J({ pays: 'x' }); }
    if (p === '/api/cafe/direct') return J(dr({ pseudo: 'Patrick', ...(vieux ? {} : { pays: 'fr' }), ma_seance: null, copains: [{ pseudo: 'Marco', seance, derniere: null }, { pseudo: 'Emma', seance: null, derniere: { quand: T - 9e4, parcours: 'Ventoux', km: 21.3, duree: 4200 } }, { pseudo: 'Luc', seance: null, derniere: null }], demandes: ['Jonas'], envoyees: [], bloques: [], mes_sorties: [], comptoir: 0 }));
    if (p === '/api/cafe/comptoir') return J(dr({ posts: [{ id: 1, genre: 'sortie', de: 'Marco', quand: T - 3600, texte: 'Belle sortie', photos: [], bravos: 2, qui_bravo: ['Emma'], n_comm: 1, comm: [{ id: 1, de: 'Emma', texte: 'Bravo !', quand: T - 3000 }], sortie: { parcours: 'Cap Corse', km: 40, dplus: 500, duree: 5400, watts: 190 }, trace: null }] }));
    if (p.startsWith('/api/cafe/fil/')) return J(dr({ seance, messages: [{ id: 1, de: 'Emma', texte: 'Allez Marco !', quand: T - 60 }] }));
    return J({ erreur: 'introuvable' }, 404);
  });
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const erreurs = [];
  const page = async (o, init = {}) => {
    const c = await b.newContext({ deviceScaleFactor: 2, locale: 'fr-FR', ...o }); await mock(c);
    await c.addInitScript((init) => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (sessionStorage.getItem('pret')) return; sessionStorage.setItem('pret', '1'); localStorage.setItem('simvelo:noacct', '1'); localStorage.setItem('simvelo:secu', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); for (const k in init) localStorage.setItem(k, init[k]); }, init);
    const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => erreurs.push(String(e))); return p;
  };
  const cap = async (p, n) => { if (D) await p.screenshot({ path: `${D}/${n}.png` }); };
  const LOT = process.env.LOT;   // LOT=route|menu|cafe : une seule partie (les trois à la fois dans lancer.sh)
  // ---- pendant une sortie en groupe
  if (!LOT || LOT === 'route') {
  const p = await page({ viewport: { width: 1280, height: 720 } }, { 'simvelo:name': 'Patrick' });
  await p.goto(URL0 + '?tod=noon'); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
  await p.waitForFunction(() => localStorage.getItem('simvelo:paysAuto'));
  ok('rien choisi : pays de la connexion, sur les deux listes', await p.evaluate(() => ['mpPays', 'crsPays'].every(i => { const s = document.getElementById(i); return s.value === 'auto' && s.options[0].textContent === 'Automatique (Suisse)' && s.options[1].textContent === 'Aucun drapeau' && s.options.length > 240; }) && localStorage.getItem('simvelo:pays') === null));
  ok('pays en français, par ordre alphabétique', await p.evaluate(() => { const L = [...document.getElementById('mpPays').options].map(o => o.textContent); return L.includes('Belgique') && L.includes('États-Unis') && L.indexOf('Espagne') < L.indexOf('États-Unis') && L.indexOf('États-Unis') < L.indexOf('France'); }));
  pairs = [['aaaa1', { n: 'Marco', y: 'it', d: 33, p: 231, j: 2, x: 'm' }], ['aaaa2', { n: 'Emma', y: 'be', d: 36, p: 187, j: 3, x: 'f' }], ['aaaa3', { n: 'Luc', d: 40, p: 204, j: 4, x: 'm' }], ['aaaa4', { n: 'Sofia', y: '<img src=x>', d: 700, p: 150, j: 1, x: 'm' }]];
  await p.evaluate(() => { const s = document.getElementById('mpPays'); s.value = 'fr'; s.dispatchEvent(new Event('change')); });
  ok('même choix pour les courses, et gardé', await p.evaluate(() => document.getElementById('crsPays').value === 'fr' && localStorage.getItem('simvelo:pays') === 'fr'));
  await p.evaluate(() => { document.getElementById('mpGroup').value = 'essai'; document.getElementById('mpJoin').click(); });
  for (let i = 0; i < 100 && !(envois.length && await p.evaluate(() => /3|4/.test(document.getElementById('mpSt').textContent))); i++) await p.waitForTimeout(300);
  await p.evaluate(() => { document.getElementById('startkm').value = '3'; document.getElementById('go').click(); document.getElementById('grpStart').hidden || document.querySelector('#grpStartBtns .sessno').click(); });
  await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.evaluate(() => { __dbg.src.power = 214; });
  await p.waitForFunction(() => document.querySelectorAll('#mplist .mpb>div').length >= 3); await p.waitForTimeout(12000);
  await p.evaluate(() => { const l = document.getElementById('mplist'); if (/▾/.test(l.textContent)) l.click(); }); await p.waitForTimeout(1500);
  ok('mon drapeau part au groupe', envois.at(-1).y === 'fr', envois.at(-1));
  const L = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('#mplist .mpb>div')].map(d => [d.querySelector('span').textContent, d.querySelector('.drap')?.title || ''])));
  ok('liste du groupe : drapeaux, rien pour une ancienne version ni pour un code faux', L.Patrick === 'France' && L.Marco === 'Italie' && L.Emma === 'Belgique' && L['Luc'] === '' && L.Sofia === '', L);
  const E = await p.evaluate(() => { const o = []; __scene.traverse(x => { if (x.isSprite && x.scale.y === 0.4 && x.material.map?.image?.getContext) { const c = x.material.map.image, g = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let col = 0; for (let i = 0; i < g.length; i += 4) if (g[i + 3] > 250 && Math.max(g[i], g[i + 1], g[i + 2]) - Math.min(g[i], g[i + 1], g[i + 2]) > 90) col++; o.push([c.width, col]); } }); return o; });
  ok('étiquettes au-dessus des cyclistes : 2 avec drapeau dessiné, 1 sans', E.filter(e => e[0] === 320 && e[1] > 500).length === 2 && E.filter(e => e[0] === 256).length >= 1, E);
  if (D) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.waitForTimeout(1000); } await cap(p, 'pc-groupe');
  await p.evaluate(() => { const s = document.getElementById('mpPays'); s.value = ''; s.dispatchEvent(new Event('change')); }); for (let i = 0; i < 60 && 'y' in envois.at(-1); i++) await p.waitForTimeout(500);
  await p.waitForTimeout(2500);
  ok('« Aucun drapeau » : plus rien d\'envoyé ni d\'affiché', !('y' in envois.at(-1)) && await p.evaluate(() => !document.querySelector('#mplist .me .drap')), envois.at(-1));
  await p.evaluate(() => { const s = document.getElementById('mpPays'); s.value = 'auto'; s.dispatchEvent(new Event('change')); }); for (let i = 0; i < 60 && envois.at(-1).y !== 'ch'; i++) await p.waitForTimeout(500);
  ok('« Automatique » : le pays de la connexion part au groupe', envois.at(-1).y === 'ch', envois.at(-1));
  await p.context().close();
  }
  // ---- menu : choix du drapeau et classement d'une course
  if (!LOT || LOT === 'menu') {
  const q = await page({ viewport: { width: 1280, height: 800 } }, { 'simvelo:name': 'Patrick', 'simvelo:pays': 'fr' });
  await q.goto(URL0 + '?tod=noon&tab=groupe'); await q.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden); await q.waitForTimeout(1500); await cap(q, 'pc-choix');
  for (const width of [360, 412, 800, 1280]) { await q.setViewportSize({ width, height: 900 }); await q.waitForTimeout(600);
    const e = await q.evaluate(() => { const s = document.getElementById('mpPays'), a = s.getBoundingClientRect(), b = s.closest('div').querySelector('.st').getBoundingClientRect(), n = document.getElementById('mpName').getBoundingClientRect(); return { ecart: b.top - a.bottom, dx: Math.abs(b.left - a.left), large: b.right - a.right, aligne: Math.abs(a.left - n.left) < 2 || Math.abs(a.top - n.top) < 3 }; });
    ok('aide juste sous la liste du drapeau, ' + width + ' px', e.ecart >= 0 && e.ecart < 16 && e.dx < 4 && e.large < 4 && e.aligne, e); if (width === 412 || width === 1280) await cap(q, 'aide-' + width); }
  await q.goto(URL0 + '?tod=noon&tab=courses'); await q.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden);
  await q.waitForSelector('[data-det]', { state: 'attached' }); await q.evaluate(() => document.querySelector('[data-det]').click()); await q.waitForSelector('.crtab', { state: 'attached' });
  const C = await q.evaluate(() => [...document.querySelectorAll('.crtab tr')].slice(1).map(r => r.querySelector('.drap')?.title || ''));
  ok('classement d\'une course', C.join() === 'Italie,France,', C); await q.waitForTimeout(800); await cap(q, 'pc-course');
  await q.context().close();
  }
  // ---- un choix fait à la main passe devant ; un voyage ne change rien ; retour à « Automatique » ; ancien serveur
  if (!LOT || LOT === 'menu') for (const [nom, init, pays, v, txt, appels] of [
    ['« Aucun drapeau » choisi : jamais rempli', { 'simvelo:pays': '' }, 'ch', '', 'Automatique', 0], ['pays choisi : jamais remplacé', { 'simvelo:pays': 'be' }, 'ch', 'be', 'Automatique', 0],
    ['voyage : le premier pays trouvé reste', { 'simvelo:paysAuto': 'fr' }, 'es', 'auto', 'Automatique (France)', 0], ['connexion inconnue : pas de drapeau', {}, '', 'auto', 'Automatique', 1], ['ancien serveur : pas de drapeau', {}, null, 'auto', 'Automatique', 1]]) {
    ici = pays; vieux = pays === null; nPays = 0;
    const m = await page({ viewport: { width: 1280, height: 800 } }, { 'simvelo:name': 'Patrick', ...init }); await m.goto(URL0 + '?tod=noon&tab=groupe'); await m.waitForFunction(() => window.__dbg); await m.waitForTimeout(1500);
    const e = await m.evaluate(() => { const s = document.getElementById('mpPays'); return [s.value, s.options[0].textContent]; });
    ok(nom, e[0] === v && e[1] === txt && nPays === appels, [e, nPays]);
    if (v === 'be') { await m.evaluate(() => { const s = document.getElementById('mpPays'); s.value = 'auto'; s.dispatchEvent(new Event('change')); }); await m.waitForFunction(() => document.getElementById('crsPays').options[0].textContent === 'Automatique (Suisse)', null, { timeout: 30000 }).catch(() => {}); ok('retour à « Automatique » : pays de la connexion', await m.evaluate(() => { const s = document.getElementById('crsPays'); return s.value === 'auto' && s.options[0].textContent; }) === 'Automatique (Suisse)', await m.evaluate(() => [Object.entries(localStorage).filter(e => /pays/.test(e[0])), crsPays.value, crsPays.options[0].textContent])); await m.waitForFunction(() => document.getElementById('boot').hidden); await cap(m, 'pc-automatique'); }
    await m.context().close();
  }
  ici = 'ch'; vieux = false;
  // ---- café
  for (vieux of !LOT || LOT === 'cafe' ? [false, true] : []) {
    const k = await page({ ...devices['Pixel 7'] }, { 'simvelo:jeton': 'J1' }), v = vieux ? ' (ancien serveur)' : '';
    await k.goto(URL0 + 'cafe.html'); await k.waitForFunction(() => document.getElementById('me').textContent.includes('Patrick'));
    ok('café : mon drapeau en haut' + v, await k.evaluate(() => document.querySelector('#me .drap')?.title || '') === (vieux ? '' : 'France'));
    if (!vieux) ok('café : choix fait ailleurs repris sur cet appareil', await k.evaluate(() => localStorage.getItem('simvelo:pays')) === 'fr');
    await k.evaluate(() => [...document.querySelectorAll('#nav button')].find(b => /Copains/.test(b.textContent)).click()); await k.waitForSelector('.pals .pal');
    const M = await k.evaluate(() => [...document.querySelectorAll('.pal .who b')].map(b => b.textContent + ':' + (b.querySelector('.drap')?.title || '')));
    ok('café : copains' + v, vieux ? M.every(x => x.endsWith(':')) : ['Marco:Italie', 'Emma:Belgique', 'Jonas:Allemagne', 'Luc:'].every(x => M.includes(x)), M);
    await k.waitForTimeout(500); if (!vieux) await cap(k, 'cafe-copains');
    await k.evaluate(() => [...document.querySelectorAll('#nav button')].find(b => /Moi/.test(b.textContent)).click()); await k.waitForSelector('select.pays');
    await k.selectOption('select.pays', 'be'); await k.waitForTimeout(800);
    ok('café : changement envoyé et gardé' + v, recu.at(-1) === 'be' && await k.evaluate(() => localStorage.getItem('simvelo:pays')) === 'be', recu);
    if (!vieux) { await cap(k, 'cafe-moi'); await k.evaluate(() => [...document.querySelectorAll('#nav button')].find(b => /Comptoir/.test(b.textContent)).click()); await k.waitForSelector('.post'); ok('café : comptoir', await k.evaluate(() => document.querySelector('.post .who .drap')?.title === 'Italie' && document.querySelector('.comms .drap')?.title === 'Belgique')); await k.waitForTimeout(500); await cap(k, 'cafe-comptoir'); }
    await k.context().close();
  }
  ok('aucune erreur dans les pages', !erreurs.length, erreurs);
  await b.close(); process.exit(ko);
})();
