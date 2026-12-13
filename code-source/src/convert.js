import { jeton } from './compte.js';
// À intégrer dans le simulateur : envoie un GPX au serveur de conversion et rend le(s) pack(s) .simvelo.
//   const packs = await convertirEnLigne(fichier, { serveur, onEtat: e => ... });
//   packs = [{ nom, donnees: ArrayBuffer }, ...]   (plusieurs si le parcours est découpé en étapes)
// e = { etat: 'envoi'|'attente'|'encours'|'telechargement'|'fini', avancement: 0..1, texte, place }
// L'identifiant du travail est gardé (localStorage) : si l'appli est fermée, reprendreConversion() le retrouve.
export const SERVEUR_PAR_DEFAUT = 'https://convertir.briko-bike.com';
const CLE = 'simvelo-conversion-en-cours';

export async function convertirEnLigne(fichier, { serveur = SERVEUR_PAR_DEFAUT, onEtat = () => {}, signal } = {}) {
  onEtat({ etat: 'envoi', avancement: 0, texte: 'Envoi du fichier' });
  const r = await fetch(serveur + '/api/travaux', {
    method: 'POST', body: fichier, signal,
    headers: { 'Content-Type': 'application/gpx+xml', 'X-Nom-Fichier': encodeURIComponent(fichier.name || ''),
               ...(jeton() ? { Authorization: 'Bearer ' + jeton() } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erreur || ('Erreur serveur ' + r.status));
  const est = typeof j.estimation_min === 'number' ? j.estimation_min : null;   // serveur 1.0.1+ : durée d'après le terrain réellement couvert
  localStorage.setItem(CLE, JSON.stringify({ id: j.id, nom: j.nom, serveur, quand: Date.now(), est }));
  if (est != null) onEtat({ etat: 'attente', avancement: 0, estimation_min: est });
  return suivre(serveur, j.id, onEtat, signal, est);
}

export function conversionEnCours() {
  try { return JSON.parse(localStorage.getItem(CLE)); } catch { return null; }
}

export async function reprendreConversion({ onEtat = () => {}, signal } = {}) {
  const c = conversionEnCours();
  if (!c) return null;
  return suivre(c.serveur, c.id, onEtat, signal, c.est ?? null);
}

async function suivre(serveur, id, onEtat, signal, est = null) {
  // attente, puis encore tant que l'onglet est caché (le serveur est mutualisé : pas de requêtes inutiles)
  const attendre = async ms => { await new Promise(ok => setTimeout(ok, ms)); while (document.hidden && !signal?.aborted) await new Promise(ok => setTimeout(ok, 3000)); };
  for (;;) {
    let e;
    try {
      const r = await fetch(`${serveur}/api/travaux/${id}`, { signal, cache: 'no-store' });
      e = await r.json();
      if (r.status === 404) { localStorage.removeItem(CLE); throw new Error(e.erreur || 'Conversion introuvable'); }
    } catch (err) {
      if (signal?.aborted || /introuvable|effacé/.test(err.message)) throw err;
      await attendre(10000); continue;          // réseau coupé : on réessaie
    }
    if (typeof e.estimation_min === 'number') est = e.estimation_min; else if (est != null) e.estimation_min = est;
    onEtat(e);
    if (e.etat === 'erreur') { localStorage.removeItem(CLE); throw new Error(e.erreur || 'Conversion impossible'); }
    if (e.etat === 'fini') {
      const packs = [];
      for (const f of e.fichiers) {
        onEtat({ etat: 'telechargement', avancement: packs.length / e.fichiers.length, texte: f.nom });
        const r = await fetch(`${serveur}/api/travaux/${id}/${f.n}`, { signal });
        if (!r.ok) throw new Error('Téléchargement impossible');
        packs.push({ nom: f.nom, donnees: await r.arrayBuffer(), alerte: e.alerte });
      }
      localStorage.removeItem(CLE);
      onEtat({ etat: 'fini', avancement: 1, texte: 'Prêt' });
      return packs;
    }
    await attendre(e.etat === 'attente' ? 15000 : 10000);
  }
}
