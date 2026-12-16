// Interface de BRIKO Photo 3D.
import { Apercu } from './viewer.js';
import { compresser, lireInfos } from './compress.js';

const $ = (id) => document.getElementById(id);
const api = window.briko;

const PRESETS = {
  max: { faces: 150000, texture: 2048, webp: 90 },
  equilibre: { faces: 50000, texture: 1024, webp: 85 },
  leger: { faces: 15000, texture: 512, webp: 80 },
  tresleger: { faces: 6000, texture: 256, webp: 75 },
};
const HAUTEURS = { velo: 1.05, personnage: 1.75, arbre: 8, maison: 7, monument: 12, panneau: 2.2, decor: 1, autre: 1 };
const FACES_MIN = 1000;

const etat = {
  photo: null,        // data URI envoyée à l'IA
  original: null,     // octets du GLB d'origine
  infosOriginal: null,
  resultat: null,     // octets compressés
  nom: '',
  fichierOriginal: null,
  calcul: 0,
};

let apercu = null;

function toast(texte, ko = false, ms = 5000) {
  const t = $('toast');
  t.textContent = texte;
  t.className = 'toast' + (ko ? ' ko' : '');
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => { t.hidden = true; }, ms);
}

const mo = (n) => (n >= 1048576 ? (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' Mo' : Math.max(1, Math.round(n / 1024)) + ' Ko');
const nb = (n) => n.toLocaleString('fr-FR');

function attente(texte, pct) {
  const a = $('attente');
  if (texte === false) { a.hidden = true; return; }
  a.hidden = false;
  $('attenteTexte').textContent = texte;
  $('attenteBarre').style.width = (pct == null ? 0 : pct) + '%';
  $('attenteBarre').parentElement.style.visibility = pct == null ? 'hidden' : 'visible';
}

// ---------- solde / réglages ----------
async function majSolde() {
  const s = $('solde');
  const r = await api.solde();
  if (r.ok) {
    s.textContent = 'Runware : ' + (r.solde == null ? 'clé OK' : r.solde.toFixed(2) + ' $');
    s.className = 'pastille ok';
  } else {
    s.textContent = r.message === 'Pas de clé Runware.' ? 'Runware : pas de clé' : 'Runware : ' + r.message;
    s.className = 'pastille' + (r.message === 'Pas de clé Runware.' ? '' : ' ko');
  }
  return r;
}

async function ouvrirReglages() {
  const e = await api.etat();
  $('cle').value = '';
  $('cle').placeholder = e.cleEnregistree ? 'clé enregistrée (colle une autre clé pour la changer)' : 'colle ta clé ici';
  $('cleEtat').textContent = '';
  const h = (e.historique || []).slice().reverse();
  $('historique').innerHTML = h.length ? '' : '<div>Aucune création pour l\'instant.</div>';
  for (const x of h) {
    const d = document.createElement('div');
    d.textContent = new Date(x.date).toLocaleString('fr-FR') + ' · ' + (x.nom || 'sans nom') + ' · ' + x.qualite +
      (x.cout != null ? ' · ' + x.cout.toFixed(3) + ' $' : '') + ' · ' + x.secondes + ' s';
    $('historique').appendChild(d);
  }
  $('fenReglages').hidden = false;
}

// ---------- photo ----------
async function preparerPhoto(fichier) {
  if (!fichier || !/^image\//.test(fichier.type)) { toast('Ce fichier n\'est pas une image.', true); return; }
  try {
    const bmp = await createImageBitmap(fichier);
    const k = Math.min(1, 1024 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * k), h = Math.round(bmp.height * k);
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0, w, h);
    bmp.close();
    etat.photo = c.toDataURL('image/png');
    $('photo').src = etat.photo;
    $('photo').hidden = false;
    $('depotTexte').hidden = true;
    if (!$('nom').value) $('nom').value = fichier.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').slice(0, 60);
    $('btnCreer').disabled = false;
  } catch (e) {
    toast('Impossible de lire cette image : ' + e.message, true);
  }
}

async function creer() {
  if (!etat.photo) return;
  const r0 = await api.etat();
  if (!r0.cleEnregistree) { await ouvrirReglages(); $('cleEtat').textContent = 'Colle d\'abord ta clé Runware.'; return; }
  const qualite = document.querySelector('input[name=qualite]:checked').value;
  $('btnCreer').disabled = true;
  attente('Envoi de la photo…', null);
  const r = await api.generer({ image: etat.photo, qualite, nom: $('nom').value });
  attente(false);
  $('btnCreer').disabled = false;
  if (!r.ok) { toast(r.message, true, 9000); majSolde(); return; }
  toast('Objet créé en ' + r.secondes + ' s' + (r.cout != null ? ' pour ' + r.cout.toFixed(3) + ' $' : '') + '. L\'original est gardé dans le dossier des objets.');
  etat.fichierOriginal = r.fichier;
  await chargerOriginal(new Uint8Array(r.octets), $('nom').value);
  majSolde();
}

async function ouvrir() {
  const r = await api.ouvrir();
  if (!r) return;
  etat.fichierOriginal = r.fichier;
  await chargerOriginal(new Uint8Array(r.octets), r.nom);
}

async function chargerOriginal(octets, nom) {
  attente('Lecture de l\'objet…', null);
  try {
    etat.original = octets;
    etat.infosOriginal = await lireInfos(octets);
    etat.nom = nom || '';
    if (!$('nom').value && nom) $('nom').value = nom;
    const b = etat.infosOriginal.briko;
    if (b) {
      if (b.hauteur) $('hauteur').value = b.hauteur;
      if (b.categorie) $('categorie').value = b.categorie;
    } else {
      $('hauteur').value = HAUTEURS[$('categorie').value] || 1;
    }
    $('fAvant').textContent = nb(etat.infosOriginal.faces);
    $('pAvant').textContent = mo(etat.infosOriginal.octets);
    $('tAvant').textContent = etat.infosOriginal.texMax ? etat.infosOriginal.texMax + ' px' : 'aucune';
    apercu.vider(1);
    await apercu.afficher(0, octets);
    apercu.recaler(true);
    $('vide').hidden = true;
    $('secCompression').classList.remove('bloque');
    $('secExport').classList.remove('bloque');
    appliquerPreset(etat.infosOriginal.faces > 400000 ? 'equilibre' : 'equilibre');
  } catch (e) {
    toast('Objet illisible : ' + e.message, true, 9000);
  }
  attente(false);
}

// ---------- compression ----------
function facesMax() { return Math.max(FACES_MIN + 1, etat.infosOriginal ? etat.infosOriginal.faces : 300000); }
function curseurVersFaces(v) { return Math.round(FACES_MIN * Math.pow(facesMax() / FACES_MIN, v / 1000) / 100) * 100 || FACES_MIN; }
function facesVersCurseur(f) { f = Math.min(facesMax(), Math.max(FACES_MIN, f)); return Math.round(1000 * Math.log(f / FACES_MIN) / Math.log(facesMax() / FACES_MIN)); }

function majLibelles() {
  const f = curseurVersFaces(+$('faces').value);
  $('facesVal').textContent = f >= facesMax() ? 'toutes (' + nb(facesMax()) + ')' : nb(f);
  $('webpVal').textContent = $('webp').value + ' %';
}

function appliquerPreset(nom) {
  const p = PRESETS[nom];
  $('faces').value = facesVersCurseur(p.faces);
  $('texture').value = String(p.texture);
  $('webp').value = p.webp;
  document.querySelectorAll('.presets button').forEach((b) => b.classList.toggle('actif', b.dataset.preset === nom));
  majLibelles();
  recompresser(0);
}

let minuteur = 0;
function recompresser(delai = 350) {
  clearTimeout(minuteur);
  minuteur = setTimeout(lancerCompression, delai);
}

async function lancerCompression() {
  if (!etat.original) return;
  const id = ++etat.calcul;
  const faces = curseurVersFaces(+$('faces').value);
  $('avis').className = 'avis';
  $('avis').textContent = 'Calcul…';
  try {
    const r = await compresser(etat.original, {
      faces: faces >= facesMax() ? 0 : faces,
      texture: +$('texture').value,
      qualiteWebp: +$('webp').value / 100,
      meshopt: $('meshopt').checked,
      hauteur: +$('hauteur').value || 0,
      nom: $('nom').value,
      categorie: $('categorie').value,
      progres: (t) => { if (id === etat.calcul) $('avis').textContent = t; },
    });
    if (id !== etat.calcul) return; // un réglage plus récent est en cours
    etat.resultat = r.octets;
    const infos = await lireInfos(r.octets);
    $('fApres').textContent = nb(r.facesApres);
    $('pApres').textContent = mo(r.octets.byteLength);
    $('tApres').textContent = infos.texMax ? infos.texMax + ' px' : 'aucune';
    await apercu.afficher(1, r.octets);
    const gain = 100 - Math.round(100 * r.octets.byteLength / etat.infosOriginal.octets);
    let avis = 'Fichier ' + (gain > 0 ? gain + ' % plus léger' : 'de même poids') + ' (calcul ' + (r.ms / 1000).toFixed(1) + ' s). ';
    const o = r.octets.byteLength;
    avis += o <= 1.5 * 1048576 && r.facesApres <= 30000 ? 'Parfait pour téléphone.'
      : o <= 5 * 1048576 && r.facesApres <= 120000 ? 'Bien pour PC, un peu lourd pour téléphone.'
        : 'Lourd : à réserver à un objet unique et important.';
    if (faces < facesMax() && r.facesApres > faces * 1.3) avis += ' Les coutures de la texture empêchent de descendre plus bas sans abîmer l\'image.';
    $('avis').textContent = avis;
    $('avis').className = 'avis ok';
  } catch (e) {
    if (id !== etat.calcul) return;
    $('avis').textContent = 'Échec de la compression : ' + e.message;
    $('avis').className = 'avis ko';
    console.error(e);
  }
}

async function exporter() {
  if (!etat.resultat) { toast('Attends la fin du calcul.', true); return; }
  await lancerCompression(); // nom / hauteur / catégorie à jour dans le fichier
  const r = await api.enregistrer($('nom').value || etat.nom || 'objet', etat.resultat);
  if (r) { toast('Exporté : ' + r.fichier); etat.dernierExport = r.fichier; }
}

// ---------- démarrage ----------
async function demarrer() {
  apercu = new Apercu($('canvas3d'));
  window.apercu = apercu;
  const e = await api.etat();
  $('version').textContent = 'version ' + e.version;
  for (const [k, q] of Object.entries(e.qualites || {})) {
    const el = $('prix-' + k);
    if (el) el.textContent = '≈ ' + Math.round(q.prix * 100) + ' cts $';
  }
  majSolde();

  const depot = $('depot');
  depot.addEventListener('click', () => $('fichierPhoto').click());
  $('fichierPhoto').addEventListener('change', (ev) => preparerPhoto(ev.target.files[0]));
  depot.addEventListener('dragover', (ev) => { ev.preventDefault(); depot.classList.add('survol'); });
  depot.addEventListener('dragleave', () => depot.classList.remove('survol'));
  depot.addEventListener('drop', (ev) => { ev.preventDefault(); depot.classList.remove('survol'); preparerPhoto(ev.dataTransfer.files[0]); });
  document.addEventListener('dragover', (ev) => ev.preventDefault());
  document.addEventListener('drop', (ev) => ev.preventDefault());

  $('btnCreer').addEventListener('click', creer);
  $('btnOuvrir').addEventListener('click', ouvrir);
  $('btnExporter').addEventListener('click', exporter);
  $('btnDossier').addEventListener('click', () => api.montrer(etat.dernierExport || null));
  document.querySelectorAll('.presets button').forEach((b) => b.addEventListener('click', () => appliquerPreset(b.dataset.preset)));
  for (const id of ['faces', 'webp']) {
    $(id).addEventListener('input', () => { majLibelles(); document.querySelectorAll('.presets button').forEach((b) => b.classList.remove('actif')); recompresser(); });
  }
  for (const id of ['texture', 'meshopt', 'hauteur']) $(id).addEventListener('change', () => recompresser(100));
  $('categorie').addEventListener('change', () => {
    if (!(etat.infosOriginal && etat.infosOriginal.briko)) $('hauteur').value = HAUTEURS[$('categorie').value] || 1;
    recompresser(100);
  });
  $('coteACote').addEventListener('change', (ev) => { apercu.setCoteACote(ev.target.checked); $('etiquettes').classList.toggle('seul', !ev.target.checked); });
  $('repere').addEventListener('change', (ev) => apercu.setRepere(ev.target.checked));

  api.surProgression((p) => attente(p.texte, p.pct));

  $('btnReglages').addEventListener('click', ouvrirReglages);
  $('btnFermer').addEventListener('click', () => { $('fenReglages').hidden = true; });
  $('btnCleOk').addEventListener('click', async () => {
    const cle = $('cle').value.trim();
    if (!cle) { $('cleEtat').textContent = 'Colle la clé dans le champ.'; return; }
    $('cleEtat').className = 'avis'; $('cleEtat').textContent = 'Vérification auprès de Runware…';
    const r = await api.enregistrerCle(cle);
    if (r.ok) {
      $('cleEtat').className = 'avis ok';
      $('cleEtat').textContent = 'Clé enregistrée' + (r.solde != null ? ' · solde ' + r.solde.toFixed(2) + ' $' : '') + '.';
      $('cle').value = '';
      majSolde();
    } else { $('cleEtat').className = 'avis ko'; $('cleEtat').textContent = r.message; }
  });
  $('btnCleEffacer').addEventListener('click', async () => { await api.enregistrerCle(''); $('cleEtat').textContent = 'Clé effacée.'; majSolde(); });
  document.querySelectorAll('[data-lien]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); api.lien(a.dataset.lien); }));
  majLibelles();
}

// Essai automatique (voir main.js) : ouvre un GLB, compresse en « Léger », vérifie le résultat.
window.__autotest = async (b64) => {
  const octets = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
  await chargerOriginal(octets, 'essai');
  for (let i = 0; i < 240 && !/ok|ko/.test($('avis').className); i++) await new Promise((r) => setTimeout(r, 500));
  $('avis').className = 'avis';
  appliquerPreset('leger');
  for (let i = 0; i < 240 && !/ok|ko/.test($('avis').className); i++) await new Promise((r) => setTimeout(r, 500));
  const ok = /ok/.test($('avis').className) && !!etat.resultat;
  return { ok, avis: $('avis').textContent, avant: etat.infosOriginal && etat.infosOriginal.faces, apres: $('fApres').textContent, poids: $('pApres').textContent, modeles: apercu.modeles.map((m) => !!m) };
};

demarrer();
