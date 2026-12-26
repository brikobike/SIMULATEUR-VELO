// Envois au serveur (convertir.briko-bike.com) en PUT au lieu de POST.
// 2026-12-26 : la protection d'o2switch (Tiger Protect) répond aux POST des navigateurs par une redirection 307 avec un
// cookie. L'appli étant sur un autre domaine, le navigateur s'arrête là (« Failed to fetch ») : cyclistes non comptés,
// codes de connexion jamais envoyés… Les PUT passent. Le serveur (≥ 1.13.6) les traite comme des POST et l'annonce par
// « put: true » dans /api/sante ; avec un serveur plus ancien, ou injoignable, rien ne change.
// À importer en premier dans chaque page : fetch, XMLHttpRequest et sendBeacon sont adaptés pour cette seule adresse.
import { SERVEUR_PAR_DEFAUT } from './convert.js';

const CLE = 'simvelo:envoiPut';
const base = () => {
  try { const v = (localStorage.getItem('simvelo:convSrv') || '').trim().replace(/\/+$/, ''); if (/^https?:\/\//.test(v)) return v; } catch (e) {}
  return SERVEUR_PAR_DEFAUT;
};
const pourServeur = (u) => { const s = String(u); return s.startsWith(base() + '/api/') || s.startsWith(SERVEUR_PAR_DEFAUT + '/api/'); };
const origine = (u) => new URL(String(u)).origin;
const estPost = (m) => String(m || '').toUpperCase() === 'POST';

const connu = new Map();      // adresse du serveur → accepte les PUT ? (vérifié à chaque ouverture de l'appli)
const enCours = new Map();
const retenu = (o) => { try { return localStorage.getItem(CLE) === o; } catch (e) { return false; } };   // réponse de la dernière fois
const accepte = (o) => connu.has(o) ? connu.get(o) : retenu(o);

const vraiFetch = globalThis.fetch.bind(globalThis);
function verifier(o) {
  if (!enCours.has(o)) enCours.set(o, (async () => {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    try {
      const r = await vraiFetch(o + '/api/sante', { cache: 'no-store', signal: ctl.signal }), oui = r.ok && (await r.json()).put === true;
      connu.set(o, oui);
      try { if (oui) localStorage.setItem(CLE, o); else if (retenu(o)) localStorage.removeItem(CLE); } catch (e) {}
    } catch (e) { enCours.delete(o); } finally { clearTimeout(tm); }      // serveur injoignable : on redemandera au prochain envoi
  })());
  return enCours.get(o);
}

globalThis.fetch = function (url, opts) {
  if (typeof url !== 'string' || !estPost(opts?.method) || !pourServeur(url)) return vraiFetch(url, opts);
  const o = origine(url), envoyer = () => vraiFetch(url, accepte(o) ? { ...opts, method: 'PUT' } : opts);
  if (connu.has(o) || retenu(o)) { if (!connu.has(o)) verifier(o); return envoyer(); }
  return verifier(o).then(envoyer);
};

const ouvrir = XMLHttpRequest.prototype.open;
XMLHttpRequest.prototype.open = function (methode, url, ...reste) {
  return ouvrir.call(this, estPost(methode) && pourServeur(url) && accepte(origine(url)) ? 'PUT' : methode, url, ...reste);
};

// sendBeacon n'envoie que des POST : refusé ici, l'appelant passe alors par fetch({ keepalive: true })
if (navigator.sendBeacon) {
  const balise = navigator.sendBeacon.bind(navigator);
  navigator.sendBeacon = (url, corps) => pourServeur(url) && accepte(origine(url)) ? false : balise(url, corps);
}

verifier(origine(base()));      // dès l'ouverture, pour que la réponse soit prête au premier envoi
