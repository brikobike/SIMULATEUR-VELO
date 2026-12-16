// Appels à Runware (IA TRELLIS.2, payée à l'objet). Tourne dans le processus principal d'Electron.
// Doc : https://runware.ai/docs/models/microsoft-trellis-2 — POST https://api.runware.ai/v1, tableau de tâches.
'use strict';
const crypto = require('crypto');

const API = 'https://api.runware.ai/v1';
const MODELE = 'microsoft:trellis-2@4b';

// Réglages proposés (prix mesurés par Runware pour une photo 1024×1024, décembre 2026).
const QUALITES = {
  rapide: { resolution: 512, textureSize: 1024, prix: 0.02 },
  normale: { resolution: 1024, textureSize: 2048, prix: 0.03 },
  max: { resolution: 1536, textureSize: 4096, prix: 0.08 },
};

class ErreurRunware extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

function messageHttp(status, corps) {
  if (/insufficient credits|minimum balance/i.test(corps || '')) return 'Crédit Runware trop bas : Runware demande au moins 1 $ sur le compte pour lancer un objet. Recharge sur runware.ai (20 $ minimum).';
  if (status === 401 || status === 403) return 'Clé Runware refusée : vérifie la clé dans Réglages.';
  if (status === 402) return 'Crédit Runware épuisé : recharge ton compte sur runware.ai.';
  if (status === 429) return 'Runware est très occupé : réessaie dans une minute.';
  if (status >= 500) return 'Runware ne répond pas correctement (erreur ' + status + ') : réessaie un peu plus tard.';
  return 'Requête refusée par Runware (' + status + ') : ' + (corps || '').slice(0, 300);
}

async function appel(cle, taches) {
  let r;
  try {
    r = await fetch(API, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + cle, 'Content-Type': 'application/json' },
      body: JSON.stringify(taches),
    });
  } catch (e) {
    throw new ErreurRunware('Pas de connexion à Runware (internet ?) : ' + e.message, 'reseau');
  }
  const texte = await r.text();
  let json = null;
  try { json = JSON.parse(texte); } catch (_) { /* pas du JSON */ }
  if (!r.ok) {
    const msg = json && json.errors && json.errors[0] && json.errors[0].message;
    throw new ErreurRunware(messageHttp(r.status, msg || texte), 'http' + r.status);
  }
  if (json && json.errors && json.errors.length) {
    const e = json.errors[0];
    const fr = /insufficient credits|minimum balance/i.test(e.message || '') ? messageHttp(402, e.message) : 'Runware : ' + (e.message || e.code || 'erreur inconnue');
    throw new ErreurRunware(fr, e.code || 'erreur');
  }
  return json || { data: [] };
}

// Solde du compte (sert aussi à vérifier la clé).
async function solde(cle) {
  const r = await appel(cle, [{ taskType: 'accountManagement', taskUUID: crypto.randomUUID(), operation: 'getDetails' }]);
  const d = (r.data || [])[0] || {};
  return { solde: typeof d.balance === 'number' ? d.balance : null, organisation: d.organizationName || '' };
}

const attendre = (ms) => new Promise((ok) => setTimeout(ok, ms));

function fichierGlb(item) {
  const files = item && item.outputs && item.outputs.files;
  if (Array.isArray(files) && files.length) {
    const principal = files.find((f) => !f.role) || files[0];
    return principal.url;
  }
  return item && (item.outputURL || item.modelURL || item.url) || null;
}

// Photo (data URI) -> octets du GLB. progression(texte, pourcent|null)
async function genererObjet(cle, imageDataUri, qualite, progression) {
  const q = QUALITES[qualite] || QUALITES.normale;
  const uuid = crypto.randomUUID();
  const tache = {
    taskType: '3dInference',
    taskUUID: uuid,
    model: MODELE,
    deliveryMethod: 'async',
    includeCost: true,
    outputType: 'URL',
    outputFormat: 'GLB',
    settings: {
      resolution: q.resolution,
      textureSize: q.textureSize,
      decimationTarget: 300000,
      remesh: true,
    },
    inputs: { image: imageDataUri },
  };
  progression('Envoi de la photo à Runware…', null);
  await appel(cle, [tache]);
  const debut = Date.now();
  let pause = 1500;
  for (;;) {
    await attendre(pause);
    pause = Math.min(3000, pause + 250);
    const ecoule = Math.round((Date.now() - debut) / 1000);
    if (ecoule > 15 * 60) throw new ErreurRunware('Runware n\'a pas fini au bout de 15 minutes : réessaie.', 'delai');
    let r;
    try {
      r = await appel(cle, [{ taskType: 'getResponse', taskUUID: uuid }]);
    } catch (e) {
      if (e.code === 'reseau' || e.code === 'http429' || /^http5/.test(e.code || '')) continue; // on retente
      throw e;
    }
    const items = (r.data || []).filter((d) => d.taskUUID === uuid);
    const fini = items.find((d) => d.status === 'success' || fichierGlb(d));
    if (fini) {
      const url = fichierGlb(fini);
      if (!url) throw new ErreurRunware('Runware a fini mais sans fichier 3D.', 'vide');
      progression('Téléchargement de l\'objet 3D…', 100);
      // L'adresse ne vit que 60 s (pas de conservation des données) : on télécharge tout de suite.
      const g = await fetch(url);
      if (!g.ok) throw new ErreurRunware('Téléchargement de l\'objet impossible (' + g.status + ').', 'telechargement');
      const octets = Buffer.from(await g.arrayBuffer());
      return { octets, cout: typeof fini.cost === 'number' ? fini.cost : null, secondes: ecoule };
    }
    const enCours = items.find((d) => d.status === 'processing');
    const pct = enCours && typeof enCours.progress === 'number' ? enCours.progress : null;
    progression('L\'IA fabrique ton objet… ' + ecoule + ' s', pct);
  }
}

module.exports = { genererObjet, solde, QUALITES, ErreurRunware };
