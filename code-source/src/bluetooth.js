// Home-trainer et ceinture cardio en Bluetooth (Web Bluetooth : Chrome ou Edge sur Windows 10/11).
// Home-trainer : protocole standard FTMS (Fitness Machine Service 0x1826), géré par le Tacx Neo 2T,
//   - lecture « Indoor Bike Data » (0x2AD2) : puissance, cadence, vitesse ;
//   - envoi de la pente par le « Control Point » (0x2AD9), opération 0x11 « simulation ».
// Ceinture cardio : service standard Heart Rate (0x180D), mesure 0x2A37.

import { cadenceSure } from './cadence.js';

// UUID complets partout : certains navigateurs (Bluefy sur iPhone) n'acceptent ni les nombres courts ni les noms
const U = (n) => '0000' + n.toString(16).padStart(4, '0') + '-0000-1000-8000-00805f9b34fb';
const WAHOO_CP = 'a026e005-0a7d-4ab3-97fa-f1500f9feb8b';   // extension Wahoo (pilotage) dans le service Cycling Power
const le16 = (n) => [n & 0xFF, (n >> 8) & 0xFF];
const FEC_SVC = '6e40fec1-b5a3-f393-e0a9-e50e24dcca9e', FEC_RX = '6e40fec2-b5a3-f393-e0a9-e50e24dcca9e', FEC_TX = '6e40fec3-b5a3-f393-e0a9-e50e24dcca9e';

// cadence d'après les tours de pédalier (Cycling Power 0x2A63 ou Vitesse/Cadence 0x2A5B) : o.crank, o.crankAt, o.cadence
function crankStep(o, rev, t) {
  const now = performance.now(), sure = (c) => cadenceSure(o, o._cadence ?? o.cadence, Math.min(200, Math.round(c)), now);   // _cadence : celle du home-trainer lui-même
  if (o.crank) {
    const dr = (rev - o.crank.rev) & 0xFFFF, dt = ((t - o.crank.t) & 0xFFFF) / 1024;
    if (dr > 0 && dt > 0) { o.cadence = sure(dr / dt * 60); o.crankAt = now; }
    // certains appareils comptent les tours sans mettre à jour l'heure du dernier tour : on prend l'horloge
    else if (dr > 0 && o.crankAt) { const w = (now - o.crankAt) / 1000; if (w > 0.25) { o.cadence = sure(dr / w * 60); o.crankAt = now; } else return; }
    else if (dr > 0) o.crankAt = now;
    else if (now - (o.crankAt || 0) > 2500) o.cadence = 0;
  }
  o.crank = { rev, t };
}
// tours de pédalier dans une mesure Cycling Power (0x2A63) : [tours, heure] ou null
function cpsCrank(v) {
  const fl = v.getUint16(0, true); let o = 4;
  if (fl & 0x01) o += 1; if (fl & 0x04) o += 2; if (fl & 0x10) o += 6;
  return fl & 0x20 && v.byteLength >= o + 4 ? [v.getUint16(o, true), v.getUint16(o + 2, true)] : null;
}
// tours de pédalier dans une mesure Vitesse/Cadence (0x2A5B) : [tours, heure] ou null
function cscCrank(v) {
  const fl = v.getUint8(0), o = 1 + (fl & 1 ? 6 : 0);
  return fl & 2 && v.byteLength >= o + 4 ? [v.getUint16(o, true), v.getUint16(o + 2, true)] : null;
}

export const btAvailable = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);

// ---------- appareils mémorisés : reconnexion à l'ouverture, sans fenêtre de choix ----------
// Le navigateur n'autorise une connexion sans fenêtre que pour un appareil déjà choisi une fois ET seulement s'il
// sait les relister (navigator.bluetooth.getDevices) : appli Android, appli Windows, ou Chrome avec
// chrome://flags/#enable-experimental-web-platform-features. On garde id + nom de chaque appareil choisi.
const KNOWN_KEY = 'simvelo:btKnown';
export const btKnown = {
  all() { try { return JSON.parse(localStorage.getItem(KNOWN_KEY)) || {}; } catch (e) { return {}; } },
  get(kind) { return this.all()[kind] || null; },
  set(kind, dev) {
    if (!dev?.id) return;
    const a = this.all(), v = { id: dev.id, name: dev.name || '' };
    if (kind === 'zr') { const l = (a.zr || []).filter(x => x.id !== dev.id); l.unshift(v); a.zr = l.slice(0, 2); } else a[kind] = v;
    try { localStorage.setItem(KNOWN_KEY, JSON.stringify(a)); } catch (e) {}
  },
  forget(kind) { const a = this.all(); delete a[kind]; try { localStorage.setItem(KNOWN_KEY, JSON.stringify(a)); } catch (e) {} },
};
// l'ancienne appli Android répond à getDevices() par une liste toujours vide : seulement si elle annonce « remembers »
export const canAutoConnect = () => !!(navigator.bluetooth && navigator.bluetooth.getDevices) && (window.SIMVELO_APP !== 'android' || !!navigator.bluetooth.remembers);
export async function knownDevices() {
  if (!canAutoConnect()) return [];
  try { return await navigator.bluetooth.getDevices(); } catch (e) { return []; }
}
// Chrome : un appareil relisté doit d'abord être « vu » (annonce Bluetooth) avant de s'y connecter
export function seen(dev, ms = 12000) {
  if (!dev.watchAdvertisements) return Promise.resolve(true);
  return new Promise((res) => {
    let ac = null; try { ac = new AbortController(); } catch (e) {}
    const done = (v) => { clearTimeout(tm); try { ac?.abort(); } catch (e) {} res(v); };
    const tm = setTimeout(() => done(false), ms);
    dev.addEventListener('advertisementreceived', () => done(true), { once: true });
    dev.watchAdvertisements(ac ? { signal: ac.signal } : undefined).catch(() => done(true));
  });
}

// Connexion GATT avec délai : sur iPhone, une connexion à un appareil hors de portée n'échoue jamais, elle attend sans fin.
const gattConnect = (dev, ms = 20000) => new Promise((ok, ko) => {
  const tm = setTimeout(() => ko(new Error('connexion trop longue')), ms);
  dev.gatt.connect().then((s) => { clearTimeout(tm); ok(s); }, (e) => { clearTimeout(tm); ko(e); });
});
const COUPE = 'liaison coupée pendant la connexion';

export class FtmsSource {
  // pédales à capteur de puissance connectées (pm) : leur puissance et leur cadence remplacent celles du home-trainer,
  // qui ne sert plus qu'à la résistance. Pédales coupées ou muettes : on retrouve aussitôt les mesures du home-trainer.
  get power() { return this.pm?.live ? this.pm.power : this._power; }
  set power(w) { this._power = w; }
  get cadence() { return this.ext?.fresh ? this.ext.cadence : this.pm?.live && this.pm.hasCad ? this.pm.cadence : this._cadence; }
  set cadence(c) { this._cadence = c; }
  constructor() {
    this.label = 'Home-trainer'; this.power = 0; this.cadence = 0; this.speedKmh = 0; this.grade = 0; this.hr = 0;
    this.connected = false; this.device = null; this.cp = null; this.sentGrade = null; this.lastSend = 0; this.lastData = 0;
    this.difficulty = 1; this.onchange = null; this.queue = Promise.resolve();
  }
  // known : appareil déjà autorisé (mémorisé, voir btKnown) → pas de fenêtre de choix
  async connect(known) {
    // Le Neo 2T n'annonce pas toujours FTMS avant connexion (surtout sur Android) : on le cherche aussi
    // par son service Tacx « FE-C over BLE » et par son nom, puis on choisit le protocole après connexion.
    const dev = known || await navigator.bluetooth.requestDevice({
      // + capteurs de puissance (0x1818) : home-trainers plus anciens qui n'annoncent que « Cycling Power » (Xplova Noza S, Elite, Wahoo…)
      filters: [{ services: [U(0x1826)] }, { services: [FEC_SVC] }, { services: [U(0x1818)] }, { namePrefix: 'Tacx' }, { namePrefix: 'NEO' }, { namePrefix: 'Neo' }, { namePrefix: 'Noza' }, { namePrefix: 'NOZA' }, { namePrefix: 'Xplova' }, { namePrefix: 'XPLOVA' }],
      optionalServices: [U(0x1826), FEC_SVC, U(0x180a), U(0x1818), U(0x1816)],
    });
    if (this.pm?.connected && this.pm.device?.id === dev.id) throw new Error('PEDALES');
    this.device = dev; this.label = dev.name || 'Home-trainer'; this.manual = false;
    this.cadSrc = null; this.crank = null; this.crankAt = 0; this.hasCad = false; this.ftmsCad = null; this.cpsFl = null; this.cscFl = null;
    if (!dev.__ftmsWired) { dev.__ftmsWired = true; dev.addEventListener('gattserverdisconnected', () => this.lost(dev)); }
    try { await this.setup(dev, 3); } catch (e) { if (known) this.device = null; throw e; }
    btKnown.set('trainer', dev);
    this.onchange?.('connecté');
    return this.label;
  }
  // liaison coupée sans qu'on l'ait demandé (Bluetooth du téléphone, home-trainer en veille, mise en arrière-plan) :
  // on se reconnecte tout seul au même appareil, sans fenêtre de choix, pendant 10 min
  lost(dev) {
    if (dev !== this.device) return;
    const was = this.connected; this.connected = false; this.power = 0; this.cadence = 0; this.gen = (this.gen || 0) + 1;
    if (this.manual || this.retrying) { if (was && this.manual) this.onchange?.('déconnecté'); return; }
    this.onchange?.('reconnexion');
    this.retrying = true; const t0 = Date.now();
    const again = async () => {
      if (this.manual || dev !== this.device) { this.retrying = false; return; }
      try { await this.setup(dev, 1); this.retrying = false; this.onchange?.('reconnecté'); return; } catch (e) { this.connected = false; }
      if (Date.now() - t0 > 10 * 60e3) { this.retrying = false; this.onchange?.('déconnecté'); return; }
      setTimeout(again, Date.now() - t0 < 60e3 ? 2000 : 5000);
    };
    setTimeout(again, 700);
  }
  // abonnement aux notifications : ignoré si la liaison a été coupée depuis (évite les doublons après reconnexion)
  sub(ch, fn) { const g = this.gen || 0; ch.addEventListener('characteristicvaluechanged', (e) => { if (g === (this.gen || 0)) fn(e); }); }
  async setup(dev, tries) {
    this.queue = Promise.resolve(); this.wq = new Map(); this.wRun = 0;   // une écriture restée en suspens sur l'ancienne liaison ne bloque pas la nouvelle
    let server = null, err = null;
    for (let k = 0; k < tries && !server; k++) {           // Android : la 1re connexion GATT échoue souvent
      try { server = await gattConnect(dev); } catch (e) { err = e; await new Promise(r => setTimeout(r, 800)); }
    }
    if (!server) throw err;
    // une coupure pendant les étapes suivantes (dont certaines ignorent les erreurs) change this.gen : sans ce contrôle,
    // l'appli croyait le home-trainer connecté sur une liaison morte et ne réessayait plus jamais (12.09)
    const g = this.gen || 0;
    this.svcIds = [];   // pour le diagnostic : services vus sur l'appareil
    try { this.svcIds = (await server.getPrimaryServices()).map(x => { const m = /^0000([0-9a-f]{4})-0000-1000/.exec(x.uuid); return m ? m[1] : x.uuid.slice(0, 8); }); } catch (e) {}
    let svc = null;
    try { svc = await server.getPrimaryService(U(0x1826)); } catch (e) {}
    let fec = null;
    if (!svc) try { fec = await server.getPrimaryService(FEC_SVC); } catch (e) {}
    if (svc) await this.startFtms(svc);
    else if (fec) await this.startFec(fec);
    else await this.startCps(await server.getPrimaryService(U(0x1818)));
    // vibrations « Road Feel » du Neo : page Tacx 0xFC, passe par le service FE-C même quand on roule en FTMS
    this.fecTx = this.mode === 'fec' ? this.cp : null; this.feel = null;
    if (!this.fecTx) try { this.fecTx = await (await server.getPrimaryService(FEC_SVC)).getCharacteristic(FEC_TX); } catch (e) {}
    if (g !== (this.gen || 0)) throw new Error(COUPE);
    this.connected = true; this.sentGrade = null; this.ergOn = false; this.lastData = performance.now();
  }
  async startFtms(svc) {
    this.mode = 'ftms'; this.ftmsCad = null; this.cpsAt = performance.now();
    // certains home-trainers FTMS ne mettent pas la cadence dans « Indoor Bike Data » : on écoute aussi leurs tours de pédalier
    for (const [sv, ch, fn, tag] of [[0x1816, 0x2A5B, cscCrank, 'csc'], [0x1818, 0x2A63, cpsCrank, 'cps']]) {
      try {
        const c = await (await this.device.gatt.getPrimaryService(U(sv))).getCharacteristic(U(ch));
        this.sub(c, (e) => { const r = fn(e.target.value); if (!r || this.ftmsCad) return; if (!this.cadSrc || this.cadSrc === tag) { this.cadSrc = tag; this.crankData(r[0], r[1]); } });
        await c.startNotifications();
      } catch (e) {}
    }
    const data = await svc.getCharacteristic(U(0x2AD2));
    this.sub(data, (e) => this.parse(e.target.value));
    await data.startNotifications();
    try {
      this.cp = await svc.getCharacteristic(U(0x2AD9));
      this.sub(this.cp, () => {});   // réponses du home-trainer (accusés)
      await this.cp.startNotifications();
      await this.write([0x00]);          // demande de contrôle
      await this.write([0x07]);          // démarrage / reprise
    } catch (e) { console.warn('pilotage de la résistance indisponible', e); this.cp = null; }
  }
  // « Cycling Power » seul (0x1818) : puissance + cadence lues ; résistance par l'extension Wahoo si le home-trainer l'a
  async startCps(svc) {
    this.mode = 'cps'; this.crank = null; this.hasCad = false; this.cpsAt = performance.now();
    // cadence : dans la mesure de puissance si le home-trainer l'y met, sinon par le service Vitesse/Cadence (0x1816) s'il existe
    try {
      const csc = await (await this.device.gatt.getPrimaryService(U(0x1816))).getCharacteristic(U(0x2A5B));
      this.sub(csc, (e) => { const v = e.target.value, fl = v.getUint8(0), o = 1 + (fl & 1 ? 6 : 0); this.cscFl = fl; if (fl & 2 && v.byteLength >= o + 4) { this.cadSrc = 'csc'; this.crankData(v.getUint16(o, true), v.getUint16(o + 2, true)); } });
      await csc.startNotifications();
    } catch (e) {}
    const m = await svc.getCharacteristic(U(0x2A63));
    this.sub(m, (e) => this.parseCps(e.target.value));
    await m.startNotifications();
    this.cp = null;
    try {
      this.cp = await svc.getCharacteristic(WAHOO_CP);
      this.sub(this.cp, () => {});
      await this.cp.startNotifications();
      await this.write([0x20, 0xEE, 0xFC]);                                     // déverrouillage
      await this.write([0x43, ...le16(85 * 100), ...le16(40), ...le16(510)]);    // mode simulation : masse 85 kg, Crr 0,004, CdA 0,51
    } catch (e) { console.warn('Cycling Power sans pilotage de la résistance', e); this.cp = null; }
  }
  parseCps(v) {
    const fl = v.getUint16(0, true); let o = 4;
    this.power = Math.max(0, v.getInt16(2, true));
    if (fl & 0x01) o += 1; if (fl & 0x04) o += 2; if (fl & 0x10) o += 6;
    this.cpsFl = fl;
    if (fl & 0x20 && v.byteLength >= o + 4 && this.cadSrc !== 'csc') this.cadSrc = 'cps';
    if (fl & 0x20 && v.byteLength >= o + 4 && this.cadSrc === 'cps') this.crankData(v.getUint16(o, true), v.getUint16(o + 2, true));
    this.lastData = performance.now();
  }
  crankData(rev, t) { this.hasCad = true; crankStep(this, rev, t); }
  // aucun capteur de cadence (ex. Xplova Noza S en Bluetooth) : cadence inconnue, à ne pas afficher
  // texte du diagnostic (onglet Matériel) : d'où vient la cadence
  get cadInfo() {
    const src = this.ext?.fresh ? 'capteur de cadence ' + this.ext.label : this.pm?.live && this.pm.hasCad ? 'pédales ' + this.pm.label : this.mode === 'ftms' ? (this.ftmsCad === false ? (this.cadSrc ? 'manivelle (' + this.cadSrc + ')' : 'non envoyée') : 'FTMS') : this.mode === 'fec' ? 'FE-C' : this.cadSrc === 'csc' ? 'capteur vitesse/cadence (1816)' : this.cadSrc === 'cps' ? 'manivelle (Cycling Power)' : 'non envoyée';
    return this.label + ' · ' + this.mode + ' · cadence : ' + src + (this.mode === 'cps' ? ' · flags ' + (this.cpsFl ?? '?').toString(16) + (this.cscFl != null ? '/' + this.cscFl.toString(16) : '') : '') + (this.svcIds?.length ? ' · services ' + this.svcIds.join(',') : '');
  }
  get noCad() { return !this.ext?.fresh && !(this.pm?.live && this.pm.hasCad) && (this.mode === 'cps' || (this.mode === 'ftms' && this.ftmsCad === false)) && !this.hasCad && performance.now() - (this.cpsAt || 0) > 5000; }
  // Tacx FE-C over BLE : messages ANT+ FE-C transportés en Bluetooth
  async startFec(svc) {
    this.mode = 'fec';
    const rx = await svc.getCharacteristic(FEC_RX);
    this.sub(rx, (e) => this.parseFec(e.target.value));
    await rx.startNotifications();
    this.cp = await svc.getCharacteristic(FEC_TX);
  }
  parseFec(v) {
    if (v.byteLength < 12 || v.getUint8(0) !== 0xA4) return;
    const p = 4, page = v.getUint8(p);
    if (page === 0x10) { this.speedKmh = v.getUint16(p + 4, true) / 1000 * 3.6; const hr = v.getUint8(p + 6); if (hr && hr !== 0xFF) this.hr = hr; }
    else if (page === 0x19) {
      const cad = v.getUint8(p + 2); this.cadence = cad === 0xFF ? 0 : cadenceSure(this, this._cadence, cad, performance.now());
      this.power = v.getUint8(p + 5) | ((v.getUint8(p + 6) & 0x0F) << 8);
      if (this.power === 0xFFF) this.power = 0;
    } else return;
    this.lastData = performance.now();
  }
  fecPage(page, ch = this.cp) {
    const msg = [0xA4, 0x09, 0x4F, 0x05, ...page];
    msg.push(msg.reduce((a, b) => a ^ b, 0));
    return this.send('fec' + page[0] + (ch === this.cp ? '' : 'tx'), () => (ch.writeValueWithoutResponse || ch.writeValue).call(ch, new Uint8Array(msg)));
  }
  write(bytes) {
    const cp = this.cp, op = bytes[0];
    // pente, ERG, extension Wahoo : seul le DERNIER ordre de chaque sorte compte
    return this.send([0x11, 0x05, 0x46, 0x42].includes(op) ? 'cp' + op : null, () => (cp.writeValueWithResponse || cp.writeValue).call(cp, new Uint8Array(bytes)));
  }
  // Écritures Bluetooth l'une après l'autre, jamais en parallèle. Si une écriture traîne (Android, home-trainer lent),
  // les ordres de même sorte en attente sont REMPLACÉS par le plus récent au lieu de s'empiler : avant, chaque
  // changement de pente attendait derrière toutes les anciennes (jusqu'à 15 s de retard sur les vitesses virtuelles).
  send(key, fn) {
    const q = this.wq ||= new Map(); if (key == null) key = Symbol();
    const old = q.get(key); let res; const p = new Promise((r) => { res = r; });
    q.delete(key); q.set(key, { fn, rs: old ? [...old.rs, res] : [res] });
    if (!this.wRun) this.pump(this.wRun = (this.wGen || 0) + 1);
    return p;
  }
  async pump(run) {
    this.wGen = run;
    while (this.wq.size && this.wRun === run) {
      const [k, e] = this.wq.entries().next().value; this.wq.delete(k);
      const t0 = performance.now();
      try { await Promise.race([e.fn(), new Promise((_, rej) => setTimeout(() => rej(new Error('écriture trop longue')), 4000))]); } catch (x) { console.warn('écriture Bluetooth', x); }
      this.wLag = performance.now() - t0; e.rs.forEach((r) => r());
    }
    if (this.wRun === run) this.wRun = 0;
  }
  parse(v) {
    const flags = v.getUint16(0, true); let o = 2;
    if (!(flags & 0x1)) { this.speedKmh = v.getUint16(o, true) / 100; o += 2; }   // vitesse instantanée
    if (flags & 0x2) o += 2;                                                       // vitesse moyenne
    if (flags & 0x4) { this.cadence = cadenceSure(this, this._cadence, v.getUint16(o, true) / 2, performance.now()); o += 2; this.ftmsCad = true; }   // cadence (0,5 tr/min)
    else this.ftmsCad = this.ftmsCad || false;
    if (flags & 0x8) o += 2;                                                       // cadence moyenne
    if (flags & 0x10) o += 3;                                                      // distance totale
    if (flags & 0x20) o += 2;                                                      // niveau de résistance
    if (flags & 0x40) { this.power = Math.max(0, v.getInt16(o, true)); o += 2; }   // puissance instantanée
    if (flags & 0x80) o += 2;                                                      // puissance moyenne
    if (flags & 0x100) o += 5;                                                     // énergie
    if (flags & 0x200) { this.hr = v.getUint8(o); o += 1; }                         // pouls (si transmis)
    this.lastData = performance.now();
  }
  // pente reçue du simulateur : envoyée au home-trainer au plus une fois par seconde, si elle a changé
  // mode ERG : puissance imposée (W) ; null = retour au mode simulation (pente)
  setTarget(w) {
    this.target = w;
    if (!this.connected || !this.cp) return;
    if (w == null) { if (this.ergOn) { this.ergOn = false; this.sentGrade = null; } return; }
    w = Math.max(0, Math.min(2000, Math.round(w)));
    const now = performance.now();
    if (this.ergOn && (now - this.lastErg < 1000 || (Math.abs(w - this.sentTarget) < 3 && now - this.lastErg < 5000))) return;
    this.ergOn = true; this.lastErg = now; this.sentTarget = w;
    if (this.mode === 'fec') { const q = w * 4; this.fecPage([0x31, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, q & 0xFF, q >> 8]); }
    else if (this.mode === 'cps') this.write([0x42, ...le16(w)]);
    else this.write([0x05, w & 0xFF, (w >> 8) & 0xFF]);
  }
  setGrade(g) {
    this.grade = g;
    if (!this.connected || !this.cp || this.ergOn) return;
    // vgEff : vitesses virtuelles (main.js vgStep) = pente déjà calculée, vent compris → envoyée telle quelle, sans vent ni CdA
    const vgm = this.vgEff != null, now = performance.now(), eff = vgm ? this.vgEff : (g < 0 && this.descMoitie ? g / 2 : g) * this.difficulty * (this.load || 1) + (this.gearOff || 0);   // gearOff : vitesses (manettes, sans vitesses virtuelles) ; load : (cycliste + vélo + sacoches) / (cycliste + vélo)
    if (this.sentGrade !== null && (now - this.lastSend < (vgm ? 500 : 1000) || (Math.abs(eff - this.sentGrade) < (vgm ? 0.002 : 0.001) && this.crr === this.sentCrr))) return;
    this.lastSend = now; this.sentGrade = eff; this.sentCrr = this.crr;
    const grade = Math.round(Math.max(-0.2, Math.min(0.2, eff)) * 10000);   // en 0,01 %
    if (this.mode === 'cps') { this.write([0x46, ...le16(Math.round((Math.max(-0.2, Math.min(0.2, eff)) + 1) * 32767))]); return; }   // extension Wahoo : pente
    if (this.mode === 'fec') {                    // page 51 « Track Resistance » : pente en 0,01 % décalée de 200 %, Crr en 5e-5
      const g = grade + 20000;
      this.fecPage([0x33, 0xFF, 0xFF, 0xFF, 0xFF, g & 0xFF, g >> 8, Math.min(254, Math.round((this.crr || 0.004) / 5e-5))]);
      return;
    }
    const b = new DataView(new ArrayBuffer(7));
    b.setUint8(0, 0x11); b.setInt16(1, vgm ? 0 : Math.max(-32000, Math.min(32000, Math.round((this.wind || 0) * 1000))), true); b.setInt16(3, grade, true); b.setUint8(5, Math.min(255, Math.round((this.crr || 0.004) / 1e-4))); b.setUint8(6, vgm ? 0 : 51); // vent 0, pente, Crr 0,004, CdA 0,51 kg/m
    this.write([...new Uint8Array(b.buffer)]);
  }
  // Road Feel (Tacx Neo) : 0 arrêt, 1 dalles béton, 3 pavés durs, 4 pavés doux, 6 tout-terrain, 7 gravier, 9 planches
  // intensité 0-100 % (limitée à 70 % : au-delà, Tacx ne garantit rien)
  get roadFeel() { return !!this.fecTx; }
  setRoadFeel(pattern, intensity) {
    if (!this.connected || !this.fecTx) return;
    const i = pattern ? Math.max(0, Math.min(70, Math.round(intensity))) : 0, key = pattern + ':' + i, now = performance.now();
    if (key === this.feel && now - (this.feelT || 0) < 15000) return;   // renvoyé toutes les 15 s par sécurité
    if (key !== this.feel && now - (this.feelT || 0) < 1500 && pattern) return;
    this.feel = key; this.feelT = now;
    this.fecPage([0xFC, 0x00, 0x00, 0x00, 0x00, pattern, pattern ? i : 0, 0x00], this.fecTx);
  }
  update() {
    // sans données depuis 3 s (on ne pédale plus ou liaison coupée) : puissance nulle
    if (performance.now() - this.lastData > 3000) { this.power = 0; this.cadence = 0; }
    if (this.ext?.fresh) this.cadence = this.ext.cadence;   // capteur de cadence séparé : il a toujours la priorité
  }
  disconnect() { this.manual = true; try { if (this.fecTx && this.feel && !this.feel.startsWith('0:')) this.setRoadFeel(0, 0); this.device?.gatt?.disconnect(); } catch (e) {} this.connected = false; }
}

// Pédales (ou manivelle, moyeu) à capteur de puissance : Favero ASSIOMA, Garmin Rally, Wahoo POWRLINK, Look Keo, 4iiii, Stages…
// service standard Cycling Power (0x1818), mesure 0x2A63 : puissance, et cadence par les tours de pédalier.
// Avec un home-trainer connecté : voir FtmsSource.pm. Sans home-trainer connecté (rouleaux, home-trainer classique) :
// cet objet est lui-même la source de puissance, sans pilotage de la résistance.
export class PowerMeter {
  constructor() {
    this.label = 'Pédales'; this.power = 0; this.cadence = 0; this.grade = 0; this.hasCad = false;
    this.connected = false; this.device = null; this.onchange = null; this.last = -1e9; this.gen = 0;
  }
  // known : appareil déjà autorisé (voir btKnown) → pas de fenêtre de choix ; trainer : le home-trainer connecté.
  async connect(known, { trainer } = {}) {
    const dev = known || await navigator.bluetooth.requestDevice({
      filters: [{ services: [U(0x1818)] }, { namePrefix: 'ASSIOMA' }, { namePrefix: 'Assioma' }],
      optionalServices: [U(0x1818), U(0x1826)],
    });
    if (trainer?.connected && trainer.device?.id === dev.id) throw new Error('TRAINER');
    this.device = dev; this.label = dev.name || 'Pédales'; this.manual = false;
    if (!dev.__pmWired) { dev.__pmWired = true; dev.addEventListener('gattserverdisconnected', () => this.lost(dev)); }
    try { await this.setup(dev, 3); } catch (e) { this.device = null; this.gen++; try { dev.gatt.disconnect(); } catch (x) {} throw e; }
    btKnown.set('pm', dev);
    this.onchange?.('connecté');
    return this.label;
  }
  async setup(dev, tries) {
    let server = null, err = null;
    for (let k = 0; k < tries && !server; k++) {           // Android : la 1re connexion GATT échoue souvent
      try { server = await gattConnect(dev); } catch (e) { err = e; await new Promise(r => setTimeout(r, 800)); }
    }
    if (!server) throw err;
    const g = this.gen;
    // beaucoup de home-trainers annoncent aussi « Cycling Power » : ce n'est pas leur place ici
    let ht = false; try { ht = !!await server.getPrimaryService(U(0x1826)); } catch (e) {}
    if (ht) throw new Error('TRAINER');
    const ch = await (await server.getPrimaryService(U(0x1818))).getCharacteristic(U(0x2A63));
    this.crank = null; this.crankAt = 0; this.hasCad = false;
    ch.addEventListener('characteristicvaluechanged', (e) => { if (g === this.gen) this.parse(e.target.value); });
    await ch.startNotifications();
    if (g !== this.gen) throw new Error(COUPE);
    this.connected = true;
  }
  parse(v) {
    this.power = Math.max(0, v.getInt16(2, true)); this.last = performance.now();
    const r = cpsCrank(v); if (r) { this.hasCad = true; crankStep(this, r[0], r[1]); }
  }
  // liaison coupée (pédales endormies, Bluetooth) : reconnexion automatique aux mêmes pédales pendant 10 min
  lost(dev) {
    if (dev !== this.device) return;
    this.connected = false; this.power = 0; this.cadence = 0; this.gen++;
    if (this.manual || this.retrying) return;
    this.onchange?.('reconnexion'); this.retrying = true; const t0 = Date.now();
    const again = async () => {
      if (this.manual || dev !== this.device) { this.retrying = false; return; }
      try { await this.setup(dev, 1); this.retrying = false; this.onchange?.('reconnecté'); return; } catch (e) { this.connected = false; }
      if (Date.now() - t0 > 10 * 60e3) { this.retrying = false; this.onchange?.('déconnecté'); return; }
      setTimeout(again, Date.now() - t0 < 60e3 ? 2000 : 5000);
    };
    setTimeout(again, 700);
  }
  get live() { return this.connected && performance.now() - this.last < 5000; }
  get noCad() { return this.live && !this.hasCad && !this.ext?.fresh; }
  // même interface que le home-trainer (src dans main.js) ; ext : capteur de cadence séparé, prioritaire
  setGrade(g) { this.grade = g; }
  setTarget() {}
  update() {
    if (performance.now() - this.last > 3000) { this.power = 0; this.cadence = 0; }   // on ne pédale plus : les pédales se taisent
    if (this.ext?.fresh) this.cadence = this.ext.cadence;
  }
  disconnect() { this.manual = true; try { this.device?.gatt?.disconnect(); } catch (e) {} this.connected = false; this.power = 0; this.cadence = 0; }
}

// Capteur de cadence séparé (Garmin, Wahoo RPM, Magene… : service Vitesse/Cadence 0x1816), pour les home-trainers qui
// n'envoient pas la cadence (Xplova Noza S). Reconnexion automatique héritée des pédales : ces capteurs s'endorment vite.
export class CadenceSensor extends PowerMeter {
  constructor() { super(); this.label = 'Capteur de cadence'; }
  async connect(known, { trainer, pm } = {}) {
    const dev = known || await navigator.bluetooth.requestDevice({ filters: [{ services: [U(0x1816)] }], optionalServices: [U(0x1816)] });
    if (trainer?.connected && trainer.device?.id === dev.id) throw new Error('TRAINER');
    if (pm?.connected && pm.device?.id === dev.id) throw new Error('PEDALES');
    this.device = dev; this.label = dev.name || 'Capteur de cadence'; this.manual = false;
    if (!dev.__cadWired) { dev.__cadWired = true; dev.addEventListener('gattserverdisconnected', () => this.lost(dev)); }
    try { await this.setup(dev, 3); } catch (e) { this.device = null; this.gen++; try { dev.gatt.disconnect(); } catch (x) {} throw e; }
    btKnown.set('cad', dev);
    this.onchange?.('connecté');
    return this.label;
  }
  async setup(dev, tries) {
    let server = null, err = null;
    for (let k = 0; k < tries && !server; k++) { try { server = await gattConnect(dev); } catch (e) { err = e; await new Promise(r => setTimeout(r, 800)); } }
    if (!server) throw err;
    const g = this.gen, ch = await (await server.getPrimaryService(U(0x1816))).getCharacteristic(U(0x2A5B));
    this.crank = null; this.crankAt = 0;
    ch.addEventListener('characteristicvaluechanged', (e) => { if (g !== this.gen) return; const r = cscCrank(e.target.value); if (r) { crankStep(this, r[0], r[1]); this.last = performance.now(); } });
    await ch.startNotifications();
    if (g !== this.gen) throw new Error(COUPE);
    this.connected = true;
  }
  // connecté ; données de plus de 4 s : cadence nulle (un capteur de cadence se tait quand on arrête de pédaler)
  get fresh() {
    if (!this.connected) return false;
    if (performance.now() - Math.max(this.last, this.crankAt || 0) > 4000) this.cadence = 0;
    return true;
  }
}

// Wahoo KICKR CLIMB (12.80, Patrick) : le mât qui lève et baisse l'avant du vélo. D'habitude c'est un home-trainer KICKR qui lui
// transmet la pente (liaison ANT entre eux, sans l'appli) ; connecté ici, il reçoit directement la VRAIE pente de la route,
// même en séance ERG ou avec les vitesses virtuelles, où la pente envoyée au home-trainer n'est plus celle de la route.
// Protocole relevé sur un vrai CLIMB (micrologiciel 1.0.4) par le projet libre openclimb, docs/climb/bluetooth.md :
//   service a026ee01, caractéristique a026e002 (écouter AVANT d'écrire) ;
//   30 12 <pente en % × 100 + 20000> = aller à cette pente : le mât s'arrête 3 s après le dernier ordre, donc on répète
//   jusqu'à la réponse 01 30 01 12 01 (arrivé) ; 30 09 = arrêt.
// Ne JAMAIS envoyer d'autres ordres : 30 05 n'a pas de butée, 30 07 efface le réglage d'usine.
const CLIMB_SVC = 'a026ee01-0a7d-4ab3-97fa-f1500f9feb8b', CLIMB_CMD = 'a026e002-0a7d-4ab3-97fa-f1500f9feb8b';
export class ClimbMast extends PowerMeter {
  constructor() { super(); this.label = 'KICKR CLIMB'; this.target = 0; this.until = 0; this.sent = null; this.there = true; }
  async connect(known) {
    const dev = known || await navigator.bluetooth.requestDevice({ filters: [{ namePrefix: 'KICKR CLIMB' }, { namePrefix: 'Wahoo CLIMB' }], optionalServices: [CLIMB_SVC] });
    this.device = dev; this.label = dev.name || 'KICKR CLIMB'; this.manual = false;
    if (!dev.__climbWired) { dev.__climbWired = true; dev.addEventListener('gattserverdisconnected', () => this.lost(dev)); }
    try { await this.setup(dev, 3); } catch (e) { this.device = null; this.gen++; try { dev.gatt.disconnect(); } catch (x) {} throw e; }
    btKnown.set('climb', dev);
    this.onchange?.('connecté');
    return this.label;
  }
  async setup(dev, tries) {
    let server = null, err = null;
    for (let k = 0; k < tries && !server; k++) { try { server = await gattConnect(dev); } catch (e) { err = e; await new Promise(r => setTimeout(r, 800)); } }
    if (!server) throw err;
    const g = this.gen, ch = await (await server.getPrimaryService(CLIMB_SVC)).getCharacteristic(CLIMB_CMD);
    ch.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value; if (g !== this.gen || v.byteLength < 5 || v.getUint8(0) !== 1 || v.getUint8(1) !== 0x30 || v.getUint8(3) !== 0x12) return;
      if (v.getUint8(2) === 1 && v.getUint8(4) === 1 && !this.there && performance.now() - this.sentT > 150) { this.there = true; this.stop = true; }
    });
    await ch.startNotifications();
    if (g !== this.gen) throw new Error(COUPE);
    this.ch = ch; this.busy = false; this.sent = null; this.there = true; this.stop = false; this.connected = true;
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 500);
  }
  // pente de la route (0,05 = 5 %), rappelée à chaque pas de la sortie : en pause, plus d'appel, donc plus de mouvement
  follow(g) { this.target = Math.max(-10, Math.min(20, g * 100)); this.until = performance.now() + 2500; }
  // fin de sortie : retour à plat, 20 s au plus
  level() { this.target = 0; this.until = performance.now() + 20000; }
  tick() {
    const now = performance.now(); if (!this.connected) { clearInterval(this.timer); return; }
    if (this.stop && !this.busy) { this.stop = false; if (this.there) this.write([0x30, 0x09]); }   // arrivé : arrêt, dès que l'écriture précédente est finie
    if (now > this.until) { if (!this.there) this.sent = null; return; }   // pause en plein mouvement : l'ordre repart à la reprise
    // nouvelle pente seulement si elle a changé de 0,3 % : le moteur ne travaille pas sans arrêt
    if (this.sent === null || Math.abs(this.target - this.sent) >= 0.3 || (this.target === 0 && this.sent !== 0)) { this.sent = this.target; this.there = false; this.sentT = this.t0 = now; }
    if (this.there || now - this.t0 > 20000) return;   // arrivé, ou bloqué : on n'insiste pas
    this.write([0x30, 0x12, ...le16(Math.round(this.sent * 100) + 20000)]);
  }
  async write(b) {
    if (this.busy) return; this.busy = true; const ch = this.ch;
    try { await Promise.race([(ch.writeValueWithoutResponse || ch.writeValue).call(ch, new Uint8Array(b)), new Promise(r => setTimeout(r, 3000))]); } catch (e) { console.warn('CLIMB', e); }
    if (ch === this.ch) this.busy = false;
  }
  async disconnect() { const on = this.connected, d = this.device; this.manual = true; this.connected = false; clearInterval(this.timer); if (on) { this.busy = false; await this.write([0x30, 0x09]); } try { d?.gatt?.disconnect(); } catch (e) {} }
}

export class HeartRate {
  constructor() { this.bpm = 0; this.connected = false; this.device = null; this.onchange = null; this.last = 0; this.gen = 0; }
  async connect(known) {
    const dev = known || await navigator.bluetooth.requestDevice({ filters: [{ services: [U(0x180D)] }] });
    this.device = dev; this.manual = false;
    if (!dev.__hrWired) { dev.__hrWired = true; dev.addEventListener('gattserverdisconnected', () => this.lost(dev)); }
    try { await this.setup(dev); } catch (e) { if (known) this.device = null; throw e; }
    btKnown.set('hr', dev);
    this.onchange?.('connectée');
    return dev.name || 'Ceinture cardio';
  }
  async setup(dev) {
    const server = await gattConnect(dev), g = this.gen;
    const ch = await (await server.getPrimaryService(U(0x180D))).getCharacteristic(U(0x2A37));
    ch.addEventListener('characteristicvaluechanged', (e) => {
      if (g !== this.gen) return;
      const v = e.target.value, f = v.getUint8(0);
      this.bpm = f & 1 ? v.getUint16(1, true) : v.getUint8(1); this.last = performance.now();
    });
    await ch.startNotifications();
    if (g !== this.gen) throw new Error(COUPE);
    this.connected = true;
  }
  // liaison coupée : reconnexion automatique à la même ceinture pendant 10 min
  lost(dev) {
    if (dev !== this.device) return;
    this.connected = false; this.bpm = 0; this.gen++;
    if (this.manual || this.retrying) return;
    this.onchange?.('reconnexion'); this.retrying = true; const t0 = Date.now();
    const again = async () => {
      if (this.manual || dev !== this.device) { this.retrying = false; return; }
      try { await this.setup(dev); this.retrying = false; this.onchange?.('reconnectée'); return; } catch (e) { this.connected = false; }
      if (Date.now() - t0 > 10 * 60e3) { this.retrying = false; this.onchange?.('déconnectée'); return; }
      setTimeout(again, Date.now() - t0 < 60e3 ? 2000 : 5000);
    };
    setTimeout(again, 700);
  }
  get value() { return performance.now() - this.last < 5000 ? this.bpm : 0; }
  disconnect() { this.manual = true; try { this.device?.gatt?.disconnect(); } catch (e) {} this.connected = false; }
}
