// Manettes du vélo Zwift Ride (boutons au guidon) en Web Bluetooth.
// Protocole public d'après le projet libre BikeControl (ex-SwiftControl) :
// service 0xFC82 (ou 00000001-19ca-…), on écrit « RideOn » sur SYNC_RX, les boutons arrivent
// en notifications sur ASYNC : octet 0x23 puis message protobuf { 1: masque des boutons (bit à 0 = appuyé),
// 3: palettes analogiques { 1: position (0 gauche, 1 droite), 2: valeur sint32 } }.
// Les Zwift Ride V2 (micrologiciel 1.3 et plus) cachent ce service tant qu'ils n'ont pas été déverrouillés dans Zwift.
const BASE = (n) => `0000000${n}-19ca-4651-86e5-fa29dcdd09d1`;
const SVC16 = 0xfc82, SVC = BASE(1), ASYNC = BASE(2), RX = BASE(3), TX = BASE(4);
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

// Chaque manette (gauche, droite) peut s'annoncer comme un appareil « Zwift Ride » séparé :
// on en connecte une, puis l'autre (deux fenêtres de choix, le navigateur n'en permet qu'une à la fois).
const LEFT_KEYS = BTN.left | BTN.up | BTN.right | BTN.down | BTN.shiftUpL | BTN.shiftDnL | BTN.powerL | BTN.onOffL;
const RIGHT_KEYS = BTN.a | BTN.b | BTN.y | BTN.z | BTN.shiftUpR | BTN.shiftDnR | BTN.powerR | BTN.onOffR;
export class ZwiftRideCtl {
  constructor() { this.devs = []; this.onpress = null; this.onpaddle = null; this.onchange = null; this.name = ''; this.battery = null; }
  get connected() { return this.devs.length > 0; }
  get count() { return this.devs.length; }
  // côtés reconnus ('gauche' / 'droite') d'après les boutons appuyés
  sides() { return this.devs.map(d => d.side); }
  async connect() {
    if (!navigator.bluetooth) throw new Error('Bluetooth indisponible dans ce navigateur');
    const dev = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'Zwift' }, { manufacturerData: [{ companyIdentifier: 0x094a }] }],
      optionalServices: [SVC16, SVC, 'battery_service'],
    });
    if (this.devs.some(d => d.dev.id === dev.id)) throw new Error('SAME');
    const d = { dev, prev: 0, side: null, battery: null };
    this.name = dev.name || 'Zwift Ride';
    dev.addEventListener('gattserverdisconnected', () => { this.devs = this.devs.filter(x => x !== d); this.onchange?.('déconnectée', d); });
    const gatt = await dev.gatt.connect();
    let svc = null;
    for (const u of [SVC16, SVC]) { try { svc = await gatt.getPrimaryService(u); break; } catch (e) {} }
    if (!svc) { gatt.disconnect(); throw new Error('LOCKED'); }
    const as = await svc.getCharacteristic(ASYNC), rx = await svc.getCharacteristic(RX);
    let tx = null; try { tx = await svc.getCharacteristic(TX); } catch (e) {}
    as.addEventListener('characteristicvaluechanged', (e) => this.feed(new Uint8Array(e.target.value.buffer), d));
    await as.startNotifications();
    if (tx) { tx.addEventListener('characteristicvaluechanged', (e) => this.feed(new Uint8Array(e.target.value.buffer), d)); await tx.startNotifications().catch(() => {}); }
    const hello = new Uint8Array(RIDE_ON);
    await (rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(hello) : rx.writeValue(hello)).catch(() => rx.writeValue(hello));
    try { const bs = await gatt.getPrimaryService('battery_service'); const bl = await bs.getCharacteristic('battery_level'); d.battery = this.battery = (await bl.readValue()).getUint8(0); } catch (e) {}
    this.devs.push(d);
    return this.name;
  }
  disconnect() { for (const d of this.devs.splice(0)) { try { d.dev.gatt.disconnect(); } catch (e) {} } }
  // un message reçu (aussi utilisé par les tests : window.__zr.feed([...]))
  feed(bytes, d = this.devs[0] || (this._t ||= { prev: 0, side: null })) {
    if (!bytes.length || bytes[0] !== 0x23) return;
    const { pressed, paddles } = parseKeypad(bytes.subarray(1));
    const down = pressed & ~d.prev; d.prev = pressed;
    if (down && !d.side) { const side = down & LEFT_KEYS ? 'gauche' : down & RIGHT_KEYS ? 'droite' : null; if (side) { d.side = side; this.onchange?.('côté', d); } }
    for (const k in BTN) if (down & BTN[k]) this.onpress?.(k);
    this.onpaddle?.(paddles);
  }
}
