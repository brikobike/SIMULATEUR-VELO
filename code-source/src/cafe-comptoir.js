// Briko-ride café, le comptoir (11.39, demande de Patrick le 2026-12-21) : le réseau social du café.
//   - fil des sorties (les miennes, celles des copains et des cyclistes que je suis) avec tracé et chiffres ;
//   - bravos 👏, commentaires, abonnements, photos ajoutées à sa sortie ;
//   - sujets créés par l'administrateur (Patrick), auxquels tout le monde répond ;
//   - partager une sortie en image (Instagram, TikTok, Facebook, WhatsApp…) et lien vers la page Facebook.
// Serveur ≥ 1.11.0 (cafe_social.py).
import { drapeauEl, paysDe } from './drapeaux.js';
import { jeton } from './compte.js';
import { api, serveur } from './cafe-api.js';
import { boutonDictee } from './dictee.js';

let X = null;          // outils de cafe.js : h, feuille, fermerFeuille, toast, quand, fmt, hm, menuSignaler, redessiner
let CPT = null;        // dernière réponse /comptoir
let chargeT = 0, enCours = false;

export function initComptoir(outils) { X = outils; }
export const comptoirCache = () => CPT;
const nom = (p) => [drapeauEl(paysDe(p)), p];
export const urlPhoto = (n) => serveur() + '/api/cafe/photo/' + encodeURIComponent(n);

export async function chargerComptoir() {
  if (enCours) return CPT;
  enCours = true;
  try { CPT = await api('/comptoir'); } finally { enCours = false; }
  return CPT;
}

// ---------------- la vue ----------------
export function vueComptoir() {
  const { h } = X;
  const out = [];
  if (!CPT) {
    clearTimeout(chargeT);
    chargeT = setTimeout(async () => { try { await chargerComptoir(); X.redessiner(); } catch (e) { CPT = { posts: [], erreur: e.status === 404 ? 'maj' : e.message }; X.redessiner(); } }, 0);
    return [h('div', { class: 'card' }, h('div', { class: 'empty' }, h('span', { class: 'big' }, '☕'), 'On sert le comptoir…'))];
  }
  if (CPT.erreur) return [h('div', { class: 'card' }, h('div', { class: 'empty' }, h('span', { class: 'big' }, '🔌'),
    CPT.erreur === 'maj' ? 'Le serveur BRIKO-RIDE doit être mis à jour (1.11) pour ouvrir le comptoir.' : 'Le comptoir ne répond pas : ' + CPT.erreur))];
  const cherche = h('input', { maxlength: 20, placeholder: 'Pseudo d\'un cycliste à suivre' });
  out.push(h('div', { class: 'card' }, h('h2', {}, '🗞️ Le comptoir'),
    h('p', { class: 'mute small', style: 'margin:0 0 10px' }, 'Les sorties de vos copains et des cyclistes que vous suivez, et les sujets de l\'équipe BRIKO-RIDE.'),
    h('div', { class: 'row' }, cherche, h('button', { class: 'main', onclick: () => cherche.value.trim() && ficheProfil(cherche.value.trim()) }, 'Voir')),
    CPT.admin ? h('button', { class: 'main ride', style: 'margin-top:10px', onclick: () => editeur(null) }, '✏️ Nouveau sujet') : null,
    CPT.facebook ? h('a', { class: 'fb', href: CPT.facebook, target: '_blank', rel: 'noopener' }, '👍 Suivez BRIKO-RIDE ULTRA sur Facebook') : null));
  if (!CPT.posts.length) out.push(h('div', { class: 'card' }, h('div', { class: 'empty' }, h('span', { class: 'big' }, '🚴'),
    'Rien au comptoir pour l\'instant. Vos sorties terminées y apparaissent toutes seules, et celles de vos copains aussi.')));
  for (const p of CPT.posts) out.push(cartePost(p, false));
  if (CPT.posts.length && !CPT.fin) out.push(h('button', { class: 'ghost ride', onclick: async (e) => {
    e.target.disabled = true;
    try { const r = await api('/comptoir?avant=' + CPT.posts[CPT.posts.length - 1].id); CPT.posts.push(...r.posts); CPT.fin = r.fin; X.redessiner(); }
    catch (x) { X.toast(x.message); e.target.disabled = false; }
  } }, 'Voir plus ancien'));
  return out;
}

function cartePost(p, complet) {
  const { h, quand, fmt, hm } = X;
  const kids = [];
  kids.push(h('div', { class: 'phead' },
    h('div', { class: 'av' }, (p.de || '?').charAt(0).toUpperCase()),
    h('div', { class: 'who', onclick: () => ficheProfil(p.de) }, h('b', {}, nom(p.de)), h('span', {}, (p.genre === 'sujet' ? 'Sujet · ' : '') + quand(p.quand))),
    p.epingle ? h('span', { class: 'epingle', title: 'épinglé' }, '📌') : null,
    h('button', { class: 'ghost plus', 'aria-label': 'Plus', onclick: () => menuPost(p) }, '⋯')));
  if (p.genre === 'sujet') kids.push(h('div', { class: 'ptitre' }, p.titre));
  if (p.sortie) {
    const s = p.sortie;
    kids.push(h('div', { class: 'ptitre' }, s.parcours || 'Sortie'));
    kids.push(h('div', { class: 'tiles' },
      h('div', { class: 'tile w' }, h('em', {}, '🚴'), h('b', {}, fmt(s.km, 1)), h('span', {}, 'km')),
      h('div', { class: 'tile v' }, h('em', {}, '⛰️'), h('b', {}, s.dplus ? fmt(s.dplus) : '–'), h('span', {}, 'm D+')),
      h('div', { class: 'tile t' }, h('em', {}, '⏱️'), h('b', {}, s.duree ? hm(s.duree) : '–'), h('span', {}, 'durée')),
      h('div', { class: 'tile c' }, h('em', {}, '⚡'), h('b', {}, s.watts ? fmt(s.watts) : '–'), h('span', {}, 'watts'))));
    if (p.trace?.length > 1) kids.push(miniCarte(p.trace, s.km));
  }
  if (p.texte) kids.push(h('p', { class: 'ptexte' }, p.texte));
  if (p.photos?.length) kids.push(h('div', { class: 'photos n' + Math.min(p.photos.length, 3) },
    p.photos.map(n => h('img', { src: urlPhoto(n), loading: 'lazy', alt: 'photo', onclick: () => grandePhoto(n) }))));
  const b = h('button', { class: 'act' + (p.mon_bravo ? ' on' : ''), onclick: async () => {
    try { const r = await api(`/post/${p.id}/bravo`, { methode: 'POST', corps: {} }); p.mon_bravo = r.bravo; p.bravos = r.n; b.classList.toggle('on', r.bravo); b.lastChild.textContent = ' ' + (r.n || ''); }
    catch (e) { X.toast(e.message); }
  } }, '👏', h('span', {}, ' ' + (p.bravos || '')));
  kids.push(h('div', { class: 'acts2' }, b,
    h('button', { class: 'act', onclick: () => fichePost(p.id) }, '💬', h('span', {}, ' ' + (p.n_comm || ''))),
    p.sortie || p.genre === 'sujet' ? h('button', { class: 'act', onclick: () => partager(p) }, '📤 Partager') : null,
    p.moi && p.genre === 'sortie' && !complet ? h('button', { class: 'act', onclick: () => editeur(p) }, '📷 Photos') : null));
  if (p.qui_bravo?.length) kids.push(h('div', { class: 'small mute' }, '👏 ' + p.qui_bravo.join(', ') + (p.bravos > p.qui_bravo.length ? ` et ${p.bravos - p.qui_bravo.length} autres` : '')));
  if (p.comm?.length) kids.push(h('div', { class: 'comms' }, p.comm.map(c => h('div', { class: 'cm' }, h('b', { onclick: () => ficheProfil(c.de) }, nom(c.de)), ' ', c.texte,
    complet ? h('button', { class: 'ghost mini', onclick: () => menuComm(p, c) }, '⋯') : null))));
  if (!complet && p.n_comm > (p.comm?.length || 0)) kids.push(h('button', { class: 'lien', onclick: () => fichePost(p.id) }, `Voir les ${p.n_comm} commentaires`));
  if (!complet) kids.push(h('button', { class: 'lien', onclick: () => fichePost(p.id, true) }, '💬 Écrire un commentaire…'));
  return h('div', { class: 'card post' + (p.genre === 'sujet' ? ' sujet' : '') }, ...kids);
}

// Tracé dessiné à la craie (sans tuiles de carte : rapide, et ça va avec l'ardoise).
function miniCarte(tr, km) {
  const c = X.h('canvas', { class: 'trace' });
  requestAnimationFrame(() => {
    const W = c.clientWidth || 320, H = c.clientHeight || 150, dpr = Math.min(2, devicePixelRatio || 1);
    c.width = W * dpr; c.height = H * dpr;
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    dessinerTrace(g, tr, km, 10, 10, W - 20, H - 20, 3);
  });
  return c;
}
function dessinerTrace(g, tr, km, x0, y0, w, h, ep) {
  const lat0 = tr.reduce((a, p) => a + p[0], 0) / tr.length, kx = Math.cos(lat0 * Math.PI / 180);
  const xs = tr.map(p => p[1] * kx), ys = tr.map(p => -p[0]);
  const mnx = Math.min(...xs), mxx = Math.max(...xs), mny = Math.min(...ys), mxy = Math.max(...ys);
  const sc = Math.min(w / Math.max(1e-6, mxx - mnx), h / Math.max(1e-6, mxy - mny));
  const ox = x0 + (w - (mxx - mnx) * sc) / 2, oy = y0 + (h - (mxy - mny) * sc) / 2;
  const P = (i) => [ox + (xs[i] - mnx) * sc, oy + (ys[i] - mny) * sc];
  g.lineJoin = g.lineCap = 'round';
  const trait = (jusque, couleur, larg) => {
    g.strokeStyle = couleur; g.lineWidth = larg; g.beginPath();
    for (let i = 0; i < tr.length; i++) { if (jusque != null && tr[i][2] > jusque) break; const [x, y] = P(i); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.stroke();
  };
  trait(null, 'rgba(244,239,226,.35)', ep);
  trait(km, '#f6c945', ep * 1.4);
  const [ax, ay] = P(0); g.fillStyle = '#9fd3a8'; g.beginPath(); g.arc(ax, ay, ep * 2, 0, 7); g.fill();
  let k = 0; while (k < tr.length - 1 && tr[k + 1][2] <= km) k++;
  const [bx, by] = P(k); g.fillStyle = '#ff6a4a'; g.beginPath(); g.arc(bx, by, ep * 2.2, 0, 7); g.fill();
}

function grandePhoto(n) {
  X.feuille(X.h('img', { src: urlPhoto(n), style: 'width:100%;border-radius:10px;margin-top:8px' }));
}

// ---------------- une publication en grand, avec tous les commentaires ----------------
async function fichePost(id, ecrire) {
  const { h } = X;
  let r;
  try { r = await api('/post/' + id); } catch (e) { return X.toast(e.message); }
  const p = r.post;
  const inp = h('textarea', { maxlength: 500, rows: 2, placeholder: 'Votre commentaire' });
  const envoyer = async (e) => {
    const t = inp.value.trim(); if (!t) return;
    e.target.disabled = true;
    try { await api(`/post/${id}/commenter`, { methode: 'POST', corps: { texte: t } }); await rafraichirComptoir(); fichePost(id); }
    catch (x) { X.toast(x.message); e.target.disabled = false; }
  };
  X.feuille(cartePost(p, true), h('div', { class: 'write' }, inp, boutonDictee(h, inp, X.toast), h('button', { class: 'main', onclick: envoyer }, 'Envoyer')));
  if (ecrire) setTimeout(() => inp.focus(), 150);
}
async function rafraichirComptoir() { try { await chargerComptoir(); } catch (e) {} X.redessiner(); }

function menuPost(p) {
  const { h } = X;
  const acts = [];
  if (p.peut_modifier) acts.push(h('button', { onclick: () => editeur(p) }, p.genre === 'sujet' ? '✏️ Modifier le sujet' : '✏️ Ajouter un mot ou des photos'));
  if (p.sortie || p.genre === 'sujet') acts.push(h('button', { onclick: () => partager(p) }, '📤 Partager'));
  if (p.peut_modifier) acts.push(h('button', { onclick: async () => {
    if (!confirm('Effacer cette publication ?')) return;
    try { await api(`/post/${p.id}/effacer`, { methode: 'POST', corps: {} }); X.fermerFeuille(); X.toast('Publication effacée'); await rafraichirComptoir(); } catch (e) { X.toast(e.message); }
  } }, '🗑️ Effacer'));
  if (!p.moi) {
    acts.push(h('button', { onclick: () => ficheProfil(p.de) }, '👤 Voir le profil de ' + p.de));
    acts.push(h('button', { onclick: () => signaler(p.de, { post: p.id }, p.titre || p.texte) }, '⚑ Signaler'));
  }
  X.feuille(h('h2', {}, p.titre || (p.sortie ? p.sortie.parcours : 'Publication')), h('div', { class: 'acts' }, ...acts));
}
function menuComm(p, c) {
  const { h } = X;
  const acts = [];
  if (c.peut_effacer) acts.push(h('button', { onclick: async () => {
    try { await api(`/commentaire/${c.id}/effacer`, { methode: 'POST', corps: {} }); X.toast('Commentaire effacé'); await rafraichirComptoir(); fichePost(p.id); } catch (e) { X.toast(e.message); }
  } }, '🗑️ Effacer le commentaire'));
  if (c.de !== X.D().pseudo) acts.push(h('button', { onclick: () => signaler(c.de, { commentaire: c.id }, c.texte) }, '⚑ Signaler'));
  if (!acts.length) return;
  X.feuille(h('h2', {}, 'Commentaire de ' + c.de), h('p', { class: 'mute' }, `« ${c.texte} »`), h('div', { class: 'acts' }, ...acts));
}
function signaler(pseudo, ids, texte) {
  const { h } = X;
  const motif = h('input', { maxlength: 300, placeholder: 'Ce qui ne va pas (facultatif)' });
  X.feuille(h('h2', {}, '⚑ Signaler ' + pseudo), texte ? h('p', { class: 'mute' }, `« ${String(texte).slice(0, 200)} »`) : null, motif,
    h('div', { class: 'acts' }, h('button', { class: 'main', onclick: async () => {
      try { await api('/signaler', { methode: 'POST', corps: { pseudo, motif: motif.value.trim(), ...ids } }); X.toast('Merci, l\'équipe BRIKO-RIDE va regarder.'); X.fermerFeuille(); }
      catch (e) { X.toast(e.message); }
    } }, 'Envoyer le signalement'),
    h('button', { onclick: async () => { if (!confirm(`Bloquer ${pseudo} ? Vous ne verrez plus ses publications.`)) return; await api('/bloquer', { methode: 'POST', corps: { pseudo } }).catch(() => {}); X.fermerFeuille(); await rafraichirComptoir(); } }, '🚫 Bloquer ' + pseudo)));
}

// ---------------- profil d'un cycliste : suivre / ne plus suivre ----------------
async function ficheProfil(pseudo) {
  const { h, fmt } = X;
  let r;
  try { r = await api('/profil/' + encodeURIComponent(pseudo)); } catch (e) { return X.toast(e.status === 404 ? 'Aucun cycliste avec ce pseudo' : e.message); }
  const bouton = r.moi ? null : h('button', { class: r.suivi ? 'ghost ride' : 'main ride', onclick: async () => {
    try { await api('/suivre', { methode: 'POST', corps: { pseudo: r.pseudo, oui: !r.suivi } }); X.toast(r.suivi ? 'Vous ne suivez plus ' + r.pseudo : 'Vous suivez ' + r.pseudo + ' : ses sorties arrivent au comptoir'); await rafraichirComptoir(); ficheProfil(r.pseudo); }
    catch (e) { X.toast(e.message); }
  } }, r.suivi ? '✓ Suivi · ne plus suivre' : '➕ Suivre ' + r.pseudo);
  X.feuille(h('h2', {}, nom(r.pseudo)),
    h('div', { class: 'tiles' },
      h('div', { class: 'tile w' }, h('b', {}, fmt(r.sorties)), h('span', {}, 'sorties')),
      h('div', { class: 'tile v' }, h('b', {}, fmt(r.km)), h('span', {}, 'km')),
      h('div', { class: 'tile c' }, h('b', {}, fmt(r.abonnes)), h('span', {}, 'abonnés')),
      h('div', { class: 'tile t' }, h('b', {}, fmt(r.abonnements)), h('span', {}, 'suit'))),
    r.copain ? h('p', { class: 'small mute' }, '👥 Vous êtes copains : vous voyez déjà ses sorties.') : null,
    bouton, ...r.posts.map(p => cartePost(p, false)),
    !r.posts.length ? h('p', { class: 'mute small' }, r.copain || r.suivi || r.moi ? 'Pas encore de publication.' : 'Suivez ' + r.pseudo + ' pour voir ses sorties.') : null);
}

// ---------------- écrire : sujet (admin) ou mot + photos sur sa sortie ----------------
function editeur(p) {
  const { h } = X;
  const sujet = !p || p.genre === 'sujet';
  const titre = sujet ? h('input', { maxlength: 120, placeholder: 'Titre du sujet', value: p?.titre || '' }) : null;
  const texte = h('textarea', { maxlength: 1500, rows: 5, placeholder: sujet ? 'Votre message (sortie prévue, question, annonce…)' : 'Un mot sur votre sortie (facultatif)' });
  texte.value = p?.texte || '';
  const photos = [...(p?.photos || [])];
  const ep = sujet && CPT?.admin ? h('input', { type: 'checkbox' }) : null;
  if (ep) ep.checked = !!p?.epingle;
  const galerie = h('div', { class: 'photos edit' });
  const dessinerPhotos = () => galerie.replaceChildren(...photos.map((n, i) => h('div', { class: 'ph' }, h('img', { src: urlPhoto(n) }),
    h('button', { class: 'ghost mini', onclick: () => { photos.splice(i, 1); dessinerPhotos(); } }, '✕'))));
  dessinerPhotos();
  const fichier = h('input', { type: 'file', accept: 'image/*', multiple: true, style: 'display:none' });
  const etat = h('div', { class: 'small mute' });
  fichier.addEventListener('change', async () => {
    for (const f of [...fichier.files].slice(0, 6 - photos.length)) {
      etat.textContent = 'Envoi de la photo…';
      try { photos.push(await envoyerPhoto(f)); dessinerPhotos(); etat.textContent = ''; }
      catch (e) { etat.textContent = 'Photo refusée : ' + e.message; }
    }
    fichier.value = '';
  });
  const valider = async (e) => {
    e.target.disabled = true;
    const corps = { texte: texte.value, photos };
    if (titre) corps.titre = titre.value.trim();
    if (ep) corps.epingle = ep.checked;
    try {
      if (p) await api(`/post/${p.id}/modifier`, { methode: 'POST', corps });
      else await api('/publier', { methode: 'POST', corps });
      X.fermerFeuille(); X.toast(p ? 'Publication mise à jour' : 'Sujet publié au comptoir'); await rafraichirComptoir();
    } catch (x) { X.toast(x.message); e.target.disabled = false; }
  };
  X.feuille(h('h2', {}, p ? (sujet ? '✏️ Modifier le sujet' : '📷 Ma sortie : un mot, des photos') : '✏️ Nouveau sujet'),
    titre, h('div', { class: 'write' }, texte, boutonDictee(h, texte, X.toast)), galerie, fichier, etat,
    photos.length < 6 ? h('button', { class: 'ghost ride', onclick: () => fichier.click() }, '📷 Ajouter des photos') : null,
    ep ? h('label', { class: 'small', style: 'display:flex;gap:8px;align-items:center;margin-top:8px' }, ep, '📌 Épingler en haut du comptoir') : null,
    h('button', { class: 'main ride', onclick: valider }, p ? 'Enregistrer' : 'Publier'));
}

// Photo réduite sur le téléphone (1600 px, JPEG) avant l'envoi : rapide même en 4G, et le serveur reste léger.
async function envoyerPhoto(f) {
  const img = await createImageBitmap(f).catch(() => null);
  if (!img) throw new Error('image illisible');
  let q = 0.82, taille = 1600, blob = null;
  for (let essai = 0; essai < 4; essai++) {
    const s = Math.min(1, taille / Math.max(img.width, img.height));
    const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    blob = await new Promise(r => c.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= 650000) break;
    q -= 0.12; taille *= 0.8;
  }
  const r = await fetch(serveur() + '/api/cafe/photo', { method: 'POST', headers: { Authorization: 'Bearer ' + jeton(), 'Content-Type': 'image/jpeg' }, body: blob });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.erreur || 'erreur ' + r.status);
  return j.nom;
}

// ---------------- partager : une belle image de la sortie ----------------
async function imagePartage(p) {
  await Promise.all([document.fonts?.load('80px "Bebas Neue"'), document.fonts?.load('60px "Caveat Brush"')].filter(Boolean)).catch(() => {});
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  // planches de bois verticales
  g.fillStyle = '#7a5030'; g.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 47) {
    g.fillStyle = `rgba(${x % 94 ? '255,220,170,.05' : '0,0,0,.06'})`; g.fillRect(x, 0, 44, H);
    g.fillStyle = 'rgba(25,14,6,.5)'; g.fillRect(x + 44, 0, 2, H);
  }
  // ardoise
  const ard = (x, y, w, h) => { g.fillStyle = '#26332d'; rond(g, x, y, w, h, 26); g.fill(); g.strokeStyle = 'rgba(244,239,226,.35)'; g.lineWidth = 3; g.setLineDash([14, 10]); rond(g, x + 14, y + 14, w - 28, h - 28, 18); g.stroke(); g.setLineDash([]); };
  ard(50, 50, W - 100, H - 100);
  g.textAlign = 'center'; g.fillStyle = '#f6c945'; g.font = '64px "Caveat Brush", cursive';
  g.fillText('☕ Briko-ride café', W / 2, 160);
  let y = 210;
  let photo = null;
  if (p.photos?.length) photo = await new Promise(res => { const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => res(im); im.onerror = () => res(null); im.src = urlPhoto(p.photos[0]); });
  const s = p.sortie;
  g.fillStyle = '#f4efe2'; g.font = '54px "Caveat Brush", cursive';
  g.fillText(s ? `${p.de} · ${s.parcours || 'Sortie'}`.slice(0, 40) : (p.titre || '').slice(0, 40), W / 2, y + 30); y += 70;
  if (photo) {
    const pw = W - 200, ph = 470, sc = Math.max(pw / photo.width, ph / photo.height);
    g.save(); rond(g, 100, y, pw, ph, 18); g.clip();
    g.drawImage(photo, 100 + (pw - photo.width * sc) / 2, y + (ph - photo.height * sc) / 2, photo.width * sc, photo.height * sc); g.restore();
    y += ph + 30;
  } else if (p.trace?.length > 1) {
    dessinerTrace(g, p.trace, s?.km ?? 1e9, 120, y, W - 240, 470, 7); y += 500;
  }
  if (s) {
    g.fillStyle = '#f6c945'; g.font = '200px "Bebas Neue", sans-serif';
    g.fillText(fmtFr(s.km, 1) + ' KM', W / 2, y + 170); y += 210;
    const cases = [['⛰️', s.dplus ? fmtFr(s.dplus) + ' M D+' : '–'], ['⏱️', s.duree ? duree(s.duree) : '–'], ['⚡', s.watts ? s.watts + ' W' : '–']];
    const cw = (W - 240) / 3;
    cases.forEach(([ic, v], i) => {
      const x = 120 + i * cw;
      g.strokeStyle = 'rgba(244,239,226,.45)'; g.lineWidth = 3; rond(g, x + 8, y, cw - 16, 150, 16); g.stroke();
      g.font = '44px sans-serif'; g.fillStyle = '#fff'; g.fillText(ic, x + cw / 2, y + 58);
      g.font = '58px "Bebas Neue", sans-serif'; g.fillStyle = ['#8ec5ff', '#9fd3a8', '#ff8a7a'][i]; g.fillText(v, x + cw / 2, y + 125);
    });
    y += 180;
  } else if (p.texte) {
    g.fillStyle = '#f4efe2'; g.font = '40px sans-serif';
    for (const l of lignes(g, p.texte, W - 240).slice(0, 8)) { g.fillText(l, W / 2, y + 40); y += 54; }
  }
  g.fillStyle = 'rgba(244,239,226,.8)'; g.font = '40px "Bebas Neue", sans-serif';
  g.fillText('BRIKO-RIDE ULTRA · BRIKO-RIDE-ULTRA.COM', W / 2, H - 100);
  return new Promise(r => c.toBlob(r, 'image/jpeg', 0.9));
}
function rond(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
function lignes(g, t, w) { const out = []; for (const par of t.split('\n')) { let l = ''; for (const m of par.split(' ')) { const e = l ? l + ' ' + m : m; if (g.measureText(e).width > w && l) { out.push(l); l = m; } else l = e; } out.push(l); } return out; }
const fmtFr = (v, d = 0) => (+v || 0).toLocaleString('fr-FR', { maximumFractionDigits: d, minimumFractionDigits: d });
const duree = (s) => { const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60; return hh ? `${hh} H ${String(mm).padStart(2, '0')}` : `${mm} MIN`; };

function texteDe(p) {
  const s = p.sortie;
  if (s) return `${p.moi ? 'Ma sortie' : 'La sortie de ' + p.de} sur BRIKO-RIDE ULTRA : ${s.parcours || ''}, ${fmtFr(s.km, 1)} km${s.dplus ? ', ' + fmtFr(s.dplus) + ' m D+' : ''} 🚴 #brikorideultra`;
  return `${p.titre} · Briko-ride café, BRIKO-RIDE ULTRA #brikorideultra`;
}

async function partager(p) {
  const { h } = X;
  const SITE = 'https://briko-ride-ultra.com';
  X.feuille(h('h2', {}, '📤 Partager'), h('div', { class: 'empty' }, 'Préparation de l\'image…'));
  let blob = null;
  try { blob = await imagePartage(p); } catch (e) {}
  const texte = texteDe(p);
  const fichier = blob ? new File([blob], 'briko-ride-ultra.jpg', { type: 'image/jpeg' }) : null;
  const url = blob ? URL.createObjectURL(blob) : null;
  const enregistrer = () => { if (!url) return; const a = document.createElement('a'); a.href = url; a.download = 'briko-ride-ultra.jpg'; document.body.append(a); a.click(); a.remove(); };
  const natif = fichier && navigator.canShare && navigator.canShare({ files: [fichier] });
  const acts = [];
  acts.push(h('button', { class: 'main', onclick: async () => {
    if (natif) { try { await navigator.share({ files: [fichier], text: texte + ' ' + SITE }); } catch (e) {} }
    else enregistrer();   // dans l'appli Android, le téléchargement ouvre le menu Partager du téléphone
  } }, '📤 Partager l\'image (Instagram, TikTok, Facebook, WhatsApp…)'));
  acts.push(h('button', { onclick: () => window.open('https://wa.me/?text=' + encodeURIComponent(texte + ' ' + SITE), '_blank') }, '💬 WhatsApp (texte et lien)'));
  acts.push(h('button', { onclick: () => window.open('https://www.facebook.com/sharer/sharer.php?u=' + encodeURIComponent(SITE), '_blank') }, '👍 Facebook (lien du site)'));
  acts.push(h('button', { onclick: enregistrer }, '💾 Enregistrer l\'image'));
  acts.push(h('button', { onclick: async () => { try { await navigator.clipboard.writeText(texte + ' ' + SITE); X.toast('Texte copié'); } catch (e) { X.toast('Copie impossible ici'); } } }, '📋 Copier le texte'));
  X.feuille(h('h2', {}, '📤 Partager'), url ? h('img', { src: url, class: 'apercu' }) : null,
    h('div', { class: 'acts' }, ...acts),
    h('p', { class: 'small mute' }, 'Instagram et TikTok : enregistrez l\'image, puis publiez-la depuis leur appli (story, publication ou vidéo).'),
    CPT?.facebook ? h('a', { class: 'fb', href: CPT.facebook, target: '_blank', rel: 'noopener' }, '👍 La page Facebook BRIKO-RIDE ULTRA') : null);
}
