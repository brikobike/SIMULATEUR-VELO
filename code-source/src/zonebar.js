// 11.81 (Patrick) : encart des zones de puissance en haut au centre, avec un curseur à la puissance actuelle.
// Les six zones ont la même largeur (Z1 prendrait sinon la moitié de l'écran) ; le curseur avance à l'intérieur de sa zone.
import { ZONES } from './workouts.js';
const Z6_MAX = 1.8;   // bout de la barre : 180 % de la FTP

// place du curseur (0 à 1) pour une puissance en fraction de la FTP
export function zonePos(pct) {
  const k = zoneIndex(pct), lo = k ? ZONES[k - 1].max : 0, hi = k === ZONES.length - 1 ? Z6_MAX : ZONES[k].max;
  return (k + Math.max(0, Math.min(1, (pct - lo) / (hi - lo)))) / ZONES.length;
}
const zoneIndex = (pct) => { const k = ZONES.findIndex(z => pct < z.max); return k < 0 ? ZONES.length - 1 : k; };

export function zoneBar(el) {
  const seg = ZONES.map((z) => { const i = document.createElement('i'); i.style.background = z.color; i.textContent = z.name.slice(0, 2); return i; });
  const cur = document.createElement('b'), box = document.createElement('div'); box.className = 'zs'; box.append(...seg, cur); el.append(box);
  let last = -2;
  // pct : puissance / FTP, ou null pour masquer la barre
  return (pct) => {
    el.hidden = pct == null; if (pct == null) return;
    const k = pct > 0 ? zoneIndex(pct) : -1;   // à l'arrêt, aucune zone allumée
    if (k !== last) { seg.forEach((s, i) => s.classList.toggle('on', i === k)); last = k; }
    cur.style.left = (zonePos(pct) * 100).toFixed(1) + '%';
  };
}
