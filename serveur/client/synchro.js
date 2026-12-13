// Compte (connexion par code reçu par e-mail) et synchronisation des parcours et réglages entre appareils.
//   await demanderCode(serveur, email, langue)        -> un code à 6 chiffres part par e-mail
//   const { jeton } = await connexion(serveur, email, code)   (garder le jeton dans localStorage)
//   const s = new Synchro(serveur, jeton);
//   const { parcours, donnees, place } = await s.etat();
//   await s.envoyerParcours(arrayBuffer, nom)      (rien n'est renvoyé si le serveur l'a déjà)
//   const buf = await s.telechargerParcours(h);  await s.supprimerParcours(h);
//   const fusion = await s.envoyerDonnees({ cle: { v: valeur, t: Date.now() } })   (la plus récente gagne, clé par clé)
// Le jeton se passe aussi à convertirEnLigne (en-tête Authorization) : le parcours converti rejoint alors le compte.
async function appel(url, opts = {}) {
  const r = await fetch(url, { cache: 'no-store', ...opts });
  if (opts.binaire && r.ok) return r.arrayBuffer();
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.erreur || 'erreur ' + r.status); e.status = r.status; e.compteRequis = !!j.compte_requis; throw e; }
  return j;
}
const base = (s) => String(s).replace(/\/$/, '');

export const demanderCode = (serveur, email, langue = 'fr') =>
  appel(base(serveur) + '/api/compte/code', { method: 'POST', body: JSON.stringify({ email, langue }), headers: { 'Content-Type': 'text/plain' } });
export const connexion = (serveur, email, code) =>
  appel(base(serveur) + '/api/compte/connexion', { method: 'POST', body: JSON.stringify({ email, code }), headers: { 'Content-Type': 'text/plain' } });

export async function empreinte(buf) {
  const h = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(h)].map(b => b.toString(16).padStart(2, '0')).join('');
}

export class Synchro {
  constructor(serveur, jeton) { this.url = base(serveur) + '/api/synchro'; this.jeton = jeton; }
  h(extra = {}) { return { Authorization: 'Bearer ' + this.jeton, ...extra }; }
  etat() { return appel(this.url, { headers: this.h() }); }
  envoyerDonnees(donnees) {
    return appel(this.url + '/donnees', { method: 'POST', body: JSON.stringify({ donnees }), headers: this.h({ 'Content-Type': 'text/plain' }) });
  }
  async envoyerParcours(buf, nom) {
    const h = await empreinte(buf);
    await appel(`${this.url}/parcours/${h}`, { method: 'POST', body: buf,
      headers: this.h({ 'Content-Type': 'application/octet-stream', 'X-Nom-Fichier': encodeURIComponent(nom || '') }) });
    return h;
  }
  telechargerParcours(h) { return appel(`${this.url}/parcours/${h}`, { headers: this.h(), binaire: true }); }
  supprimerParcours(h) { return appel(`${this.url}/parcours/${h}/supprimer`, { method: 'POST', headers: this.h() }); }
}
