// 12.84 (Patrick, 2026-12-28) : cycliste fantôme de son meilleur chrono, quand on refait le même parcours.
// Pour chaque parcours on garde seulement le temps de passage tous les 50 m (environ 3 Ko pour 50 km), jamais la sortie entière.
// Un chrono n'est comparé qu'à un autre fait sur la même portion ; les pauses ne comptent pas, les arrêts oui.
// Un chrono : { a, b, p, d, at } = de a à b (m), un passage tous les p mètres, d = durées entre passages (dixièmes, base 36), at = date.
const PRE = 'simvelo:fan:', CUR = 'simvelo:fancur', MAX = 40;
const TOL = 300, MINI = 1000;   // même portion à 300 m près à chaque bout ; au moins 1 km

export const pasPour = (longueur) => Math.max(50, Math.ceil(longueur / 20000) * 10);
export const cle = (route) => String(route.name).slice(0, 70) + ':' + Math.round(route.length);

const lus = new WeakMap();
// passages d'un chrono : S (mètres) et T (secondes depuis le départ), croissants
function table(r) {
  let q = lus.get(r); if (q) return q;
  const S = [r.a], T = [0], D = r.d.split(','); let t = 0, s = Math.floor(r.a / r.p) * r.p;
  D.forEach((x, i) => { t += parseInt(x, 36) / 10; s += r.p; S.push(i === D.length - 1 ? r.b : s); T.push(t); });
  lus.set(r, q = { S, T }); return q;
}
export const valide = (r) => !!r && Number.isFinite(r.a) && r.b - r.a > 0 && r.p >= 10 && typeof r.d === 'string' && /^[0-9a-z]+(,[0-9a-z]+)*$/.test(r.d)
  && r.d.split(',').length === Math.ceil(r.b / r.p - 1e-9) - Math.floor(r.a / r.p);
function interp(X, Y, x) {
  let i = 0, j = X.length - 1;
  while (j - i > 1) { const m = (i + j) >> 1; if (X[m] <= x) i = m; else j = m; }
  return X[j] > X[i] ? Y[i] + (Y[j] - Y[i]) * (x - X[i]) / (X[j] - X[i]) : Y[i];
}
// temps du chrono au point s (un peu avant son départ : à 6 m/s) ; null au-delà de sa fin
export function temps(r, s) { const { S, T } = table(r); return s < r.a ? (s - r.a) / 6 : s > r.b ? null : interp(S, T, s); }
export function position(r, t) { const { S, T } = table(r); return t < 0 ? r.a + t * 6 : t >= T[T.length - 1] ? r.b : interp(T, S, t); }
export const total = (r) => { const { T } = table(r); return T[T.length - 1]; };

const couvre = (x, y) => x.a <= y.a + TOL && x.b >= y.b - TOL;
const commun = (r, o) => temps(r, Math.min(r.b, o.b)) - temps(r, Math.max(r.a, o.a));
// ajoute un chrono à la liste d'un parcours ; renvoie { liste, garde, gain } (gain en secondes sur l'ancien de la même portion, < 0 = moins bien)
export function ajouter(liste, n) {
  let gain = null;
  for (const r of liste) if (couvre(r, n)) {
    if (!couvre(n, r)) return { liste, garde: false, gain: null };   // il existe un chrono sur plus long
    gain = commun(r, n) - commun(n, r);
    if (gain <= 0) return { liste, garde: false, gain };
  }
  const l = [n, ...liste.filter(r => !couvre(n, r))].sort((x, y) => (y.b - y.a) - (x.b - x.a)).slice(0, 3);
  return { liste: l, garde: l.includes(n), gain };
}
export const fusion = (a, b) => { let l = []; for (const r of [...a, ...b].filter(valide).sort((x, y) => x.at - y.at || x.a - y.a)) l = ajouter(l, r).liste; return l; };
// chrono à suivre en partant du point s : celui qui mène le plus loin
export function choisir(liste, s) {
  const l = liste.filter(r => r.a <= s + TOL && r.b - Math.max(s, r.a) >= MINI);
  return l.sort((x, y) => y.b - x.b)[0] || null;
}

// ---------- rangement sur l'appareil ----------
const J = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
export const lire = (k) => { const o = J(PRE + k); return Array.isArray(o) ? o.filter(valide) : []; };
export const cles = () => { const l = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith(PRE)) l.push(k.slice(PRE.length)); } } catch (e) {} return l; };
export function ecrire(k, liste) {
  try { localStorage.setItem(PRE + k, JSON.stringify(liste)); } catch (e) { return false; }
  const c = cles(); if (c.length > MAX) c.map(x => [x, Math.max(0, ...lire(x).map(r => r.at))]).sort((a, b) => a[1] - b[1]).slice(0, c.length - MAX).forEach(([x]) => { if (x !== k) localStorage.removeItem(PRE + x); });
  return true;
}

// ---------- sortie en cours ----------
export class Trace {
  constructor(k, longueur, s) { Object.assign(this, { k, p: pasPour(longueur), a: s, t0: null, ps: s, pt: 0, T: [], reel: 0, tot: 0 }); }
  // t = temps de la sortie hors pauses ; le chrono part au premier tour de roue
  pas(dt, s, t, reel, watts) {
    if (this.t0 == null) { if (s <= this.a + 0.5) return; this.t0 = Math.max(0, t - dt); this.pt = this.t0; }
    if (watts > 0) { this.tot += dt; if (reel) this.reel += dt; }
    if (s <= this.ps + 0.01) return;
    for (let g = (Math.floor(this.a / this.p) + 1 + this.T.length) * this.p; g <= s; g += this.p) this.T.push(Math.round((this.pt + (t - this.pt) * (g - this.ps) / (s - this.ps) - this.t0) * 10) / 10);
    this.ps = s; this.pt = t;
  }
  chrono(t) { return this.t0 == null ? 0 : Math.max(0, t - this.t0); }
  garder(rid) { try { localStorage.setItem(CUR, JSON.stringify({ rid, ...this })); } catch (e) {} }
  // fin de la portion : au moins 1 km, et roulé pour de vrai (home-trainer ou pédales, pas le clavier)
  finir() {
    if (this.t0 == null || this.ps - this.a < MINI || this.reel < 60 || this.reel < this.tot * 0.5) return null;
    const T = [...this.T], f = this.pt - this.t0; if ((Math.floor(this.a / this.p) + T.length) * this.p < this.ps - 0.005) T.push(f);
    let av = 0; const d = T.map(x => { const v = Math.max(0, Math.round(x * 10) - av); av += v; return v.toString(36); }).join(',');
    const n = { a: Math.floor(this.a * 100) / 100, b: Math.round(this.ps * 100) / 100, p: this.p, d, at: Date.now() };
    if (!valide(n)) return null;
    const r = ajouter(lire(this.k), n); if (r.garde) ecrire(this.k, r.liste);
    return { ...r, temps: total(n) };
  }
}
export function reprendre(rid, k) {
  const o = J(CUR); if (!o || o.rid !== rid || o.k !== k || !Array.isArray(o.T)) return null;
  const { rid: _, ...x } = o; return Object.assign(Object.create(Trace.prototype), x);
}
export const oublier = () => { try { localStorage.removeItem(CUR); } catch (e) {} };
// sortie jamais terminée (menu, appli fermée) puis abandonnée pour une nouvelle : ce qui a été roulé compte quand même
export function solder() { const o = J(CUR); oublier(); if (o && o.k && Array.isArray(o.T)) { try { return reprendreObj(o).finir(); } catch (e) {} } return null; }
const reprendreObj = (o) => Object.assign(Object.create(Trace.prototype), o);

// ---------- compte (sync.js) : le meilleur des deux appareils, parcours par parcours ----------
export async function synchroniser(s, d) {
  const envoi = {}; let recus = 0;
  for (const k of new Set([...cles(), ...Object.keys(d || {}).filter(x => x.startsWith('fan:')).map(x => x.slice(4))])) {
    let R = []; try { R = (JSON.parse(d['fan:' + k]?.v || '[]') || []).filter(valide); } catch (e) {}
    const L = lire(k), m = fusion(L, R), js = JSON.stringify(m);
    if (js !== JSON.stringify(L) && m.length) { ecrire(k, m); recus++; }
    if (js !== JSON.stringify(R)) envoi['fan:' + k] = { v: js, t: Date.now() };
  }
  if (Object.keys(envoi).length) await s.envoyerDonnees(envoi);
  return recus;
}
