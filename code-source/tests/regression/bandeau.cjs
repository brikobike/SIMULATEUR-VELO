// Bandeau de données en haut au centre (Patrick, 2026-12-26) : choisi dans Réglages > Affichage, chaque place reçoit la donnée voulue
// (un appui pendant la sortie), le curseur des zones tourne autour du rond, rien ne se recouvre, le choix est retenu, il se déplace, les moyennes sont celles du récapitulatif.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
(async () => {
  const { lirePlaces, poser, valeur, DEPART, DONNEES } = await charger();
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
  const f = (x, n) => x.toFixed(n);
  ok('choix illisible ou incomplet : places de départ', ['', 'a,b', 't,v,p,fc,cad,g,km,constructor'].every(s => lirePlaces(s).join() === DEPART.join()));
  ok('donnée déjà ailleurs : les deux places échangent', poser(DEPART, 1, 'fc').join() === 't,fc,p,v,cad,g,fait,up' && poser(DEPART, 1, 'alt').join() === 't,alt,p,fc,cad,g,fait,up');
  ok('aucune mesure : « – » partout, jamais NaN', Object.keys(DONNEES).every(k => valeur(k, {}, f).v === '–'), Object.keys(DONNEES).filter(k => valeur(k, {}, f).v !== '–').join());

  const D = process.env.CAPT, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const formats = [['pc', 1280, 720, false], ['telephone', 390, 780, true], ['paysage', 780, 360, true]];
  const LOT = process.env.LOT;   // LOT=pc|telephone|paysage|patrick : une seule partie
  await Promise.all(formats.filter(f => !LOT || f[0] === LOT).map(async ([nom, width, height, mob]) => {
    const c = await b.newContext({ viewport: { width, height }, deviceScaleFactor: D ? 2 : 1, isMobile: mob, hasTouch: mob, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); localStorage.setItem('simvelo:ftp', '250'); });
    const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => ok(nom + ' : erreur', false, String(e)));
    const ouvrir = async () => { await p.goto(`http://localhost:${process.env.PORT || 8765}/?tod=noon`); await p.waitForFunction(() => window.__dbg && document.getElementById('boot').hidden); };
    const rouler = async () => { await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.evaluate(() => { __dbg.src.power = 214; }); await p.waitForTimeout(6000); };
    const style = (v) => p.evaluate((v) => { const e = document.getElementById('hudStyle'); e.value = v; e.dispatchEvent(new Event('change')); }, v);
    const vu = (s) => p.evaluate((s) => document.querySelector(s).getClientRects().length > 0, s);
    const places = () => p.evaluate(() => [...document.querySelectorAll('#bdo button')].sort((a, b) => a.dataset.i - b.dataset.i).map(b => b.dataset.k).join());
    const image = async (n) => { if (!D) return; await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.waitForTimeout(800); await p.screenshot({ path: `${D}/${nom}-${n}.png` }); };
    // recouvrements entre les fenêtres du haut, et contenu coupé dans une place
    const range = () => p.evaluate(() => {
      const R = ['#bdo', '#zbar', '#hud .mapbox', '#wk', '#mplist', '#raceHud', '#ctrls', '#hud .bottom', '#sos'].map(s => [s, document.querySelector(s)]).filter(([, e]) => e.getClientRects().length).map(([s, e]) => [s, e.getBoundingClientRect()]), pb = [];
      for (const [s, r] of R) if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) pb.push(s + ' dehors');
      for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) { const [s, A] = R[i], [q, B] = R[j]; if (A.left < B.right - 1 && A.right > B.left + 1 && A.top < B.bottom - 1 && A.bottom > B.top + 1) pb.push(s + ' / ' + q); }
      for (const e of document.querySelectorAll('#bdo button b')) if (e.getClientRects().length && e.scrollWidth > e.parentElement.clientWidth + 1) pb.push('coupé : ' + e.textContent);
      return pb.join(', ');
    });
    await ouvrir(); await rouler();
    ok(nom + ' : bandeau d\'office au premier lancement', await vu('#bdo') && await p.inputValue('#hudStyle') === 'bandeau');
    await style('classique'); await p.waitForTimeout(800); ok(nom + ' : compteurs habituels au choix', await vu('#hud .meter') && await vu('#hud .stats') && !await vu('#bdo'));
    await style('bandeau'); await p.waitForTimeout(1500);
    ok(nom + ' : bandeau à la place des compteurs, carte gardée, zones dans le bandeau', !await vu('#hud .meter') && !await vu('#hud .stats') && await vu('#bdo') && await vu('#hud .mapbox') && !await vu('#zbar'));
    let r = await range(); ok(nom + ' : rien ne se recouvre', !r, r); await image('sortie');
    ok(nom + ' : puissance au milieu', await p.evaluate(() => document.querySelector('#bdo button[data-i="2"]').firstChild.textContent === document.getElementById('pwr').textContent));
    // curseur des zones : la bonne zone allumée, à toutes les puissances ; case décochée : plus de zones
    const zones = []; for (const w of [60, 160, 214, 240, 280, 400]) { await p.evaluate((w) => { __dbg.src.power = w; }, w); await p.waitForFunction((w) => Math.abs(+document.getElementById('pwr').textContent - w) <= 12, w); await p.waitForTimeout(400); zones.push(await p.evaluate(() => [...document.querySelectorAll('#bdo .z')].findIndex(z => z.style.opacity === '1') + 1 + document.querySelector('#bdo .bdz').textContent)); }
    ok(nom + ' : curseur des zones', zones.join() === '1Z1,2Z2,3Z3,4Z4,5Z5,6Z6', zones.join());
    const zb = (v) => p.evaluate((v) => { const e = document.getElementById('zoneBar'); e.checked = v; e.dispatchEvent(new Event('change')); }, v), cur = () => vu('#bdo .cur');
    const zonesVues = (v) => p.waitForFunction((v) => ['#bdo .cur', '#bdo .bdz'].every(q => document.querySelector(q).getClientRects().length > 0 === v) && !document.getElementById('zbar').getClientRects().length, v, { timeout: 15000 }).then(() => true, () => false);
    await zb(false); const sans = await zonesVues(false); await zb(true); ok(nom + ' : zones masquées par le réglage, puis revenues', sans && await zonesVues(true));
    await p.evaluate(() => { __dbg.src.power = 214; }); await p.waitForTimeout(1500);
    // séance puis groupe, avec le bandeau
    const force = (css) => p.evaluate((css) => { let s = document.getElementById('force'); if (!s) { s = document.createElement('style'); s.id = 'force'; document.head.append(s); } s.textContent = css; document.getElementById('wkLabel').textContent = 'Sweet spot 2/3'; }, css);
    await force('#wk[hidden]{display:block!important}'); await p.waitForTimeout(300); r = await range(); ok(nom + ' : séance dégagée', !r, r); await image('seance');
    await p.evaluate(() => { document.getElementById('mplist').innerHTML = '<div><span>Patrick</span><span>km 1</span></div><div><span>Ami</span><span>km 2</span></div>'; });
    await force('#mplist[hidden]{display:block!important}'); await p.waitForTimeout(300); r = await range(); ok(nom + ' : groupe dégagé', !r, r); await force('');
    // bulles de conversation : à gauche, sans toucher ni une fenêtre ni le cycliste, avec le bandeau comme avec les compteurs habituels
    const bulles = () => p.evaluate(() => { const m = document.getElementById('cafeMsgs').getBoundingClientRect(), n = [...document.querySelectorAll('.cafemsg')].filter(e => e.getClientRects().length).length, pb = [];
      for (const q of ['#bdo', '#zbar', '#hud .meter', '#hud .stats', '#hud .mapbox', '#wk', '#mplist', '#turn', '#ctrls', '#hud .bottom', '#sos']) { const r = document.querySelector(q).getBoundingClientRect(); if (r.width && r.left < m.right - 1 && r.right > m.left + 1 && r.top < m.bottom - 1 && r.bottom > m.top + 1) pb.push(q); }
      if (!n || m.right > innerWidth * .43 || m.left < 0 || m.top < 0 || m.bottom > innerHeight) pb.push('place ' + JSON.stringify([n, m])); return pb.join(); });
    // message « carte graphique non utilisée » (rendu logiciel des tests) : au centre, il prend la place des bulles et reste des minutes sur une machine lente ; retiré
    const parle = async () => { await p.evaluate(() => { document.getElementById('toast').hidden = true; __dbg.bulle({ de: 'Thierry', texte: 'Belle montée, tu tiens un bon rythme !' }); __dbg.bulle({ de: 'Marie', texte: 'On se retrouve au col ?' }); }); await p.waitForTimeout(1200); };
    await parle(); r = await bulles(); ok(nom + ' : bulles à gauche', !r, r); await image('bulles');
    await force('#mplist[hidden],#wk[hidden]{display:block!important}#turn[hidden]{display:flex!important}'); await parle(); r = await bulles(); ok(nom + ' : bulles à gauche avec groupe, séance et virage', !r, r); await image('bulles-tout'); await force('');
    await style('classique'); await p.waitForTimeout(900); await parle(); r = await bulles(); ok(nom + ' : bulles à gauche avec les compteurs habituels', !r, r); await image('bulles-classique'); await style('bandeau'); await p.waitForTimeout(700);
    // choix : appui sur une place, puis une donnée ; échange ; place vide ; toutes les données tiennent partout
    await p.locator('#bdo button[data-i="4"]').click(); ok(nom + ' : un appui ouvre le choix, place retenue', await vu('#bdoPanel') && await p.evaluate(() => document.querySelector('#bdoVue button[data-i="4"]').classList.contains('choisie')));
    await image('choix'); await p.evaluate(() => document.querySelector('#bdoListe [data-k=alt]').click()); ok(nom + ' : donnée remplacée', await places() === 't,v,p,fc,alt,g,fait,up', await places());
    await p.evaluate(() => document.querySelector('#bdoVue button[data-i="1"]').click()); await p.evaluate(() => document.querySelector('#bdoListe [data-k=fc]').click()); ok(nom + ' : échange', await places() === 't,fc,p,v,alt,g,fait,up', await places());
    await p.evaluate(() => document.getElementById('bdoClose').click()); await p.waitForTimeout(300); ok(nom + ' : fenêtre fermée, la sortie continue', !await vu('#bdoPanel') && await vu('#bdo'));
    const cles = Object.keys(DONNEES), pbs = [];
    for (let i = 0; i < cles.length; i += 4) {
      const l = [...cles, ...cles].slice(i, i + 8);
      await p.evaluate((l) => { const e = document.getElementById('bdoCases'); e.value = l.join(','); e.dispatchEvent(new Event('change')); }, l); await p.waitForTimeout(500); const x = await range(); if (x) pbs.push(l.join() + ' → ' + x);
    }
    ok(nom + ' : toutes les données tiennent', !pbs.length, pbs.join(' | '));
    await p.evaluate(() => { const e = document.getElementById('bdoCases'); e.value = '-,-,vm,pm,-,-,-,-'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(800);
    ok(nom + ' : demi-lune vide cachée', await p.evaluate(() => { const [g, d] = document.querySelectorAll('#bdo .bda'); return !g.getClientRects().length && d.getClientRects().length > 0; }));
    r = await range(); ok(nom + ' : bandeau réduit, rien ne se recouvre', !r, r); await image('reduit');
    if (nom === 'pc') {
      // moyennes : celles du récapitulatif
      const { analyse } = await import('../../src/summary.js');
      await p.waitForFunction(() => __dbg.rec.pts.length >= 32); const m = await p.evaluate(() => { document.getElementById('pausebtn').click(); return new Promise(z => setTimeout(() => z({ pts: __dbg.rec.pts, pm: +document.querySelector('#bdo button[data-i="3"]').firstChild.textContent, vm: document.querySelector('#bdo button[data-i="2"]').firstChild.textContent, ref: document.getElementById('vmoy').textContent }), 1500)); });
      const a = analyse(m.pts, 250); ok('pc : moyennes du récapitulatif', Math.abs(a.avgP - m.pm) <= 1 && m.vm === m.ref, JSON.stringify([a.avgP, m.pm, m.vm, m.ref]));
      const B = await p.locator('#bdo').boundingBox(), x = B.x + 60, y = B.y + 30;
      await p.mouse.move(x, y); await p.mouse.down(); await p.mouse.move(x, y + 15); await p.mouse.move(x - 150, y + 250); await p.mouse.up(); await p.waitForTimeout(400);
      const B2 = await p.locator('#bdo').boundingBox(); ok('pc : se déplace, sans ouvrir le choix', Math.abs(B2.y - B.y - 250) < 3 && Math.abs(B2.x - B.x + 150) < 3 && !await vu('#bdoPanel'), JSON.stringify([B, B2]));
      await p.evaluate(() => document.getElementById('flReset').click()); await p.waitForTimeout(400); ok('pc : remis en place', Math.abs((await p.locator('#bdo').boundingBox()).y - B.y) < 2);
    }
    await p.evaluate(() => { const e = document.getElementById('bdoCases'); e.value = 't,v,p,cad,vm,pm,km,up'; e.dispatchEvent(new Event('change')); });
    if (D) await p.evaluate(() => { if (!document.getElementById('pause').hidden) document.getElementById('pausebtn').click(); });
    // photo : le bandeau y est écrit (chiffres jaunes de la puissance au centre, en haut)
    const jaune = await p.evaluate(async () => { const s = document.createElement('canvas'); s.width = innerWidth; s.height = innerHeight; const o = document.createElement('canvas'); __captures.compose(s, o); const g = o.getContext('2d').getImageData(0, 0, o.width, o.height / 3 | 0).data; let n = 0; for (let i = 0; i < g.length; i += 4) if (g[i] > 235 && g[i + 1] > 200 && g[i + 2] < 110) n++; return n; });
    ok(nom + ' : écrit sur les photos', jaune > 150, jaune);
    if (D) require('fs').writeFileSync(`${D}/${nom}-photo.jpg`, Buffer.from(await p.evaluate(async () => { await __captures.photo({}); const l = await __captures.list(0, Date.now() + 1e4), u = await new Promise(z => { const r = new FileReader(); r.onload = () => z(r.result); r.readAsDataURL(l[l.length - 1].blob); }); return u.split(',')[1]; }), 'base64'));
    await p.evaluate(() => { const e = document.getElementById('nohud'); e.checked = true; e.dispatchEvent(new Event('change')); }); ok(nom + ' : caché au feeling', !await vu('#bdo'));
    await p.evaluate(() => { const e = document.getElementById('nohud'); e.checked = false; e.dispatchEvent(new Event('change')); });
    await ouvrir(); ok(nom + ' : retenu après rechargement', await p.inputValue('#hudStyle') === 'bandeau' && await places() === 't,v,p,cad,vm,pm,km,up');
    await p.evaluate(() => { document.querySelector('.mnav [data-tab=reglages]').click(); document.querySelector('[data-aller=affichage]').click(); }); await p.waitForTimeout(300); await image('reglage');
    await p.locator('#bdoOuvrir').click(); ok(nom + ' : choix aussi depuis les réglages, avec des exemples', await vu('#bdoPanel') && await p.evaluate(() => document.querySelector('#bdoVue button[data-i="2"]').firstChild.textContent === '214'));
    await p.evaluate(() => { document.getElementById('bdoDepart').click(); document.getElementById('bdoClose').click(); }); ok(nom + ' : remis comme au départ', await places() === DEPART.join());
    await style('classique'); await ouvrir(); ok(nom + ' : retour aux compteurs habituels gardé', await p.inputValue('#hudStyle') === 'classique');
    await p.evaluate(() => { const o = JSON.parse(localStorage.getItem('simvelo:ui')); delete o.bandeauOffice; o.mass = '71'; localStorage.setItem('simvelo:ui', JSON.stringify(o)); }); await ouvrir();
    ok(nom + ' : réglages d\'avant la 12.59, bandeau mis une fois, le reste gardé', await p.inputValue('#hudStyle') === 'bandeau' && await p.inputValue('#mass') === '71' && await p.evaluate(() => document.getElementById('hud').classList.contains('bdon'))); await c.close();
  }));
  if (!LOT || LOT === 'patrick') { // téléphone de Patrick (12.55) : sortie en cours, bandeau choisi à la main dans les réglages, puis reprise ; liste du groupe déplacée autrefois
    const c = await b.newContext({ viewport: { width: 384, height: 744 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, locale: 'fr-FR' });
    await c.addInitScript(() => { Element.prototype.requestFullscreen = () => Promise.resolve(); if (localStorage.getItem('essai')) return; localStorage.setItem('essai', '1'); localStorage.setItem('simvelo:noacct', '1'); sessionStorage.setItem('simvelo:bvFait', '1'); localStorage.setItem('simvelo:ftp', '230'); localStorage.setItem('simvelo:panels', JSON.stringify({ v: 2, port: { group: { x: 32 / 384, y: 8 / 744, w: 0 }, band: { x: 16 / 384, y: 33 / 744, w: 0 } } })); });
    const p = await c.newPage(); p.setDefaultTimeout(180000); p.on('pageerror', e => ok('Patrick : erreur', false, String(e)));
    await p.goto(`http://localhost:${process.env.PORT || 8765}/?reel&tod=noon&p=150&test=1&mqtt=ws://localhost:9`); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.evaluate(() => { const e = document.getElementById('hudStyle'); e.value = 'classique'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(2500);
    // vraie liste du groupe (relais local absent) : l'appli la redessine deux fois par seconde
    const rejoindre = () => p.evaluate(() => { document.getElementById('mpName').value = 'Patrick'; document.getElementById('mpGroup').value = 'essai'; document.getElementById('mpJoin').click(); });
    await rejoindre(); await p.waitForFunction(() => !document.getElementById('mplist').hidden); await p.waitForTimeout(1200);
    const libre = () => p.evaluate(() => { const g = document.getElementById('mplist').getBoundingClientRect(); return ['.meter', '.stats', '#bdo', '#zbar', '.mapbox'].map(s => [s, document.querySelector('#hud ' + s)]).filter(([, e]) => { const r = e.getBoundingClientRect(); return r.width && r.left < g.right - 1 && r.right > g.left + 1 && r.top < g.bottom - 1 && r.bottom > g.top + 1; }).map(x => x[0]).join() + (g.height > 20 ? '' : 'liste absente'); });
    let r = await libre(); ok('Patrick : liste du groupe déplacée autrefois, plus sous les zones', !r, r);
    await p.waitForFunction(() => { const h = document.getElementById('time').textContent.split(':'); return +h[1] * 60 + +h[2] >= 32; });
    await p.evaluate(() => document.querySelector('#ctrls [data-act=menu]').click()); await p.waitForFunction(() => !document.getElementById('menu').hidden);
    await p.locator('.mnav [data-tab=reglages]').click(); await p.locator('[data-aller=affichage]').click(); await p.selectOption('#hudStyle', 'bandeau');
    await p.locator('.mnav [data-tab=rouler]').click(); await p.locator('#sessGo').click(); await p.waitForFunction(() => !document.getElementById('hud').hidden); await p.waitForTimeout(1500);
    ok('Patrick : sortie reprise avec le bandeau', await p.evaluate(() => document.getElementById('bdo').getClientRects().length > 0 && !document.querySelector('#hud .meter').getClientRects().length));
    await p.waitForFunction(() => !document.getElementById('mplist').hidden); await p.waitForTimeout(1200);
    r = await libre(); ok('Patrick : liste du groupe dégagée avec le bandeau', !r, r);
    const place = (s) => p.evaluate((s) => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left, y: r.top, d: innerWidth - r.right }; }, s);
    let B = await place('#bdo'); ok('Patrick : bandeau à peine déplacé, recentré en haut', Math.abs(B.x - B.d) < 2 && B.y < 8, JSON.stringify(B));
    const glisse = async (s, dx, dy) => { const { x, y } = await place(s), px = x + 40, py = y + 14; await p.mouse.move(px, py); await p.mouse.down(); for (let i = 1; i <= 6; i++) { await p.mouse.move(px + dx * i / 6, py + dy * i / 6); await p.waitForTimeout(130); } await p.mouse.up(); await p.waitForTimeout(1500); };
    if (D) await p.screenshot({ path: D + '/patrick.png' });
    const G = await place('#mplist'); await glisse('#mplist', -20, 180); let G2 = await place('#mplist'); ok('Patrick : la liste du groupe se déplace et y reste', Math.abs(G2.y - G.y - 180) < 4 && Math.abs(G2.x - G.x + 20) < 4, JSON.stringify([G, G2]));
    await glisse('#mplist', 0, -400); r = await libre(); ok('Patrick : lâchée sur le bandeau, elle se remet dessous', !r, r);
    await glisse('#bdo', 0, 120); r = await libre(); ok('Patrick : bandeau descendu, la liste se dégage', !r && (await place('#bdo')).y > 100, r); await p.evaluate(() => document.getElementById('flReset').click()); await p.waitForTimeout(1200);
    r = await libre(); G2 = await place('#mplist'); ok('Patrick : tout remis en place, liste à droite sous le bandeau et la carte', !r && G2.y < 260 && G2.d < 12, r + JSON.stringify(G2));
    await p.evaluate(() => { const e = document.getElementById('hudStyle'); e.value = 'classique'; e.dispatchEvent(new Event('change')); }); await p.waitForTimeout(1500); r = await libre(); ok('Patrick : liste dégagée avec les compteurs habituels', !r, r);
    await c.close();
  }
  await b.close(); process.exit(ko ? 1 : 0);
})();
async function charger() { globalThis.location ??= { search: '' }; globalThis.localStorage ??= { getItem: () => null }; return import('../../src/bandeau.js'); }
