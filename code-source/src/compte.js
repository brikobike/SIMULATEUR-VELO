// Compte et imports payants (version payante) : dialogue avec le serveur de conversion.
// Le serveur dit s'il est en mode payant (GET /api/offres). Tant qu'il ne l'est pas, rien ne change dans l'appli.
// Connexion sans mot de passe : code à 6 chiffres reçu par e-mail ; le jeton est gardé sur l'appareil.
const CLE_JETON = 'simvelo:jeton', CLE_MODE = 'simvelo:payant';

export const jeton = () => { try { return localStorage.getItem(CLE_JETON) || ''; } catch (e) { return ''; } };
const setJeton = (j) => { try { j ? localStorage.setItem(CLE_JETON, j) : localStorage.removeItem(CLE_JETON); } catch (e) {} };
// dernier mode connu (pour ne pas attendre le serveur au démarrage, ni être bloqué hors ligne)
export const modePayant = () => { try { return localStorage.getItem(CLE_MODE) === '1'; } catch (e) { return false; } };

async function api(serveur, chemin, { methode = 'GET', corps, auth = true } = {}) {
  const h = {};
  if (corps) h['Content-Type'] = 'application/json';
  if (auth && jeton()) h.Authorization = 'Bearer ' + jeton();
  const r = await fetch(serveur + chemin, { method: methode, headers: h, body: corps ? JSON.stringify(corps) : undefined, cache: 'no-store' });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401 && j.compte_requis && auth && jeton()) setJeton('');   // jeton périmé ou compte supprimé
  if (!r.ok) { const e = new Error(j.erreur || ('Erreur serveur ' + r.status)); e.status = r.status; e.info = j; throw e; }
  return j;
}

export async function lireOffres(serveur) {
  const o = await api(serveur, '/api/offres', { auth: false });
  try { localStorage.setItem(CLE_MODE, o.payant ? '1' : '0'); } catch (e) {}
  return o;
}
export const demanderCode = (serveur, email, langue) => api(serveur, '/api/compte/code', { methode: 'POST', corps: { email, langue }, auth: false });
export async function connexion(serveur, email, code) {
  const r = await api(serveur, '/api/compte/connexion', { methode: 'POST', corps: { email, code }, auth: false });
  setJeton(r.jeton); return r.compte;
}
export const lireCompte = (serveur) => jeton() ? api(serveur, '/api/compte') : Promise.resolve(null);
export async function deconnexion(serveur) { try { await api(serveur, '/api/compte/deconnexion', { methode: 'POST' }); } catch (e) {} setJeton(''); }
export async function supprimerCompte(serveur) { await api(serveur, '/api/compte/supprimer', { methode: 'POST' }); setJeton(''); }
// droit de convertir (serveur ≥ 1.13) : { verrou, droit: 'admin'|'testeur'|'imports'|'epuise'|'aucun', restant, expire }
export const lireDroit = (serveur) => api(serveur, '/api/conversion/droit');
export const activerCodeTesteur = (serveur, code) => api(serveur, '/api/testeur', { methode: 'POST', corps: { code } });
export const acheter = (serveur, imports, langue) => api(serveur, '/api/achat', { methode: 'POST', corps: { imports, cgv: true, langue } });
export const verifierAchat = (serveur, session) => api(serveur, '/api/achat/' + encodeURIComponent(session));
export const prixTexte = (cts, locale) => (cts / 100).toLocaleString(locale || 'fr-FR', { style: 'currency', currency: 'EUR' });
