// Manettes du vélo Zwift Ride (boutons au guidon) en Web Bluetooth.
// Protocole public d'après le projet libre BikeControl (ex-SwiftControl) :
// service 0xFC82 (ou 00000001-19ca-…), on écrit « RideOn » sur SYNC_RX, les boutons arrivent
// en notifications sur ASYNC : octet 0x23 puis message protobuf { 1: masque des boutons (bit à 0 = appuyé),
// 3: palettes analogiques { 1: position (0 gauche, 1 droite), 2: valeur sint32 } }.
// Les Zwift Ride V2 (micrologiciel 1.3 et plus) cachent ce service tant qu'ils n'ont pas été déverrouillés dans Zwift.
import { btKnown } from './bluetooth.js';
const BASE = (n) => `0000000${n}-19ca-4651-86e5-fa29dcdd09d1`;
// UUID toujours en texte complet : Bluefy (iPad/iPhone) refuse les nombres et les noms courts (« échec · 2 » sans fenêtre, 11.49)
const SVC16 = '0000fc82-0000-1000-8000-00805f9b34fb', BATT = '0000180f-0000-1000-8000-00805f9b34fb', BATT_LVL = '00002a19-0000-1000-8000-00805f9b34fb', SVC = BASE(1), ASYNC = BASE(2), RX = BASE(3), TX = BASE(4);
const RIDE_ON = [0x52, 0x69, 0x64, 0x65, 0x4f, 0x6e];
export const BTN = {
  left: 0x1, up: 0x2, right: 0x4, down: 0x8, a: 0x10, b: 0x20, y: 0x40, z: 0x80,
  shiftUpL: 0x100, shiftDnL: 0x200, powerL: 0x400, onOffL: 0x800,
  shiftUpR: 0x1000, shiftDnR: 0x2000, powerR: 0x4000, onOffR: 0x8000,
};

// lecture protobuf minimale (varint, longueur)
function varint(b, i) { let v = 0, m = 1; for (;;) { const x = b[i++]; v += (x & 0x7f) * m; if (!(x & 0x80)) return [v, i]; m *= 128; } }
export function parseKeypad(b) {
  let i = 0, map = 0xffffffff; const paddles = [];
  while (i < b.length) {
    let tag; [tag, i] = varint(b, i); const f = tag >> 3, wt = tag & 7;
    if (wt === 0) { let v; [v, i] = varint(b, i); if (f === 1) map = v; }
    else if (wt === 2) {
      let len; [len, i] = varint(b, i); const sub = b.subarray(i, i + len); i += len;
      if (f === 3) { let j = 0, loc = 0, val = 0;
        while (j < sub.length) { let t; [t, j] = varint(sub, j); let v; [v, j] = varint(sub, j);
          if (t >> 3 === 1) loc = v; else if (t >> 3 === 2) val = (v % 2 ? -(v + 1) / 2 : v / 2); }
        paddles.push({ loc, val }); }
    } else if (wt === 5) i += 4; else if (wt === 1) i += 8; else break;
  }
  let pressed = 0; for (const k in BTN) if (!(map & BTN[k])) pressed |= BTN[k];   // bit à 0 = appuyé
  return { pressed, paddles };
}

// Le Zwift Ride annonce DEUX appareils « Zwift Ride » (un par manette), mais la manette GAUCHE est le relais :
// la droite lui est déjà reliée et ses boutons arrivent par la gauche (constaté par le projet libre BikeControl,
// qui ne se connecte qu'à la gauche : données fabricant Zwift 0x094A, 1er octet 0x08 = gauche, 0x07 = droite).
// Se connecter aussi à la droite lui fait lâcher la gauche → boutons qui disparaissent, coupures.
// On ne propose donc que la gauche dans la fenêtre de choix ; « recherche élargie » garde l'ancien comportement.
const LEFT_KEYS = BTN.left | BTN.up | BTN.right | BTN.down | BTN.shiftUpL | BTN.shiftDnL | BTN.powerL | BTN.onOffL;
const RIGHT_KEYS = BTN.a | BTN.b | BTN.y | BTN.z | BTN.shiftUpR | BTN.shiftDnR | BTN.powerR | BTN.onOffR;
const ZWIFT_CO = 0x094a, RIDE_LEFT = 0x08;
const DEV_INFO = '0000180a-0000-1000-8000-00805f9b34fb', FW_REV = '00002a26-0000-1000-8000-00805f9b34fb';
const wait = (ms) => new Promise(r => setTimeout(r, ms));
export class ZwiftRideCtl {
  constructor() { this.vus = { gauche: false, droite: false }; this.devs = []; this.onpress = null; this.onrelease = null; this.onpaddle = null; this.onchange = null; this.name = ''; this.battery = null; this.lastMsg = 0; }
  get connected() { return this.devs.some(d => d.ok); }
  get count() { return this.devs.length; }
  get retrying() { return this.devs.some(d => d.retrying); }
  // côtés reconnus ('gauche' / 'droite') d'après les boutons appuyés
  sides() { return this.devs.map(d => d.side); }
  get ids() { return this.devs.map(d => d.dev.id); }
  // micrologiciel 1.3 et plus = Zwift Ride V2 : Zwift le verrouille (il faut l'avoir déverrouillé dans Zwift)
  get v2() { return this.devs.some(d => { const m = /^(\d+)\.(\d+)/.exec(d.fw || ''); return !!m && (+m[1] > 1 || (+m[1] === 1 && +m[2] >= 3)); }); }
  async connect(broad = false) {
    if (!navigator.bluetooth) throw new Error('Bluetooth indisponible dans ce navigateur');
    // iPhone / iPad (Bluefy) : le filtre « données fabricant » n'y est pas fiable (liste vide constatée chez un testeur iPad) → recherche par nom
    // ou par le service annoncé FC82 (iOS ne donne pas toujours le nom de l'appareil avant connexion)
    const IOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    // appli iPhone / iPad BRIKO-RIDE (pont natif simvelo-native.js) : elle lit les données fabricant → filtre « manette gauche » comme sur Android
    // (sans ça, les deux « Zwift Ride » étaient proposés et on tombait sur la droite : boutons de gauche et plateaux muets, 01/2027)
    const NATIF = !!window.SIMVELO_APP && !!navigator.bluetooth?.remembers;
    if (IOS && !NATIF) {
      const opt = [SVC16, SVC, BATT, DEV_INFO];
      let dev;
      try { dev = await navigator.bluetooth.requestDevice(broad ? { filters: [{ namePrefix: 'Zwift' }, { services: [SVC16] }], optionalServices: opt }
        : { filters: [{ namePrefix: 'Zwift Ride' }, { namePrefix: 'Zwift Play' }, { namePrefix: 'Zwift Click' }, { services: [SVC16] }], optionalServices: opt }); }
      catch (e) {   // demande refusée d'emblée par le navigateur (pas « aucun appareil choisi ») : liste de tous les appareils
        if (e && e.name === 'NotFoundError') throw e;
        dev = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: opt });
      }
      return this.attach(dev);
    }
    const filters = broad ? ([{ namePrefix: 'Zwift' }, { services: [SVC16] }, { manufacturerData: [{ companyIdentifier: ZWIFT_CO }] }])
      : [{ manufacturerData: [{ companyIdentifier: ZWIFT_CO, dataPrefix: new Uint8Array([RIDE_LEFT]) }] }];
    const opts = (f) => ({ filters: f, optionalServices: [SVC16, SVC, BATT, DEV_INFO] });
    let dev;
    try { dev = await navigator.bluetooth.requestDevice(opts(filters)); }
    catch (e) {   // navigateur qui ne gère pas le filtre « données fabricant » (Bluefy sur iPhone ?) : recherche élargie
      if (broad || e.name !== 'TypeError') throw e;
      dev = await navigator.bluetooth.requestDevice(opts([{ namePrefix: 'Zwift' }, { manufacturerData: [{ companyIdentifier: ZWIFT_CO }] }]));
    }
    return this.attach(dev);
  }
  // appareil déjà autorisé (mémorisé) : connexion sans fenêtre de choix
  async attach(dev, tries = 3) {
    if (this.devs.some(d => d.dev.id === dev.id)) throw new Error('SAME');
    const d = { dev, prev: 0, side: null, battery: null, fw: null, ok: false, gen: 0, manual: false };
    this.name = dev.name || 'Zwift Ride';
    if (!dev.__zrWired) { dev.__zrWired = true; dev.addEventListener('gattserverdisconnected', () => { const x = this.devs.find(y => y.dev === dev); if (x) this.lost(x); }); }
    this.devs.push(d);
    try { await this.setup(d, tries); }
    catch (e) { this.devs = this.devs.filter(x => x !== d); try { dev.gatt.disconnect(); } catch (e2) {} throw e; }
    btKnown.set('zr', dev);
    return this.name;
  }
  async setup(d, tries) {
    const dev = d.dev, g = ++d.gen;
    let gatt = null, err = null;
    for (let k = 0; k < tries && !gatt; k++) { try { gatt = await dev.gatt.connect(); } catch (e) { err = e; await wait(800); } }
    if (!gatt) throw err;
    let svc = null;
    for (const u of [SVC16, SVC]) { try { svc = await gatt.getPrimaryService(u); break; } catch (e) {} }
    if (!svc) { gatt.disconnect(); throw new Error('LOCKED'); }
    const as = await svc.getCharacteristic(ASYNC), rx = await svc.getCharacteristic(RX);
    let tx = null; try { tx = await svc.getCharacteristic(TX); } catch (e) {}
    // après une reconnexion, les anciens abonnements ne doivent plus rien envoyer (sinon chaque appui compterait 2 fois)
    const on = (e) => { if (g === d.gen) this.feed(new Uint8Array(e.target.value.buffer), d); };
    as.addEventListener('characteristicvaluechanged', on);
    await as.startNotifications();
    if (tx) { tx.addEventListener('characteristicvaluechanged', on); await tx.startNotifications().catch(() => {}); }
    const hello = new Uint8Array(RIDE_ON);
    await (rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(hello) : rx.writeValue(hello)).catch(() => rx.writeValue(hello));
    try { const bs = await gatt.getPrimaryService(BATT); const bl = await bs.getCharacteristic(BATT_LVL); d.battery = this.battery = (await bl.readValue()).getUint8(0); } catch (e) {}
    if (!d.fw) try { const di = await gatt.getPrimaryService(DEV_INFO); d.fw = new TextDecoder().decode(await (await di.getCharacteristic(FW_REV)).readValue()).replace(/\0/g, '').trim(); } catch (e) {}
    d.ok = true; d.at = performance.now();
  }
  // liaison coupée sans qu'on l'ait demandé (manette en veille, trop loin, Bluetooth occupé) :
  // reconnexion toute seule au même appareil, sans fenêtre de choix, pendant 15 min
  // liaison coupée bouton tenu : il compte comme relâché (sinon la tête resterait tournée, ou le frein serré)
  lacher(d) { const p = d.prev; d.prev = 0; for (const k in BTN) if (p & BTN[k]) this.onrelease?.(k); }
  lost(d) {
    this.lacher(d);
    const was = d.ok; d.ok = false; d.gen++;
    if (d.manual) return;
    if (d.retrying) return;
    if (was) this.onchange?.('reconnexion', d);
    d.retrying = true; const t0 = Date.now();
    const again = async () => {
      if (d.manual || !this.devs.includes(d)) { d.retrying = false; return; }
      try { await this.setup(d, 1); d.retrying = false; d.locked = false; this.onchange?.('reconnectée', d); return; }
      catch (e) { d.ok = false; if (e && e.message === 'LOCKED' && !d.locked) { d.locked = true; this.onchange?.('verrouillée', d); } }   // service Zwift caché = verrou de Zwift (pas une simple coupure)
      if (Date.now() - t0 > 15 * 60e3) { d.retrying = false; this.devs = this.devs.filter(x => x !== d); this.onchange?.('déconnectée', d); return; }
      setTimeout(again, Date.now() - t0 < 60e3 ? 2000 : 5000);
    };
    setTimeout(again, 700);
  }
  disconnect() { this.vus = { gauche: false, droite: false }; for (const d of this.devs.splice(0)) { d.manual = true; d.ok = false; this.lacher(d); try { d.dev.gatt.disconnect(); } catch (e) {} } }
  // un message reçu (aussi utilisé par les tests : window.__zr.feed([...]))
  feed(bytes, d = this.devs[0] || (this._t ||= { prev: 0, side: null })) {
    this.lastMsg = performance.now();
    if (!bytes.length || bytes[0] !== 0x23) return;
    const { pressed, paddles } = parseKeypad(bytes.subarray(1));
    const down = pressed & ~d.prev, up = d.prev & ~pressed; d.prev = pressed;
    // preuve qu'un côté marche : un de ses boutons est vraiment arrivé (la gauche relaie la droite : une connexion ouverte ne prouve rien)
    const vu = (c) => { if (!this.vus[c]) { this.vus[c] = true; this.onchange?.('vu', d); } };
    if (down & LEFT_KEYS) vu('gauche'); if (down & RIGHT_KEYS) vu('droite');
    if (down && !d.side) { const side = down & LEFT_KEYS ? 'gauche' : down & RIGHT_KEYS ? 'droite' : null; if (side) { d.side = side; this.onchange?.('côté', d); } }
    for (const k in BTN) if (up & BTN[k]) this.onrelease?.(k);
    for (const k in BTN) if (down & BTN[k]) this.onpress?.(k);
    this.onpaddle?.(paddles);
  }
}
