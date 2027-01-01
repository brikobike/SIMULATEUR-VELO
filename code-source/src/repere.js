// 2027-01-01 (Patrick : « un cycliste bien défini par une couleur différente des autres qui servirait d'étalonnage […] si tu le règles
// à 3 W il doit rester tout le temps à 3 watts par kilo, quel que soit le pourcentage de la pente, en montée ou en descente ») : cycliste repère.
// Même calcul de vitesse que pour nous (sim.js), même poids, même vélo, même vent : à W/kg égaux on roule côte à côte, sinon l'écart se creuse.
import { BikePhysics } from './sim.js';

// tout de la même couleur (maillot, cuissard, casque, cadre) : aucun cycliste virtuel tiré au hasard n'est habillé ainsi
export const COULEUR = '#d6ff00';
export const TENUE = { J: { main: COULEUR, dark: '#a9ca00', band: '#141518', shorts: COULEUR, helmet: COULEUR, frame: 0xd6ff00, deco: '#141518' }, velo: 'route', logo: null, sur: 0 };
export const MINI = 1, MAXI = 7;
export const borne = (w) => Math.max(MINI, Math.min(MAXI, Math.round((parseFloat(w) || 3) * 10) / 10));

export class Repere {
  constructor() { this.velo = new BikePhysics(); this.dette = 0; this.w = 0; }
  get s() { return this.velo.s; }
  get v() { return this.velo.v; }
  // dette = temps passé à attendre au bout du tracé : rattrapé dès que la route continue (tronçon suivant, descente après le sommet)
  placer(s, v = 0, dette = 0) { this.velo.s = s; this.velo.v = v; this.dette = dette; }
  decaler(ds) { this.velo.s += ds; }   // la route a changé de repère (tronçon suivant)
  // c = { wkg, corps (kg du cycliste), masse (cycliste + vélo + sacoches), cda, longueur, sampleAt(s), crr(surf), vent(cap) }
  pas(dt, c) {
    const b = this.velo; this.w = c.wkg * c.corps; b.mass = c.masse; b.cda = c.cda;
    this.dette += dt;
    while (this.dette > 1e-6) {
      if (b.s >= c.longueur) { b.s = c.longueur; b.v = 0; return; }
      const h = Math.min(0.1, this.dette), st = c.sampleAt(Math.max(0, b.s)); this.dette -= h;
      b.crr = c.crr(st.surf); b.wind = c.vent(st.head);
      b.step(h, this.w, st.grade);   // jamais de roue libre ni de coup de mou : la puissance ne change pas
    }
    this.dette = 0;
  }
}
