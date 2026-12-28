// 12.80 (Patrick) : Wahoo CLIMB piloté directement (vraie pente, à plat en fin de sortie, arrêt en pause) et Tacx Alpine incliné par le home-trainer.
// Faux CLIMB fidèle au protocole relevé (openclimb, docs/climb/bluetooth.md) : muet tant qu'on ne l'écoute pas, mât arrêté 3 s après le dernier ordre.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
const fauxBt = () => {
  const F = window.__bt = { choix: null, climb: { ecoute: false, ordres: [], pente: 0, but: null, t: 0 } }, C = F.climb;
  const mk = (u, dev) => { const c = new EventTarget();
    const env = (b) => { if (!dev.gatt.connected) return; c.value = new DataView(new Uint8Array(b).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); };
    const w = async (v) => {
      if (!u.startsWith('a026e002')) return; const b = [...new Uint8Array(v.buffer || v)]; C.ordres.push(b); if (!C.ecoute) return;
      if (b[0] === 0x30 && b[1] === 0x12) { C.but = ((b[2] | b[3] << 8) - 20000) / 100; C.t = performance.now(); env(Math.abs(C.but - C.pente) < 0.05 ? [1, 0x30, 1, 0x12, 1, 0, 0] : [1, 0x30, 1, 0x12, 0]); }
      if (b[0] === 0x30 && b[1] === 9) C.but = null; };
    return Object.assign(c, { uuid: u, writeValue: w, writeValueWithResponse: w, writeValueWithoutResponse: w, startNotifications: async () => {
      if (u.startsWith('a026e002')) C.ecoute = true;
      if (u.startsWith('00002ad2')) { clearInterval(dev.iv); dev.iv = setInterval(() => env([0x44, 0, 0, 0, 160, 0, 200, 0]), 250); }
      return c; } }); };
  setInterval(() => { if (C.but == null) return; if (performance.now() - C.t > 3000) { C.but = null; return; } const d = C.but - C.pente; C.pente += Math.sign(d) * Math.min(Math.abs(d), 0.4); }, 100);
  const app = (name, svcs) => { const d = new EventTarget(); d.id = name; d.name = name;
    const g = d.gatt = { connected: false, disconnect() { if (!g.connected) return; g.connected = false; C.ecoute = name.includes('CLIMB') ? false : C.ecoute; d.dispatchEvent(new Event('gattserverdisconnected')); },
      async connect() { await new Promise(r => setTimeout(r, 100)); g.connected = true; return g; }, getPrimaryServices: async () => [],
      getPrimaryService: async (u) => { if (!svcs.some(s => String(u).startsWith(s))) throw new Error('absent'); return { getCharacteristic: async (x) => mk(String(x), d) }; } };
    return d; };
  F.CLIMB = app('KICKR CLIMB 4A2F', ['a026ee01']); F.neo = app('Tacx Neo 2T 12345', ['00001826']); F.kickr = app('KICKR CORE', ['00001826']);
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async (o) => { F.filtres = JSON.stringify(o); return F[F.choix]; } }, configurable: true });
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, v ? '' : d); };
  const D = process.env.CAPT, URL0 = `http://localhost:${process.env.PORT || 8765}/`;
  const page = async (o, url) => { const c = await b.newContext({ deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR', ...o }); await c.addInitScript(fauxBt); await c.addInitScript(() => { localStorage.setItem('simvelo:secu', '1'); localStorage.setItem('simvelo:noacct', '1'); });
    const p = await c.newPage(); p.on('pageerror', e => ok('erreur JavaScript', false, String(e))); await p.goto(url); await p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 }); return p; };
  const att = (p, f, ms = 30000) => p.waitForFunction(f, null, { timeout: ms, polling: 100 }).then(() => true, () => false);
  const txt = (p, id) => p.evaluate(i => document.getElementById(i).textContent, id);

  // ---- page de connexion : une icône, un choix
  for (const [nom, o] of [['pc', { viewport: { width: 1366, height: 768 } }], ['tel', { viewport: { width: 390, height: 780 }, isMobile: true, hasTouch: true }]]) {
    const p = await page(o, URL0); await p.waitForSelector('#bvDevs', { state: 'visible' });
    await p.evaluate(() => { __bt.choix = 'CLIMB'; }); if (D) await p.screenshot({ path: `${D}/1-connexion-${nom}.png` });
    await p.click('[data-dev=pente] .bvbig'); ok(nom + ' : choix CLIMB ou Alpine affiché', await p.isVisible('#bvPente')); if (D) await p.screenshot({ path: `${D}/2-choix-${nom}.png` });
    await p.click('#bvPente [data-bouton=btAlpine]'); await p.waitForTimeout(300);
    ok(nom + ' : Alpine sans home-trainer : dit quoi connecter', /home-trainer Tacx/.test(await p.innerText('[data-dev=pente] .bvst')) && !await p.isVisible('#bvPente'));
    await p.click('[data-dev=pente] .bvbig'); await p.click('#bvPente [data-bouton=btClimb]');
    ok(nom + ' : CLIMB au vert', await att(p, () => document.querySelector('[data-dev=pente]').dataset.etat === 'on') && await p.isVisible('#bvSuivant')); if (D) await p.screenshot({ path: `${D}/3-climb-vert-${nom}.png` });
    await p.context().close();
  }

  // ---- Matériel
  const p = await page({ viewport: { width: 1280, height: 720 } }, URL0 + '?tod=noon');
  const clic = (id, choix) => p.evaluate(([i, x]) => { if (x) __bt.choix = x; document.getElementById(i).click(); }, [id, choix]);
  await clic('btAlpine'); await clic('btTrainer', 'kickr');
  ok('Alpine avec un home-trainer d\'une autre marque : expliqué', await att(p, () => /NEO 2T ou NEO 3M/.test(document.getElementById('stAlpine').textContent)), await txt(p, 'stAlpine'));
  await clic('btTrainer'); await clic('btTrainer', 'neo');
  ok('Alpine avec un NEO 2T : la pente lui arrive', await att(p, () => /Neo 2T.*transmet la pente/.test(document.getElementById('stAlpine').textContent)), await txt(p, 'stAlpine'));
  await clic('btClimb', 'CLIMB'); ok('CLIMB connecté', await att(p, () => /KICKR CLIMB 4A2F connecté/.test(document.getElementById('stClimb').textContent)), await txt(p, 'stClimb'));
  ok('recherche par nom, service demandé', await p.evaluate(() => /KICKR CLIMB/.test(__bt.filtres) && /a026ee01/.test(__bt.filtres)));
  await p.waitForTimeout(1500); ok('au menu : le mât ne bouge pas', await p.evaluate(() => __bt.climb.ordres.length === 0));
  if (D) { await p.evaluate(() => { document.querySelector('[data-tab=appareils]').click(); document.querySelector('[data-aller=autres]').click(); }); await p.waitForTimeout(600); await p.screenshot({ path: D + '/4-materiel.png' }); }

  // ---- sortie
  await p.setViewportSize({ width: 960, height: 540 }); await p.evaluate(() => { const e = document.getElementById('quality'); e.value = 'basse'; e.dispatchEvent(new Event('change', { bubbles: true })); });
  await clic('go'); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 });
  const suit = () => { const c = __climb; return c.target !== 0 && Math.abs(__bt.climb.pente - c.target) < 0.45; };
  ok('en sortie : le mât suit la pente de la route', await att(p, suit, 60000), JSON.stringify(await p.evaluate(() => [__climb.target, __bt.climb.pente])));
  await p.evaluate(() => { __climb.follow = function () { this.target = 8; this.until = performance.now() + 2500; }; });
  ok('montée à 8 % : 8 % au mât, puis arrêt du moteur', await att(p, () => Math.abs(__bt.climb.pente - 8) < 0.06 && __bt.climb.ordres.at(-1)[1] === 9, 60000), await p.evaluate(() => __bt.climb.pente));
  await p.evaluate(() => { __climb.follow = function () { this.target = -6; this.until = performance.now() + 2500; }; }); await p.waitForTimeout(1200);
  await p.evaluate(() => document.getElementById('pausebtn').click()); await p.waitForTimeout(6500); const a = await p.evaluate(() => __bt.climb.pente); await p.waitForTimeout(1500);
  ok('en pause : le mât s\'arrête', a === await p.evaluate(() => __bt.climb.pente), a);
  await p.evaluate(() => { delete __climb.follow; document.getElementById('pausebtn').click(); }); ok('reprise : il suit de nouveau', await att(p, suit, 60000));
  await p.evaluate(() => __bt.CLIMB.gatt.disconnect()); ok('liaison coupée : reconnecté tout seul', await att(p, () => /reconnexion/.test(document.getElementById('stClimb').textContent)) && await att(p, () => __climb.connected));
  await p.evaluate(() => document.getElementById('stopYes').click()); ok('fin de sortie : vélo remis à plat', await att(p, () => Math.abs(__bt.climb.pente) < 0.06, 40000), await p.evaluate(() => __bt.climb.pente));
  ok('seuls les ordres « aller à » (−10 à +20 %) et « arrêt » sont envoyés', await p.evaluate(() => __bt.climb.ordres.every(o => o[0] === 0x30 && (o[1] === 9 && o.length === 2 || o[1] === 0x12 && o.length === 4 && (o[2] | o[3] << 8) >= 19000 && (o[2] | o[3] << 8) <= 22000))));
  await clic('btClimb'); ok('déconnexion à la main', await att(p, () => !__bt.CLIMB.gatt.connected && /Non connecté/.test(document.getElementById('stClimb').textContent)));
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
