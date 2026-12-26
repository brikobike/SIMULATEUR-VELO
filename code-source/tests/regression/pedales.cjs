// 12.03 (Patrick) : pédales à capteur de puissance (Favero ASSIOMA…) : priorité sur la puissance du home-trainer, relais si l'un des deux se coupe, marche sans home-trainer.
// CAPT=dossier : enregistre aussi des captures.
const { chromium } = require('playwright');
const fauxBt = () => {
  const F = window.__bt = { ht: 185, ped: 240, muet: false, ecrits: [], choix: null };
  const mk = (u, dev) => { const c = new EventTarget(); let tours = 0;
    const env = (b) => { if (!dev.gatt.connected) return; c.value = new DataView(new Uint8Array(b).buffer); c.dispatchEvent(new Event('characteristicvaluechanged')); };
    const w = async (v) => { if (u.startsWith('00002ad9')) F.ecrits.push([...new Uint8Array(v.buffer || v)]); };
    return Object.assign(c, { uuid: u, writeValue: w, writeValueWithResponse: w, writeValueWithoutResponse: w, startNotifications: async () => {
      clearInterval(dev['i' + u]);
      if (u.startsWith('00002ad2')) dev['i' + u] = setInterval(() => env([0x44, 0, 0, 0, 160, 0, F.ht & 255, F.ht >> 8]), 250);   // home-trainer : 80 tr/min
      // ASSIOMA DUO : équilibre gauche/droite (bit 0) + tours de pédalier (bit 5), 90 tr/min = 1 tour toutes les 683/1024 s
      if (u.startsWith('00002a63')) dev['i' + u] = setInterval(() => { if (dev.name === 'NOZA S') return env([0, 0, 210, 0]); if (F.muet) return; tours++; const t = (tours * 683) & 0xFFFF; env([0x23, 0, F.ped & 255, F.ped >> 8, 100, tours & 255, tours >> 8, t & 255, t >> 8]); }, 667);
      if (u.startsWith('00002a5b')) dev['i' + u] = setInterval(() => { tours++; const t = (tours * 683) & 0xFFFF; env([2, tours & 255, tours >> 8, t & 255, t >> 8]); }, 667);   // capteur de cadence seul
      return c; } }); };
  const app = (name, svcs) => { const d = new EventTarget(); d.id = name; d.name = name; d.perdu = false;
    const g = d.gatt = { connected: false, disconnect() { if (!g.connected) return; g.connected = false; d.dispatchEvent(new Event('gattserverdisconnected')); },
      async connect() { await new Promise(r => setTimeout(r, 100)); if (d.perdu) throw new Error('hors de portée'); g.connected = true; return g; }, getPrimaryServices: async () => [],
      getPrimaryService: async (u) => { if (!svcs.some(s => String(u).startsWith(s))) throw new Error('absent'); return { getCharacteristic: async (x) => mk(String(x), d) }; } };
    return d; };
  F.trainer = app('KICKR CORE', ['00001826', '00001818']); F.noza = app('NOZA S', ['00001818']); F.cadence = app('Wahoo RPM', ['00001816']); F.pedales = app('ASSIOMA12345L', ['00001818']);
  Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: async (o) => { F.filtres = JSON.stringify(o); return F[F.choix]; } }, configurable: true });
};
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  let ko = 0; const ok = (n, v, d = '') => { if (!v) ko++; console.log((v ? 'OK     ' : 'ÉCHEC  ') + n, d); };
  const D = process.env.CAPT;
  const c = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: D ? 2 : 1, locale: 'fr-FR' }); await c.addInitScript(fauxBt);
  const p = await c.newPage(); p.on('pageerror', e => ok('erreur', false, String(e)));
  await p.goto('http://localhost:8765/?tod=noon'); await p.waitForFunction(() => document.getElementById('boot').hidden, null, { timeout: 120000 });
  const clic = async (id, choix) => { await p.evaluate(([i, x]) => { __bt.choix = x; document.getElementById(i).click(); }, [id, choix]); await p.waitForTimeout(2600); };
  const lu = () => p.evaluate(() => ({ w: __dbg.srcNow.power, c: Math.round(__dbg.srcNow.cadence), pm: document.getElementById('stPm').textContent, cad: document.getElementById('stCad').textContent, ht: document.getElementById('stTrainer').textContent, src: document.getElementById('src').textContent }));
  let e;
  await clic('btPm', 'trainer'); e = await lu(); ok('home-trainer choisi à la place des pédales : expliqué', /C'est le home-trainer/.test(e.pm), e.pm);
  await clic('btCad', 'cadence'); await p.waitForFunction(() => /Wahoo RPM connecté/.test(document.getElementById('stCad').textContent), null, { timeout: 15000 }).catch(() => {}); e = await lu(); ok('capteur de cadence, son propre bouton', /Wahoo RPM connecté : la cadence/.test(e.cad), e.cad);
  await clic('btTrainer', 'trainer'); await p.waitForFunction(() => Math.abs(__dbg.srcNow.cadence - 90) <= 1, null, { timeout: 15000 }).catch(() => {}); e = await lu(); ok('sa cadence remplace celle du home-trainer, pas la puissance', e.w === 185 && Math.abs(e.c - 90) <= 1, JSON.stringify(e));
  await p.evaluate(() => { __bt.cadence.gatt.disconnect(); }); await p.waitForFunction(() => /reconnexion/.test(document.getElementById('stCad').textContent), null, { timeout: 5000 }).catch(() => {}); const perdu = (await lu()).cad;
  await p.waitForFunction(() => /Wahoo RPM connecté/.test(document.getElementById('stCad').textContent), null, { timeout: 30000 }).catch(() => {}); e = await lu(); ok('capteur endormi : reconnecté tout seul', /reconnexion/.test(perdu) && /connecté/.test(e.cad), perdu + ' → ' + e.cad);
  await clic('btTrainer'); await clic('btTrainer', 'noza'); await p.waitForFunction(() => __dbg.srcNow.power === 210 && Math.abs(__dbg.srcNow.cadence - 90) <= 1, null, { timeout: 15000 }).catch(() => {}); e = await lu(); const nc = await p.evaluate(() => __dbg.srcNow.noCad);
  ok('Noza S (puissance sans cadence) + capteur : 210 W et 90 tr/min', e.w === 210 && Math.abs(e.c - 90) <= 1 && !nc, JSON.stringify(e));
  await clic('btTrainer'); await clic('btCad'); e = await lu(); ok('capteur de cadence déconnecté', /Non connecté/.test(e.cad), e.cad);
  ok('Matériel : bouton « cadence » en plus des pédales, pas de ligne « grosses icônes »', await p.evaluate(() => !!document.getElementById('btCad') && !!document.getElementById('btPm') && !document.getElementById('bvOuvrir')));
  await clic('btPm', 'pedales'); await p.waitForFunction(() => __dbg.srcNow.power > 0 && __dbg.srcNow.cadence > 0, null, { timeout: 15000 }).catch(() => {}); e = await lu(); ok('pédales seules : puissance et cadence', e.w === 240 && Math.abs(e.c - 90) <= 1 && /ASSIOMA12345L connectées/.test(e.pm), JSON.stringify(e));
  ok('recherche par service Cycling Power et par nom', await p.evaluate(() => /1818/.test(__bt.filtres) && /ASSIOMA/.test(__bt.filtres)));
  await clic('btTrainer', 'pedales'); e = await lu(); ok('pédales choisies comme home-trainer : refusé, elles restent connectées', /vos pédales/.test(e.ht) && e.w === 240, e.ht);
  await clic('btTrainer', 'trainer'); e = await lu(); ok('avec le home-trainer : ce sont les pédales qui comptent', e.w === 240 && Math.abs(e.c - 90) <= 1, JSON.stringify(e));
  if (D) { await p.evaluate(() => document.querySelector('[data-tab=appareils]').click()); await p.waitForTimeout(600); await p.screenshot({ path: D + '/2-materiel.png' }); }
  await p.evaluate(() => document.getElementById('go').click()); await p.waitForFunction(() => !document.getElementById('hud').hidden, null, { timeout: 120000 }); await p.waitForTimeout(6000);
  // machine d'essai lente : on laisse au compteur (moyenne glissante) le temps d'arriver à sa valeur, 30 s au plus
  await p.waitForFunction(() => document.getElementById('pwr').textContent === '240' && /puissance des pédales/.test(document.getElementById('src').textContent), null, { timeout: 30000 }).catch(() => {});
  e = await lu(); const pwr = await p.textContent('#pwr'); ok('en sortie : compteur sur les pédales', pwr === '240' && /puissance des pédales/.test(e.src), pwr + ' · ' + e.src);
  ok('la pente part toujours au home-trainer', await p.evaluate(() => __bt.ecrits.some(x => x[0] === 0x11)));
  if (D) { await p.addStyleTag({ content: '#toast{display:none!important}' }); await p.screenshot({ path: D + '/3-sortie.png' }); }
  await p.evaluate(() => { __bt.pedales.perdu = true; __bt.pedales.gatt.disconnect(); }); await p.waitForTimeout(1500);
  e = await lu(); ok('pédales coupées : le home-trainer prend le relais', e.w === 185 && e.c === 80 && /reconnexion/.test(e.pm), JSON.stringify(e));
  await p.evaluate(() => { __bt.pedales.perdu = false; }); await p.waitForFunction(() => __dbg.srcNow.power === 240 && /connectées/.test(document.getElementById('stPm').textContent), null, { timeout: 30000 }).catch(() => {}); e = await lu(); ok('pédales revenues toutes seules', e.w === 240 && /connectées/.test(e.pm), JSON.stringify(e));
  await p.evaluate(() => { __bt.trainer.perdu = true; __bt.trainer.gatt.disconnect(); }); await p.waitForTimeout(3000);
  e = await lu(); ok('home-trainer coupé : la puissance des pédales continue', e.w === 240, JSON.stringify(e));
  await p.evaluate(() => { __bt.muet = true; }); await p.waitForTimeout(6500); e = await lu(); ok('pédales arrêtées (muettes) : 0 W', e.w === 0 && e.c === 0, JSON.stringify(e));
  await b.close(); process.exit(ko ? 1 : 0);
})().catch(e => { console.log('ÉCHEC ', e); process.exit(1); });
