// « Cerveau » partagé avec la page web : le même code (route.js, sim.js) tourne dans JavaScriptCore sur l'Apple TV.
// Construit par scripts/prepare.mjs (esbuild) en un seul fichier Resources/core.js.
import { buildRoute, sampleAt } from '../../code-source/src/route.js';
import { BikePhysics } from '../../code-source/src/sim.js';

const phys = new BikePhysics();
let route = null;

globalThis.BR = {
  routeFromJSON(s) { route = buildRoute(JSON.parse(s)); phys.s = 0; phys.v = 0; return route; },
  setMass(m) { phys.mass = m; },
  setPos(s) { phys.s = Math.max(0, Math.min(route.length, s)); },
  // un pas de physique : renvoie [vitesse m/s, distance m, x, altitude, z, pente, cap, D+ m]
  step(dt, power) {
    const a = sampleAt(route, phys.s);
    phys.step(dt, power, a.grade);
    if (phys.s > route.length) { phys.s = route.length; phys.v = 0; }
    const p = sampleAt(route, phys.s);
    return [phys.v, phys.s, p.x, p.e, p.z, p.grade, p.head, p.up];
  },
  sample(s) { const p = sampleAt(route, s); return [p.x, p.e, p.z, p.grade, p.head]; },
};
