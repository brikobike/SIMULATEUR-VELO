// Enregistrement de la sortie (1 point par seconde) et export pour Strava : fichier FIT déclaré « vélo virtuel »
// (sport cyclisme, sous-sport virtual_activity) : Strava le classe en Vélo virtuel, hors des classements des segments réels.
import { sansPointes } from './cadence.js';
const KEY = 'simvelo:ride';
const DB = 'simvelo-ride', ST = 'ride';
let dbP = null;
const db = () => dbP || (dbP = new Promise((res, rej) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore(ST); r.onsuccess = () => res(r.result); r.onerror = () => { dbP = null; rej(r.error); }; }));
// Une autre sortie déjà gardée n'est jamais écrasée (12.83) : elle est rangée à côté (« a<id> », les 5 dernières de plus de 2 min),
// quoi qu'il se soit passé avant (nouveau départ, reprise manquée, appli rechargée). Tout dans la même transaction.
const GARDEES = 5, cle = (r) => r.id || r.flat[0];
const idbPut = async (v) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction(ST, 'readwrite'), S = t.objectStore(ST), q = S.get('last');
  q.onsuccess = () => {
    const o = q.result;
    if (o && o.n >= 120 && cle(o) !== cle(v)) {
      S.put(o, 'a' + cle(o));
      const k = S.getAllKeys(); k.onsuccess = () => { const l = k.result.filter(x => x[0] === 'a').sort((a, b) => b.slice(1) - a.slice(1)); for (const x of l.slice(GARDEES)) S.delete(x); };
    }
    S.delete('a' + cle(v)); S.put(v, 'last');
  };
  t.oncomplete = res; t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); };
const idbGet = async (k = 'last') => { const d = await db(); return new Promise((res) => { const r = d.transaction(ST).objectStore(ST).get(k); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); }); };
export class Recorder {
  constructor() { this.pts = []; this.name = ''; this.t0 = 0; this.acc = 0; this.id = 0; this.at = 0; this.kz = 110540; }
  start(route) {
    this.route = route; this.name = route.name; this.pts = []; this.acc = 1; this.t0 = this.id = Date.now();
    this.kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; this.s0 = null;
  }
  // Reprise d'une sortie interrompue (o = simvelo:sess) : garde les points déjà enregistrés, renvoie false s'il n'y en a pas.
  // La sortie est reconnue à son identifiant, PAS au nom du parcours : après un changement de tronçon, le nom n'est plus
  // celui du départ, et plus d'une heure enregistrée était effacée à la reprise (iPad, 2026-12-28).
  async reprendre(o, route, s) {
    const lui = () => this.pts.length > 0 && (o.rid ? this.id === o.rid
      : this.name === o.rn || (this.at >= o.t - 60000 && this.pts[this.pts.length - 1][0] <= o.t + 15000));   // sortie commencée avant la 12.81
    if (!(o.rid && lui()) && !(await this.load() && lui()) && !(o.rid && await this.load('a' + o.rid) && lui())) return false;
    this.setRoute(route); this.acc = 1; this.s0 = s - this.meters;
    return true;
  }
  // saut ailleurs sur le parcours : la distance enregistrée ne compte que ce qui a été roulé
  jump(ds) { if (this.s0 !== null) this.s0 += ds; }
  // tronçon suivant d'un parcours découpé : nouveau repère local, distance enregistrée continue
  setRoute(route) { this.route = route; this.kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; }
  // appelé à chaque image pendant que l'on roule
  tick(dt, st, s, v, power, cad, hr, trainer, at = Date.now()) {
    this.acc += dt; if (this.acc < 1) return; this.acc = 0;
    if (this.s0 === null) this.s0 = s;
    const r = this.route;
    this.pts.push([Math.round(at), +(r.lat0 - st.z / this.kz).toFixed(7), +(r.lon0 + st.x / this.kx).toFixed(7),
      Math.round(st.e * 10) / 10, Math.round((s - this.s0) * 10) / 10, Math.round(v * 100) / 100,
      Math.round(power), Math.round(cad), Math.round(hr || 0), trainer ? 1 : 0]);
    if (this.pts.length % 60 === 0 && !this.visite) this.save();   // visite (main.js) : rien de gardé, même après une minute (13.00)
  }
  // sortie faite avec le home-trainer : au moins la moitié des secondes (et 1 min) avec la puissance du home-trainer
  // (on ne compte que les secondes où l'on pédale : une coupure Bluetooth, une descente en roue libre ou une pause
  // ne rendent plus la sortie « non home-trainer »)
  get trainerOK() { let n = 0, m = 0; for (const q of this.pts) if (q[6] > 0) { m++; if (q[9] === 1) n++; } return n >= 60 && n >= m * 0.5; }
  get seconds() { return this.pts.length ? (this.pts[this.pts.length - 1][0] - this.pts[0][0]) / 1000 : 0; }
  get meters() { return this.pts.length ? this.pts[this.pts.length - 1][4] : 0; }
  // Sauvegarde dans IndexedDB (place quasi illimitée) : le localStorage (5 Mo pour toute l'appli, logos compris)
  // se remplissait sur les longues sorties et la sauvegarde échouait sans rien dire → sortie perdue après un plantage.
  save() {
    if (!this.pts.length) return Promise.resolve();   // rien roulé : ne pas écraser la sortie gardée
    if (this.saving) { this.dirty = true; return this.saving; }
    const n = this.pts.length, flat = new Float64Array(n * 10);
    for (let i = 0; i < n; i++) { const q = this.pts[i]; for (let k = 0; k < 10; k++) flat[i * 10 + k] = q[k]; }
    const rec = { name: this.name, n, flat, id: this.id, at: Date.now() };
    this.saving = idbPut(rec).then(() => { if (!this.lsCleared) { this.lsCleared = true; try { localStorage.removeItem(KEY); } catch (e) {} } })
      .catch(() => { try { localStorage.setItem(KEY, JSON.stringify({ name: this.name, id: this.id, at: Date.now(), pts: this.pts })); } catch (e) {} })
      .finally(() => { this.saving = null; if (this.dirty) { this.dirty = false; this.save(); } });
    return this.saving;
  }
  // relit la dernière sortie (IndexedDB, sinon ancienne sauvegarde localStorage) ; ignorée si une nouvelle sortie a démarré entre-temps
  // k : 'last', ou 'a<id>' pour une sortie précédente
  async load(k = 'last') {
    const t0 = this.t0;
    let o = null;
    try { const r = await idbGet(k); if (r && r.n) { const pts = new Array(r.n); for (let i = 0; i < r.n; i++) pts[i] = Array.from(r.flat.subarray(i * 10, i * 10 + 10)); o = { name: r.name, id: r.id, at: r.at, pts }; } } catch (e) {}
    if (!o && k === 'last') try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) {}
    if (this.t0 !== t0 || !o || !o.pts || !o.pts.length) return false;
    this.name = o.name; this.pts = o.pts; this.id = o.id || o.pts[0][0]; this.at = o.at || 0; return true;
  }
  // sorties précédentes encore gardées, la plus récente d'abord : { k, id, name, m, sec }
  async precedentes() {
    try {
      const d = await db(), l = await new Promise((res) => { const S = d.transaction(ST).objectStore(ST), out = [], c = S.openCursor(); c.onsuccess = () => { const u = c.result; if (!u) return res(out); if (u.key[0] === 'a') out.push([u.key, u.value]); u.continue(); }; c.onerror = () => res(out); });
      return l.map(([k, r]) => ({ k, id: cle(r), name: r.name, m: r.flat[(r.n - 1) * 10 + 4], sec: (r.flat[(r.n - 1) * 10] - r.flat[0]) / 1000 })).filter(r => r.id !== this.id).sort((a, b) => b.id - a.id);
    } catch (e) { return []; }
  }
  // cadence envoyée à Strava : sans les relevés faux du capteur (cadence.js), y compris pour une sortie enregistrée avant la 13.00
  get cadences() { return sansPointes(this.pts.map(q => q[7]), this.pts.map(q => q[0])); }
  toTCX() {
    const iso = (t) => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'), p = this.pts, cads = this.cadences;
    let cal = 0; for (const q of p) cal += q[6] * 3.6 / 1000; // kJ ≈ kcal à 24 % de rendement
    const hrs = p.filter(q => q[8] > 0).map(q => q[8]);
    const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0, maxHr = hrs.length ? Math.max(...hrs) : 0;
    const maxV = p.reduce((m, q) => Math.max(m, q[5]), 0);
    const tp = p.map((q, i) => `<Trackpoint><Time>${iso(q[0])}</Time><Position><LatitudeDegrees>${q[1]}</LatitudeDegrees><LongitudeDegrees>${q[2]}</LongitudeDegrees></Position>` +
      `<AltitudeMeters>${q[3]}</AltitudeMeters><DistanceMeters>${q[4]}</DistanceMeters>` +
      (q[8] > 0 ? `<HeartRateBpm><Value>${q[8]}</Value></HeartRateBpm>` : '') +
      `<Cadence>${Math.min(254, cads[i])}</Cadence><Extensions><ns3:TPX><ns3:Speed>${q[5]}</ns3:Speed><ns3:Watts>${q[6]}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`).join('\n');
    const esc = (s) => String(s).replace(/[<>&]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]));
    return `<?xml version="1.0" encoding="UTF-8"?>
<TrainingCenterDatabase xmlns="http://www.garmin.com/xmlschemas/TrainingCenterDatabase/v2" xmlns:ns3="http://www.garmin.com/xmlschemas/ActivityExtension/v2">
<Activities><Activity Sport="Biking"><Id>${iso(p[0][0])}</Id>
<Lap StartTime="${iso(p[0][0])}"><TotalTimeSeconds>${this.seconds}</TotalTimeSeconds><DistanceMeters>${this.meters}</DistanceMeters><MaximumSpeed>${maxV}</MaximumSpeed><Calories>${Math.round(cal)}</Calories>` +
      (avgHr ? `<AverageHeartRateBpm><Value>${avgHr}</Value></AverageHeartRateBpm><MaximumHeartRateBpm><Value>${maxHr}</Value></MaximumHeartRateBpm>` : '') +
      `<Intensity>Active</Intensity><TriggerMethod>Manual</TriggerMethod>
<Track>
${tp}
</Track></Lap>
<Notes>${esc('BRIKO-RIDE ULTRA - ' + this.name)}</Notes>
<Creator xsi:type="Device_t" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><Name>Simulateur velo</Name></Creator>
</Activity></Activities></TrainingCenterDatabase>
`;
  }
  // ---------- FIT (format Garmin, binaire) ----------
  toFIT() {
    const p = this.pts, cads = this.cadences, EPOCH = 631065600, ft = (ms) => Math.round(ms / 1000) - EPOCH;
    const out = []; let len = 0;
    const B = { enum: [0x00, 1], u8: [0x02, 1], u16: [0x84, 2], s32: [0x85, 4], u32: [0x86, 4], u32z: [0x8C, 4] };
    const defs = {};
    const def = (local, gnum, fields) => {   // fields : [[n° champ, type]…]
      const b = new DataView(new ArrayBuffer(6 + fields.length * 3));
      b.setUint8(0, 0x40 | local); b.setUint8(2, 0); b.setUint16(3, gnum, true); b.setUint8(5, fields.length);
      fields.forEach(([n, ty], i) => { b.setUint8(6 + i * 3, n); b.setUint8(7 + i * 3, B[ty][1]); b.setUint8(8 + i * 3, B[ty][0]); });
      out.push(new Uint8Array(b.buffer)); len += b.byteLength; defs[local] = fields;
    };
    const msg = (local, vals) => {
      const f = defs[local], size = 1 + f.reduce((a, [, ty]) => a + B[ty][1], 0), b = new DataView(new ArrayBuffer(size));
      b.setUint8(0, local); let o = 1;
      f.forEach(([, ty], i) => {
        const v = vals[i];
        if (ty === 'enum' || ty === 'u8') b.setUint8(o, v == null ? 0xFF : v);
        else if (ty === 'u16') b.setUint16(o, v == null ? 0xFFFF : v, true);
        else if (ty === 's32') b.setInt32(o, v == null ? 0x7FFFFFFF : v, true);
        else b.setUint32(o, v == null ? (ty === 'u32z' ? 0 : 0xFFFFFFFF) : v, true);
        o += B[ty][1];
      });
      out.push(new Uint8Array(b.buffer)); len += size;
    };
    const SPORT = 2, SUB = 58;   // cyclisme, activité virtuelle
    const t0 = ft(p[0][0]), t1 = ft(p[p.length - 1][0]), el = Math.max(0, (t1 - t0)) * 1000, dist = Math.round(this.meters * 100);
    const semi = (d) => Math.round(d * 2147483648 / 180);
    def(0, 0, [[0, 'enum'], [1, 'u16'], [2, 'u16'], [3, 'u32z'], [4, 'u32']]);   // file_id
    msg(0, [4, 255, 1, 1, t0]);
    def(1, 12, [[0, 'enum'], [1, 'enum']]);                                      // sport
    msg(1, [SPORT, SUB]);
    def(2, 21, [[253, 'u32'], [0, 'enum'], [1, 'enum']]);                       // event (chrono)
    msg(2, [t0, 0, 0]);
    def(3, 20, [[253, 'u32'], [0, 's32'], [1, 's32'], [2, 'u16'], [3, 'u8'], [4, 'u8'], [5, 'u32'], [6, 'u16'], [7, 'u16']]);   // record
    for (const [i, q] of p.entries()) msg(3, [ft(q[0]), semi(q[1]), semi(q[2]), Math.max(0, Math.min(65534, Math.round((q[3] + 500) * 5))), q[8] > 0 ? Math.min(254, q[8]) : null,
      Math.min(254, cads[i]), Math.round(q[4] * 100), Math.min(65534, Math.round(q[5] * 1000)), Math.min(65534, q[6])]);
    msg(2, [t1, 0, 4]);                                                          // chrono arrêté
    def(4, 19, [[253, 'u32'], [2, 'u32'], [7, 'u32'], [8, 'u32'], [9, 'u32'], [25, 'enum'], [39, 'enum']]);   // lap
    msg(4, [t1, t0, el, el, dist, SPORT, SUB]);
    def(5, 18, [[253, 'u32'], [2, 'u32'], [7, 'u32'], [8, 'u32'], [9, 'u32'], [5, 'enum'], [6, 'enum'], [25, 'u16'], [26, 'u16']]);   // session
    msg(5, [t1, t0, el, el, dist, SPORT, SUB, 0, 1]);
    def(6, 34, [[253, 'u32'], [0, 'u32'], [1, 'u16'], [2, 'enum'], [3, 'enum'], [4, 'enum']]);   // activity
    msg(6, [t1, el, 1, 0, 26, 1]);
    const CRC = [0x0000, 0xCC01, 0xD801, 0x1400, 0xF001, 0x3C00, 0x2800, 0xE401, 0xA001, 0x6C00, 0x7800, 0xB401, 0x5000, 0x9C01, 0x8801, 0x4400];
    const crc = (c, byte) => { let t = CRC[c & 0xF]; c = (c >> 4) & 0x0FFF; c = c ^ t ^ CRC[byte & 0xF]; t = CRC[c & 0xF]; c = (c >> 4) & 0x0FFF; return c ^ t ^ CRC[(byte >> 4) & 0xF]; };
    const file = new Uint8Array(14 + len + 2), h = new DataView(file.buffer);
    h.setUint8(0, 14); h.setUint8(1, 0x10); h.setUint16(2, 2132, true); h.setUint32(4, len, true); file.set([46, 70, 73, 84], 8);
    let c = 0; for (let i = 0; i < 12; i++) c = crc(c, file[i]); h.setUint16(12, c, true);
    let o = 14; for (const a of out) { file.set(a, o); o += a.length; }
    c = 0; for (let i = 0; i < 14 + len; i++) c = crc(c, file[i]); h.setUint16(14 + len, c, true);
    return file;
  }
  fileName() {
    const d = new Date(this.pts[0][0]), pad = (n) => String(n).padStart(2, '0');
    return `sortie-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}h${pad(d.getMinutes())}.fit`;
  }
  download() {
    if (!this.pts.length) return false;
    const fn = this.fileName();
    const url = URL.createObjectURL(new Blob([this.toFIT()], { type: 'application/octet-stream' }));
    const a = document.createElement('a'); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return fn;
  }
}
