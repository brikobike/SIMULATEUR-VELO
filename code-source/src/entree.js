// 13.37 (Patrick : « l'appli démarre en 2 ou 3 fois ») : point d'entrée. Tout ce qui obligeait à recharger la page est fait
// AVANT de lancer l'appli, pendant l'écran « Chargement en cours… » : nouvelle version (window.__maj, index.html) et
// réglages du compte changés sur un autre appareil. Ensuite, plus aucun rechargement automatique.
import './reseau.js';   // en premier : passe les envois au serveur en PUT
import { adresseServeur } from './convert.js';
import { jeton } from './compte.js';
import { syncReglages } from './sync.js';

const MAX = 2500;   // serveur ou réseau lent : on démarre quand même
const q = new URLSearchParams(location.search);
async function avant() {
  let tard = false; const fin = new Promise((r) => setTimeout(() => { tard = true; r(); }, MAX));
  const reglages = jeton() && !q.has('test') && !q.has('tv') && navigator.onLine !== false && !document.hidden
    ? syncReglages(adresseServeur(), () => tard).catch((e) => console.warn('réglages du compte', e)) : null;
  await Promise.race([Promise.all([window.__maj, reglages]), fin]);
  tard = true; window.__demarre = true;   // plus de rechargement (index.html), plus de réglages écrits dans le dos de l'appli
}
avant().then(() => import('./main.js'));
