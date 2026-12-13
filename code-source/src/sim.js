// Physique du vélo + sources de puissance.
// Architecture prévue pour l'étape 3 : toute source (clavier, home-trainer Bluetooth FTMS,
// home-trainer ANT+ FE-C) expose la même interface :
//   source.power      -> watts produits par le cycliste
//   source.cadence    -> tr/min (ou null)
//   source.setGrade(g)-> le simulateur envoie la pente au home-trainer (résistance)
//   source.update(dt)

export class KeyboardSource {
  constructor() {
    this.label = 'Clavier'; this.power = 150; this.cadence = 85; this.grade = 0;
    this.keys = new Set();
    // les touches sont gérées dans main.js (ACT.up / ACT.down / préréglages)
  }
  setGrade(g) { this.grade = g; } // un home-trainer réglerait ici sa résistance
  setTarget(w) { if (w != null) this.power = Math.round(w); } // séance : la puissance suit la consigne
  update() { this.cadence = this.power > 0 ? 75 + Math.min(25, this.power / 20) : 0; }
}

// Modèle standard : P = v·(m·g·(Crr·cosθ + sinθ) + ½·ρ·CdA·v²) + m·a·v
export class BikePhysics {
  constructor() {
    this.mass = 83; this.crr = 0.0045; this.cda = 0.33; this.rho = 1.2; this.eff = 0.975;
    this.v = 0; this.s = 0; this.brake = false;
  }
  step(dt, power, grade) {
    const g = 9.81, th = Math.atan(grade), m = this.mass;
    const v = Math.max(this.v, 0.3);
    const fRes = m * g * (this.crr * Math.cos(th) + Math.sin(th)) + 0.5 * this.rho * this.cda * (this.v + (this.wind || 0)) * Math.abs(this.v + (this.wind || 0));   // wind > 0 : vent de face (m/s)
    let a = (power * this.eff / v - fRes) / (m * 1.04);
    if (this.brake) a -= 4;
    this.v = Math.max(0, Math.min(25, this.v + a * dt)); // 90 km/h max
    this.s += this.v * dt;
    return this.v;
  }
}
