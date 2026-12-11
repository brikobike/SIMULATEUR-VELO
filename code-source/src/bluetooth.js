// Home-trainer et ceinture cardio en Bluetooth (Web Bluetooth : Chrome ou Edge sur Windows 10/11).
// Home-trainer : protocole standard FTMS (Fitness Machine Service 0x1826), géré par le Tacx Neo 2T,
//   - lecture « Indoor Bike Data » (0x2AD2) : puissance, cadence, vitesse ;
//   - envoi de la pente par le « Control Point » (0x2AD9), opération 0x11 « simulation ».
// Ceinture cardio : service standard Heart Rate (0x180D), mesure 0x2A37.

export const btAvailable = () => !!(navigator.bluetooth && navigator.bluetooth.requestDevice);

export class FtmsSource {
  constructor() {
    this.label = 'Home-trainer'; this.power = 0; this.cadence = 0; this.speedKmh = 0; this.grade = 0; this.hr = 0;
    this.connected = false; this.device = null; this.cp = null; this.sentGrade = null; this.lastSend = 0; this.lastData = 0;
    this.difficulty = 1; this.onchange = null; this.queue = Promise.resolve();
  }
  async connect() {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: [0x1826] }], optionalServices: [0x1826, 0x180a] });
    this.device = dev; this.label = dev.name || 'Home-trainer';
    dev.addEventListener('gattserverdisconnected', () => { this.connected = false; this.power = 0; this.cadence = 0; this.onchange?.('déconnecté'); });
    const server = await dev.gatt.connect();
    const svc = await server.getPrimaryService(0x1826);
    const data = await svc.getCharacteristic(0x2AD2);
    data.addEventListener('characteristicvaluechanged', (e) => this.parse(e.target.value));
    await data.startNotifications();
    try {
      this.cp = await svc.getCharacteristic(0x2AD9);
      this.cp.addEventListener('characteristicvaluechanged', () => {});   // réponses du home-trainer (accusés)
      await this.cp.startNotifications();
      await this.write([0x00]);          // demande de contrôle
      await this.write([0x07]);          // démarrage / reprise
    } catch (e) { console.warn('pilotage de la résistance indisponible', e); this.cp = null; }
    this.connected = true; this.sentGrade = null;
    this.onchange?.('connecté');
    return this.label;
  }
  write(bytes) {
    // les écritures doivent se suivre, jamais en parallèle
    this.queue = this.queue.then(() => this.cp.writeValueWithResponse(new Uint8Array(bytes))).catch((e) => console.warn('écriture FTMS', e));
    return this.queue;
  }
  parse(v) {
    const flags = v.getUint16(0, true); let o = 2;
    if (!(flags & 0x1)) { this.speedKmh = v.getUint16(o, true) / 100; o += 2; }   // vitesse instantanée
    if (flags & 0x2) o += 2;                                                       // vitesse moyenne
    if (flags & 0x4) { this.cadence = v.getUint16(o, true) / 2; o += 2; }          // cadence (0,5 tr/min)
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
  setGrade(g) {
    this.grade = g;
    if (!this.connected || !this.cp) return;
    const now = performance.now(), eff = g * this.difficulty;
    if (this.sentGrade !== null && (now - this.lastSend < 1000 || Math.abs(eff - this.sentGrade) < 0.001)) return;
    this.lastSend = now; this.sentGrade = eff;
    const grade = Math.round(Math.max(-0.2, Math.min(0.2, eff)) * 10000);   // en 0,01 %
    const b = new DataView(new ArrayBuffer(7));
    b.setUint8(0, 0x11); b.setInt16(1, 0, true); b.setInt16(3, grade, true); b.setUint8(5, 40); b.setUint8(6, 51); // vent 0, pente, Crr 0,004, CdA 0,51 kg/m
    this.write([...new Uint8Array(b.buffer)]);
  }
  update() {
    // sans données depuis 3 s (on ne pédale plus ou liaison coupée) : puissance nulle
    if (performance.now() - this.lastData > 3000) { this.power = 0; this.cadence = 0; }
  }
  disconnect() { try { this.device?.gatt?.disconnect(); } catch (e) {} this.connected = false; }
}

export class HeartRate {
  constructor() { this.bpm = 0; this.connected = false; this.device = null; this.onchange = null; this.last = 0; }
  async connect() {
    const dev = await navigator.bluetooth.requestDevice({ filters: [{ services: ['heart_rate'] }] });
    this.device = dev;
    dev.addEventListener('gattserverdisconnected', () => { this.connected = false; this.bpm = 0; this.onchange?.('déconnectée'); });
    const server = await dev.gatt.connect();
    const ch = await (await server.getPrimaryService('heart_rate')).getCharacteristic('heart_rate_measurement');
    ch.addEventListener('characteristicvaluechanged', (e) => {
      const v = e.target.value, f = v.getUint8(0);
      this.bpm = f & 1 ? v.getUint16(1, true) : v.getUint8(1); this.last = performance.now();
    });
    await ch.startNotifications();
    this.connected = true; this.onchange?.('connectée');
    return dev.name || 'Ceinture cardio';
  }
  get value() { return performance.now() - this.last < 5000 ? this.bpm : 0; }
  disconnect() { try { this.device?.gatt?.disconnect(); } catch (e) {} this.connected = false; }
}
