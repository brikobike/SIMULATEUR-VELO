// Enregistrement de la sortie (1 point par seconde) et export TCX pour Strava.
const KEY = 'simvelo:ride';
export class Recorder {
  constructor() { this.pts = []; this.name = ''; this.t0 = 0; this.acc = 0; }
  start(route) {
    this.route = route; this.name = route.name; this.pts = []; this.acc = 1; this.t0 = Date.now();
    this.kx = Math.cos(route.lat0 * Math.PI / 180) * 111320; this.kz = 110540; this.s0 = null;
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
    if (this.pts.length % 60 === 0) this.save();
  }
  // sortie faite avec le home-trainer : au moins la moitié des secondes (et 1 min) avec la puissance du home-trainer
  get trainerOK() { let n = 0; for (const q of this.pts) if (q[9] === 1 && q[6] > 0) n++; return n >= 60 && n >= this.pts.length * 0.5; }
  get seconds() { return this.pts.length ? (this.pts[this.pts.length - 1][0] - this.pts[0][0]) / 1000 : 0; }
  get meters() { return this.pts.length ? this.pts[this.pts.length - 1][4] : 0; }
  save() { try { localStorage.setItem(KEY, JSON.stringify({ name: this.name, pts: this.pts })); } catch (e) {} }
  load() {
    try { const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && o.pts && o.pts.length) { this.name = o.name; this.pts = o.pts; return true; } } catch (e) {}
    return false;
  }
  toTCX() {
    const iso = (t) => new Date(t).toISOString().replace(/\.\d+Z$/, 'Z'), p = this.pts;
    let cal = 0; for (const q of p) cal += q[6] * 3.6 / 1000; // kJ ≈ kcal à 24 % de rendement
    const hrs = p.filter(q => q[8] > 0).map(q => q[8]);
    const avgHr = hrs.length ? Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length) : 0, maxHr = hrs.length ? Math.max(...hrs) : 0;
    const maxV = p.reduce((m, q) => Math.max(m, q[5]), 0);
    const tp = p.map(q => `<Trackpoint><Time>${iso(q[0])}</Time><Position><LatitudeDegrees>${q[1]}</LatitudeDegrees><LongitudeDegrees>${q[2]}</LongitudeDegrees></Position>` +
      `<AltitudeMeters>${q[3]}</AltitudeMeters><DistanceMeters>${q[4]}</DistanceMeters>` +
      (q[8] > 0 ? `<HeartRateBpm><Value>${q[8]}</Value></HeartRateBpm>` : '') +
      `<Cadence>${Math.min(254, q[7])}</Cadence><Extensions><ns3:TPX><ns3:Speed>${q[5]}</ns3:Speed><ns3:Watts>${q[6]}</ns3:Watts></ns3:TPX></Extensions></Trackpoint>`).join('\n');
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
  fileName() {
    const d = new Date(this.pts[0][0]), pad = (n) => String(n).padStart(2, '0');
    return `sortie-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}-${pad(d.getHours())}h${pad(d.getMinutes())}.tcx`;
  }
  download() {
    if (!this.pts.length) return false;
    const fn = this.fileName();
    const url = URL.createObjectURL(new Blob([this.toTCX()], { type: 'application/vnd.garmin.tcx+xml' }));
    const a = document.createElement('a'); a.href = url; a.download = fn; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return fn;
  }
}
