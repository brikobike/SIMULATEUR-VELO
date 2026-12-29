// Compte (connexion par code reçu par e-mail) et synchronisation des parcours et réglages entre appareils.
//   await demanderCode(serveur, email, langue)        -> un code à 6 chiffres part par e-mail
//   const { jeton } = await connexion(serveur, email, code)   (garder le jeton dans localStorage)
//   const s = new Synchro(serveur, jeton);
//   const { parcours, donnees, place } = await s.etat();
//   await s.envoyerParcours(arrayBuffer, nom)      (rien n'est renvoyé si le serveur l'a déjà)
//   const buf = await s.telechargerParcours(h);  await s.supprimerParcours(h);
//   await s.corbeille('supprimer' | 'restaurer' | 'effacer', [h, ...], infos)   (serveur ≥ 1.17.0, corbeille de 30 jours)
//   const fusion = await s.envoyerDonnees({ cle: { v: valeur, t: Date.now() } })   (la plus récente gagne, clé par clé)
// Le jeton se passe aussi à convertirEnLigne (en-tête Authorization) : le parcours converti rejoint alors le compte.
// délai maximum par requête : sans lui, une connexion qui ne répond plus laissait « Synchronisation… » affiché pour toujours
async function appel(url, opts = {}) {
  const ctl = new AbortController(), ms = opts.delai || 30000, tm = setTimeout(() => ctl.abort(), ms);
  try {
    const r = await fetch(url, { cache: 'no-store', ...opts, signal: ctl.signal });
    if (opts.binaire && r.ok) return await r.arrayBuffer();
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.erreur || 'erreur ' + r.status); e.status = r.status; e.compteRequis = !!j.compte_requis; throw e; }
    return j;
  } catch (e) {
    if (ctl.signal.aborted) { const x = new Error('délai dépassé (' + Math.round(ms / 1000) + ' s)'); x.status = 'délai'; throw x; }
    throw e;
  } finally { clearTimeout(tm); }
}
const delaiPour = (octets) => 60000 + octets / 1048576 * 15000;   // 1 min + 15 s par Mo (connexion lente du téléphone)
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
  async envoyerDonnees(donnees) {
    const post = (corps) => appel(this.url + '/donnees', { method: 'POST', body: JSON.stringify(corps), headers: this.h({ 'Content-Type': 'text/plain' }) });
    // 11.54 : le pare-feu de l'hébergeur (ModSecurity) coupe une demande dont le contenu ressemble à une attaque
    // (adresse, nom de fichier « ../ »…) : le navigateur n'affiche que « Failed to fetch ». On réessaie alors
    // une fois avec les réglages en base64, que le pare-feu ne lit pas (serveur ≥ 1.13.1).
    if (!this.b64) {
      try { return await post({ donnees }); }
      catch (e) { if (e.status) throw e; this.b64 = true; }
    }
    const octets = new TextEncoder().encode(JSON.stringify(donnees)); let bin = '';
    for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    return post({ b64: btoa(bin) });
  }
  async envoyerParcours(buf, nom) {
    const h = await empreinte(buf);
    await appel(`${this.url}/parcours/${h}`, { method: 'POST', body: buf,
      headers: this.h({ 'Content-Type': 'application/octet-stream', 'X-Nom-Fichier': encodeURIComponent(nom || '') }), delai: delaiPour(buf.byteLength) });
    return h;
  }
  telechargerParcours(h, octets = 20e6) { return appel(`${this.url}/parcours/${h}`, { headers: this.h(), binaire: true, delai: delaiPour(octets) }); }
  // en base64, comme les réglages : un nom de parcours peut faire réagir le pare-feu de l'hébergeur
  corbeille(action, h, infos = {}) {
    const octets = new TextEncoder().encode(JSON.stringify({ action, h, infos })); let bin = '';
    for (let i = 0; i < octets.length; i += 0x8000) bin += String.fromCharCode.apply(null, octets.subarray(i, i + 0x8000));
    return appel(this.url + '/corbeille', { method: 'POST', body: JSON.stringify({ b64: btoa(bin) }), headers: this.h({ 'Content-Type': 'text/plain' }) });
  }
  supprimerParcours(h) { return appel(`${this.url}/parcours/${h}/supprimer`, { method: 'POST', headers: this.h() }); }
}
