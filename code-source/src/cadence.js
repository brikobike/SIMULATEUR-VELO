// Fausses pointes de cadence (12.98) : un ami de Patrick pédalait à 94 tr/min au plus, Strava affichait 194.
// Un seul relevé faux du capteur (deux tours comptés d'un coup, trames Bluetooth reçues groupées) suffit : Strava prend le maximum brut.
// Une vraie accélération monte en plusieurs secondes et dure ; un relevé faux saute d'un coup et retombe aussitôt.
export const seuilPointe = (ref) => Math.max(110, ref * 1.25 + 10);

// plus haut relevé mis en attente depuis le départ, noté au journal en fin de sortie (pour connaître les capteurs fautifs)
export const ecartees = { max: 0 };

// En direct : une cadence qui saute au-dessus du seuil n'est acceptée que si elle se maintient 1,2 s. o garde l'attente en cours.
export function cadenceSure(o, avant, c, now) {
  if (c <= seuilPointe(avant || 0)) { o.pointe = 0; return c; }
  if (!o.pointe || now - o.pointeVue > 2500) o.pointe = now;   // relevés trop espacés : ce n'est pas la même accélération
  o.pointeVue = now;
  if (now - o.pointe >= 1200) { o.pointe = 0; return c; }
  ecartees.max = Math.max(ecartees.max, c);
  return avant || 0;
}

// Dans une sortie déjà enregistrée (1 point par seconde) : pointes de 3 s au plus, ou de 6 s si la valeur est restée figée
// (capteur muet après le relevé faux), bien au-dessus de tout ce qui les entoure à 5 s près. Rend une nouvelle liste.
// t : heures en ms (une pause ou une coupure n'est pas un voisinage).
export function sansPointes(cad, t) {
  const out = cad.slice(), n = cad.length;
  for (let i = 0; i < n; i++) {
    if (cad[i] <= 110) continue;
    let avant = 0; for (let k = i - 1; k >= 0 && k >= i - 5 && t[i] - t[k] <= 6500; k--) avant = Math.max(avant, out[k]);
    if (cad[i] <= seuilPointe(avant)) continue;
    let j = i; while (j + 1 < n && j - i < 6 && t[j + 1] - t[j] <= 6500 && cad[j + 1] > seuilPointe(avant)) j++;
    const d = j - i + 1; let fige = true; for (let k = i; k <= j; k++) if (cad[k] !== cad[i]) fige = false;
    if (d > (fige ? 6 : 3)) { i = j; continue; }
    let apres = 0; for (let k = j + 1; k < n && k <= j + 5 && t[k] - t[j] <= 6500; k++) apres = Math.max(apres, cad[k]);
    let mini = Infinity; for (let k = i; k <= j; k++) mini = Math.min(mini, cad[k]);
    if (mini <= seuilPointe(Math.max(avant, apres))) continue;
    const a = i > 0 ? out[i - 1] : 0, b = j + 1 < n ? cad[j + 1] : 0, v = a && b ? Math.round((a + b) / 2) : a || b;
    for (let k = i; k <= j; k++) out[k] = v;
    i = j;
  }
  return out;
}
