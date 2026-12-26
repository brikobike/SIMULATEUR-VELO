import { jeton } from './compte.js';
import { parseGPX } from './route.js';
import { ConversionSurPC, KM_MAX_EN_LIGNE } from './convertisseur-pc.js';
// À intégrer dans le simulateur : envoie un GPX au serveur de conversion et rend le(s) pack(s) .simvelo.
//   const packs = await convertirEnLigne(fichier, { serveur, onEtat: e => ... });
//   packs = [{ nom, donnees: ArrayBuffer }, ...]   (plusieurs si le parcours est découpé en étapes)
// e = { etat: 'envoi'|'attente'|'encours'|'telechargement'|'fini', avancement: 0..1, texte, place }
// L'identifiant du travail est gardé (localStorage) : si l'appli est fermée, reprendreConversion() le retrouve.
export const SERVEUR_PAR_DEFAUT = 'https://convertir.briko-bike.com';
// 12.52 : plus de champ « Adresse du serveur » dans Réglages. Une adresse enregistrée autrefois sur un appareil est ignorée
// (plus rien ne permettrait de la corriger) ; seul un serveur local, celui des essais automatiques, est encore accepté.
export const adresseServeur = () => {
  try { const v = (localStorage.getItem('simvelo:convSrv') || '').trim().replace(/\/+$/, ''); if (/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(v)) return v; } catch (e) {}
  return SERVEUR_PAR_DEFAUT;
};
const CLE = 'simvelo-conversion-en-cours';

// Le serveur refuse les fichiers de plus de 5 Mo (« fichier trop gros »). Une trace de compteur garde un point par seconde avec
// cardio, cadence, puissance et heure : inutiles pour le décor. Au-delà de la limite, on n'envoie que le tracé et l'altitude,
// avec le même filtre de 2 m que le convertisseur (gpxread.py) ; l'écart entre points n'augmente que si cela ne suffit pas.
// même calcul que route_km du convertisseur
const longueurKm = (P) => { let d = 0; for (let i = 1; i < P.length; i++) d += Math.hypot((P[i][1] - P[i - 1][1]) * 111320 * Math.cos(P[i - 1][0] * Math.PI / 180), (P[i][0] - P[i - 1][0]) * 110540); return d / 1000; };
const ENVOI_MAX = 4_800_000;
export function allegerGPX({ name, pts }, maxi = ENVOI_MAX) {
  if (pts.length < 2) return null;
  const xml = (v) => v.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
  const kx = Math.cos(pts[0][0] * Math.PI / 180) * 111320;
  for (let ecart = 2; ; ecart *= 1.25) {
    const l = []; let q = null;
    const garder = (p) => { l.push(`<trkpt lat="${+p[0].toFixed(6)}" lon="${+p[1].toFixed(6)}">${isFinite(p[2]) ? `<ele>${+p[2].toFixed(1)}</ele>` : ''}</trkpt>`); q = p; };
    for (const p of pts) if (!q || Math.hypot((p[1] - q[1]) * kx, (p[0] - q[0]) * 110540) >= ecart) garder(p);
    if (q !== pts[pts.length - 1]) garder(pts[pts.length - 1]);   // l'arrivée reste en place
    const b = new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="BRIKO-RIDE ULTRA" xmlns="http://www.topografix.com/GPX/1/1"><trk>${name && name !== 'Parcours' ? `<name>${xml(name)}</name>` : ''}<trkseg>\n`, l.join('\n'), '\n</trkseg></trk></gpx>\n'], { type: 'application/gpx+xml' });
    if (b.size <= maxi) return b;
  }
}

export async function convertirEnLigne(fichier, { serveur = SERVEUR_PAR_DEFAUT, onEtat = () => {}, signal } = {}) {
  onEtat({ etat: 'envoi', avancement: 0, texte: 'Envoi du fichier' });
  const trace = parseGPX(await fichier.text()), km = longueurKm(trace.pts);
  if (km > KM_MAX_EN_LIGNE) throw new ConversionSurPC(km);   // inutile d'envoyer : le serveur refuserait
  const corps = fichier.size > ENVOI_MAX ? allegerGPX(trace) || fichier : fichier;
  const r = await fetch(serveur + '/api/travaux', {
    method: 'POST', body: corps, signal,
    headers: { 'Content-Type': 'application/gpx+xml', 'X-Nom-Fichier': encodeURIComponent(fichier.name || ''),
               ...(jeton() ? { Authorization: 'Bearer ' + jeton() } : {}) },
  });
  const j = await r.json().catch(() => ({}));
  if (r.status === 413 || /parcours trop long/.test(j.erreur || '')) throw new ConversionSurPC(r.status === 413 ? 0 : km);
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
