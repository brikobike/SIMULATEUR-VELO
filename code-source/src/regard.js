// 12.14 (idée de Patrick) : en vue cycliste, tourner la tête pour regarder le paysage, 90° de chaque côté.
// On fait glisser l'image (doigt ou souris), ou on maintient ← / →. Dès qu'on lâche, le regard revient vers la route.
// 12.29 : dans les autres vues, le même geste fait tourner la caméra autour du cycliste ; retour au centre plus rapide.
// Angles en radians, positifs vers la droite.
export const MAX = Math.PI / 2;
const KEY_SPEED = 1.9;     // vitesse aux flèches (rad/s)
const HOLD = 0.35;         // temps avant de revenir vers la route (s)

export class Regard {
  constructor() { this.yaw = 0; this.target = 0; this.drag = null; this.left = this.right = false; this.wait = 0; }
  get held() { return !!this.drag || this.left !== this.right; }
  // on attrape le paysage : le tirer vers la gauche découvre ce qui est à droite
  start(id, x, width) { this.drag = { id, x, from: this.yaw, full: Math.min(420, width * 0.45) }; this.target = this.yaw; }
  move(id, x) {
    const d = this.drag; if (!d || d.id !== id) return;
    this.target = Math.max(-MAX, Math.min(MAX, d.from + (d.x - x) / d.full * MAX));
  }
  end(id) { if (this.drag && this.drag.id === id) this.drag = null; }
  release() { this.drag = null; this.left = this.right = false; }
  reset() { this.release(); this.yaw = this.target = this.wait = 0; }
  update(dt) {
    if (this.held) {
      this.wait = HOLD;
      if (!this.drag) this.target = Math.max(-MAX, Math.min(MAX, this.target + (this.right ? 1 : -1) * KEY_SPEED * dt));
    } else if (this.target || this.yaw) {
      if ((this.wait -= dt) <= 0) this.target *= Math.exp(-3.5 * dt);
      if (Math.abs(this.target) < 0.002 && Math.abs(this.yaw) < 0.002) this.target = this.yaw = 0;
    }
    this.yaw += (this.target - this.yaw) * (1 - Math.exp(-dt * (this.drag ? 16 : 7)));
    return this.yaw;
  }
}

// tourne la direction de visée d (vecteur) ; de côté, la tête se remet à l'horizontale au lieu de suivre la pente de la route
export function tourne(d, yaw) {
  const h = Math.hypot(d.x, d.z), a = Math.atan2(d.x, d.z) - yaw;
  const pitch = Math.atan2(d.y, h), p = -0.03 + (pitch + 0.03) * Math.cos(yaw);
  d.set(Math.sin(a) * Math.cos(p), Math.sin(p), Math.cos(a) * Math.cos(p));
  return d;
}

// fait tourner la caméra (pos) et le point visé (look), donnés par rapport au cycliste, autour de lui. De côté, on oublie la
// pente de la route (hauteurs up / lookUp sur sol plat) et on se rapproche un peu, pour moins entrer dans le talus ou les arbres.
export function orbite(pos, look, yaw, up, lookUp, pres) {
  const c = Math.cos(yaw), s = Math.sin(yaw), k = pres ? 1 - 0.3 * Math.abs(s) : 1;
  for (const [v, h, f] of [[pos, up, k], [look, lookUp, 1]]) v.set((v.x * c - v.z * s) * f, h + (v.y - h) * Math.abs(c), (v.z * c + v.x * s) * f);
}
