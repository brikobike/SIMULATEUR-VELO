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

export class ZwiftRideCtl {
  constructor() { this.dev = null; this.connected = false; this.prev = 0; this.onpress = null; this.onpaddle = null; this.onchange = null; this.name = ''; }
  async connect() {
    if (!navigator.bluetooth) throw new Error('Bluetooth indisponible dans ce navigateur');
    this.dev = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'Zwift' }, { manufacturerData: [{ companyIdentifier: 0x094a }] }],
      optionalServices: [SVC16, SVC, 'battery_service'],
    });
    this.name = this.dev.name || 'Zwift Ride';
    this.dev.addEventListener('gattserverdisconnected', () => { this.connected = false; this.onchange?.('déconnectée'); });
    const gatt = await this.dev.gatt.connect();
    let svc = null;
    for (const u of [SVC16, SVC]) { try { svc = await gatt.getPrimaryService(u); break; } catch (e) {} }
    if (!svc) { gatt.disconnect(); throw new Error('LOCKED'); }
    const as = await svc.getCharacteristic(ASYNC), rx = await svc.getCharacteristic(RX);
    let tx = null; try { tx = await svc.getCharacteristic(TX); } catch (e) {}
    as.addEventListener('characteristicvaluechanged', (e) => this.feed(new Uint8Array(e.target.value.buffer)));
    await as.startNotifications();
    if (tx) { tx.addEventListener('characteristicvaluechanged', (e) => this.feed(new Uint8Array(e.target.value.buffer))); await tx.startNotifications().catch(() => {}); }
    const hello = new Uint8Array(RIDE_ON);
    await (rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(hello) : rx.writeValue(hello)).catch(() => rx.writeValue(hello));
    try { const bs = await gatt.getPrimaryService('battery_service'); const bl = await bs.getCharacteristic('battery_level'); this.battery = (await bl.readValue()).getUint8(0); } catch (e) {}
    this.connected = true; this.prev = 0;
    return this.name;
  }
  disconnect() { try { this.dev?.gatt?.disconnect(); } catch (e) {} this.connected = false; }
  // un message reçu (aussi utilisé par les tests : window.__zr.feed([...]))
  feed(bytes) {
    if (!bytes.length || bytes[0] !== 0x23) return;
    const { pressed, paddles } = parseKeypad(bytes.subarray(1));
    const down = pressed & ~this.prev; this.prev = pressed;
    for (const k in BTN) if (down & BTN[k]) this.onpress?.(k);
    this.onpaddle?.(paddles);
  }
}
