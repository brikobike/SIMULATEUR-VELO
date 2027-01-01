// Briko-ride café (11.13, demande de Patrick le 2026-12-19) : l'interface compagnon du téléphone.
// Page à part (cafe.html) : rien de la 3D n'est chargé. Même compte que l'appli (jeton dans localStorage).
//   En direct : la sortie qui roule sur la TV ou le PC du compte (km, watts, cardio) et son fil de messages.
//   Copains   : qui roule, qui a roulé, demandes, encourager, retirer / bloquer / signaler.
//   Parcours  : les parcours du compte, conversion d'un GPX depuis le téléphone.
//   Moi       : pseudo, mes sorties, bloqués, charte, déconnexion, suppression du compte.
import './reseau.js';   // en premier : passe les envois au serveur en PUT
import { jeton, demanderCode, connexion, deconnexion, supprimerCompte } from './compte.js';
import { api, serveur, appareil, NOM_PLATEFORME, estTelephone } from './cafe-api.js';
import { convertirEnLigne, reprendreConversion, conversionEnCours } from './convert.js';
import { enGPX, FORMATS_TRACE } from './trace.js';
import { proposerConvertisseur } from './convertisseur-pc.js';
import { Synchro } from './synchro.js';
import { CafeMap } from './cafe-map.js';
import { boutonDictee } from './dictee.js';
import { carteAlertes, entretenirAlertes } from './cafe-alertes.js';
import { MARQUE, BAN_MAX, BAN_W, BAN_H, pourBanderole, dessineBanderole, encouragements, MARQUE_ROUTE, ROUTE_MAX, pourRoute, apercuRoute } from './banderole.js';
import { drapeauEl, paysDe, monPays, paysChoisi, garderPays, garderAuto, devinerPays, remplirPays } from './drapeaux.js';
import { presence } from './presence.js';
import { initComptoir, vueComptoir, chargerComptoir, comptoirCache } from './cafe-comptoir.js';
import { sosVisible, sosNumero, sosProche, sosAdresse, sosEmail, sosPosition, sosTexte, lienSms, sosEnvoyerEmail } from './sos-commun.js';

const $ = (id) => document.getElementById(id);
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'class') e.className = v;
    else if (k === 'style') e.style.cssText = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
  return e;
}
const nom = (p) => [drapeauEl(paysDe(p)), p];   // 12.92 : pseudo précédé de son drapeau, s'il en a choisi un
const choixPays = () => { const s = h('select', { class: 'pays', 'aria-label': 'Drapeau à côté du pseudo' }); remplirPays(s);
  devinerPays(serveur()).then(oui => { if (oui && s.value === 'auto') remplirPays(s); }); return s; };   // pays de la connexion, si rien n'est choisi
const fmt = (v, d = 0) => (v ?? 0).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d });
const hm = (s) => { s = Math.round(s || 0); const hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60; return hh ? `${hh} h ${String(mm).padStart(2, '0')}` : `${mm} min`; };
function quand(ep) {
  const d = new Date(ep * 1000), now = new Date(), j = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 864e5);
  const hr = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return j === 0 ? `aujourd'hui à ${hr}` : j === 1 ? `hier à ${hr}` : j < 7 ? d.toLocaleDateString('fr-FR', { weekday: 'long' }) + ' à ' + hr : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' });
}
// le Cap Corse intégré porte le nom de son fichier GPX d'origine : on l'affiche « Cap Corse »
const nomP = (n) => n === '1-BMC_2026_start_CP1' ? 'Cap Corse' : n;
const initiale = (p) => (p || '?').trim().charAt(0).toUpperCase();
let toastT = 0;
function toast(m, sec = 3) { document.querySelector('.toast')?.remove(); const e = h('div', { class: 'toast' }, m); document.body.append(e); clearTimeout(toastT); toastT = setTimeout(() => e.remove(), sec * 1000); }
const auto = new URLSearchParams(location.search).has('auto');
// 12.26 : ouvert depuis le menu, le café est dans un cadre par-dessus l'appli (cafe-cadre.js) ; ouvert seul, c'est une page normale
const DANS_APPLI = (() => { try { return window.parent !== window && !!window.parent.__fermerCafe; } catch (e) { return false; } })();
if (DANS_APPLI) try { if (window.parent.Capacitor) window.Capacitor = window.parent.Capacitor; } catch (e) {}   // appli Android : les fonctions du téléphone (SMS, position) ne répondent qu'à la page principale
// ordinateur (Windows, Mac, navigateur) branché sur un grand écran : le café s'ouvre aussi, le bouton ramène au simulateur
const TEL = estTelephone();
const RETOUR = TEL ? '🚲 Rouler sur ce téléphone' : '🚲 Retour au simulateur';
if (!TEL) document.documentElement.classList.add('grand');
// 11.23 (question de Patrick : « comment revenir au menu ? ») : bouton « ← Menu BRIKO-RIDE » toujours visible en haut
$('retour').addEventListener('click', (e) => { e.preventDefault(); allerRouler(); });

// ---------------- état ----------------
let D = null;            // dernière réponse /direct
let vue = 'direct';
let pollT = 0, filT = 0;
let filQui = null, filDernier = 0, filSeance = null;   // fil ouvert : 'moi' ou un pseudo

function allerRouler() {
  try { sessionStorage.setItem('simvelo:resterIci', '1'); } catch (e) {}
  if (DANS_APPLI) { window.parent.__fermerCafe(); return; }   // le menu est resté derrière : Bluetooth toujours connecté
  location.href = 'index.html?nocafe=1';
}

// ---------------- connexion ----------------
function ecranConnexion() {
  $('nav').hidden = true; $('me').hidden = true; $('points').hidden = true;
  const mail = h('input', { type: 'email', placeholder: 'votre@adresse.fr', autocomplete: 'email' });
  const code = h('input', { inputmode: 'numeric', maxlength: 6, placeholder: 'Code à 6 chiffres', autocomplete: 'one-time-code' });
  const err = h('div', { class: 'err' });
  const ligneCode = h('div', { hidden: true }, h('p', { class: 'mute small' }, 'Code envoyé : regardez vos e-mails (et les indésirables).'), code,
    h('button', { class: 'main ride', onclick: async (e) => {
      const c = code.value.replace(/\D/g, ''); if (c.length !== 6) { err.textContent = 'Le code a 6 chiffres.'; return; }
      e.target.disabled = true;
      try { await connexion(serveur(), mail.value.trim(), c); try { localStorage.setItem('simvelo:acctMail', mail.value.trim()); } catch (x) {} demarrer(); }
      catch (x) { err.textContent = 'Code refusé : ' + x.message; } finally { e.target.disabled = false; }
    } }, 'Entrer au café'));
  $('main').replaceChildren(
    h('div', { class: 'hero' }, h('div', { class: 'logo' }, '☕'), h('h2', {}, 'Bienvenue au café'),
      h('p', { class: 'mute' }, 'Vos copains, vos parcours et votre sortie en direct, sur le téléphone. Même compte que l\'appli BRIKO-RIDE ULTRA, sans mot de passe.')),
    h('div', { class: 'card' }, h('h2', {}, 'Se connecter'), mail,
      h('button', { class: 'main ride', onclick: async (e) => {
        const m = mail.value.trim(); if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { err.textContent = 'Adresse e-mail invalide.'; return; }
        e.target.disabled = true; err.textContent = '';
        try { await demanderCode(serveur(), m, 'fr'); ligneCode.hidden = false; code.focus(); }
        catch (x) { err.textContent = 'Envoi impossible : ' + x.message; } finally { e.target.disabled = false; }
      } }, 'Recevoir un code par e-mail'), ligneCode, err),
    h('button', { class: 'ghost ride', onclick: allerRouler }, RETOUR));
}

// 12.35 (Patrick : « une petite bulle indiquant que le nom n'est pas disponible, qu'il faut rajouter quelque chose
// derrière ») : pseudo déjà pris → bulle sous la case, curseur placé à la fin du pseudo pour compléter.
function pseudoPris(ps, x) {
  const ancre = ps.closest('.row') || ps; ancre.parentNode?.querySelector('.bullePris')?.remove();
  if (x?.status !== 409 && !/déjà pris/.test(x?.message || '')) return false;
  const n = ps.value.trim();
  const b = h('div', { class: 'bullePris', role: 'alert' }, h('b', {}, `« ${n} » est déjà pris.`), ` Ajoutez quelque chose derrière, par exemple ${n}06 ou ${n}_Nice.`);
  ancre.after(b); ps.classList.add('pris');
  const effacer = () => { b.remove(); ps.classList.remove('pris'); ps.removeEventListener('input', effacer); };
  ps.addEventListener('input', effacer);
  ps.focus(); ps.setSelectionRange(ps.value.length, ps.value.length);
  return true;
}
function ecranPseudo(msg) {
  $('nav').hidden = true; $('points').hidden = true;
  const ps = h('input', { maxlength: 20, placeholder: 'Ex. : Patrick du Cap', value: (() => { try { return localStorage.getItem('simvelo:name') || ''; } catch (e) { return ''; } })() });
  const err = h('div', { class: 'err' }, msg || ''), pays = choixPays();
  $('main').replaceChildren(
    h('div', { class: 'hero' }, h('div', { class: 'logo' }, '👋'), h('h2', {}, 'Votre pseudo au café'),
      h('p', { class: 'mute' }, 'C\'est le seul nom que voient les autres cyclistes (jamais votre e-mail). Vos copains vous retrouvent avec.')),
    h('div', { class: 'card' }, ps, h('label', { class: 'small mute lpays' }, 'Drapeau à côté du pseudo (facultatif)', pays), h('button', { class: 'main ride', onclick: async (e) => {
      e.target.disabled = true;
      try { await api('/pseudo', { methode: 'POST', corps: { pseudo: ps.value.trim(), pays: pays.value } }); garderPays(pays.value); await rafraichir(); montrer('copains'); }
      catch (x) { err.textContent = pseudoPris(ps, x) ? '' : x.message; } finally { e.target.disabled = false; }
    } }, 'C\'est parti'), err),
    charte());
}

const charte = () => h('div', { class: 'card small mute' }, h('h2', { style: 'color:var(--txt)' }, 'La charte du café'),
  '☕ On s\'encourage, on se chambre gentiment, on ne s\'insulte pas. Pas de pub, pas de contenu choquant, pas de harcèlement. ',
  'Un message ou un cycliste gênant ? « Signaler » prévient l\'équipe BRIKO-RIDE, « Bloquer » le fait disparaître pour vous. ',
  'Les messages sont effacés au bout de 30 jours.');

// ---------------- chargement ----------------
// Le café ne répond plus : le dire, au lieu de laisser croire que personne ne roule (les dernières nouvelles restent affichées)
let nouvelles = 0;
function horsLigne(oui) {
  document.getElementById('horsLigne')?.remove(); if (!oui) { nouvelles = Date.now(); return; }
  const hr = nouvelles ? new Date(nouvelles).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '';
  $('main').before(h('div', { id: 'horsLigne', role: 'status', class: 'card small', style: 'margin:10px 12px 0' },
    '📡 Le café ne répond pas' + (hr ? ` : dernières nouvelles à ${hr}` : '') + '. Nouvel essai tout seul dans 15 secondes.'));
}
async function rafraichir() {
  D = await api('/direct?appareil=' + appareil());
  horsLigne(false);
  if (D.pays != null && !paysChoisi()) garderPays(D.pays); else if (D.pays_auto) garderAuto(D.pays_auto);
  if (D.pseudo && D.pays === null && 'pays_auto' in D && paysChoisi()) api('/pays', { methode: 'POST', corps: { pays: monPays() } }).catch(() => {});   // choisi ici avant la connexion au compte
  // D.pays : choisi sur un autre appareil du compte ; D.pays_auto : pays de la connexion (serveur ≥ 1.24)
  $('me').hidden = !D.pseudo; $('me').replaceChildren(...nom(D.pseudo || '').filter(Boolean));
  const live = D.ma_seance && D.ma_seance.en_cours && !D.ma_seance.ici;
  const potes = D.copains.filter(c => c.seance?.en_cours).length;
  $('pLive').hidden = !(live || potes); $('pLive').textContent = live ? '●' : potes;
  $('pDem').hidden = !D.demandes.length; $('pDem').textContent = D.demandes.length;
  $('pCpt').hidden = !D.comptoir || vue === 'comptoir'; $('pCpt').textContent = D.comptoir > 9 ? '9+' : D.comptoir;
  $('csos').hidden = !(TEL && live && sosVisible()); csosPlacer();   // 11.44 : bouton URGENCE quand la sortie roule sur le PC / la TV du compte
  return D;
}
async function boucle() {
  clearTimeout(pollT);
  if (!document.hidden) {
    try {
      await rafraichir();
      if (vue === 'comptoir' && $('sheet').hidden && document.activeElement?.tagName !== 'INPUT') {
        const avant = JSON.stringify(comptoirCache()?.posts?.slice(0, 15));
        await chargerComptoir().catch(() => {});
        if (JSON.stringify(comptoirCache()?.posts?.slice(0, 15)) !== avant) dessiner(true);
      } else if ($('sheet').hidden) dessiner(false);
    }
    catch (e) { if (e.status === 401) return ecranConnexion(); horsLigne(true); }
  }
  pollT = setTimeout(boucle, 15000);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && jeton() && D) { boucle(); if (filQui) lireFil(); } });

const VUES = ['direct', 'comptoir', 'copains', 'parcours', 'moi'];
let glisseT = 0;
function montrer(v, sens) {
  const avant = VUES.indexOf(vue);
  vue = v;
  for (const b of $('nav').querySelectorAll('button')) b.classList.toggle('on', b.dataset.v === v);
  const i = VUES.indexOf(v);
  if (sens == null && avant >= 0 && i >= 0 && avant !== i) sens = i > avant ? 1 : -1;
  const m = $('main');
  m.classList.remove('de-droite', 'de-gauche');
  if (sens) { void m.offsetWidth; m.classList.add(sens > 0 ? 'de-droite' : 'de-gauche'); }
  clearTimeout(glisseT); glisseT = setTimeout(() => m.classList.remove('de-droite', 'de-gauche'), 400);   // 13.30 : sinon l'entrée rejouait à chaque nouvelle, onglet vu vide sur le Samsung
  [...$('points').children].forEach((p, k) => p.classList.toggle('on', k === i));
  if (v === 'comptoir') { $('pCpt').hidden = true; if (comptoirCache()) chargerComptoir().then(() => vue === 'comptoir' && $('sheet').hidden && dessiner(true)).catch(() => {}); }
  dessiner(true);
  if (sens) window.scrollTo({ top: 0 });
}
for (const b of document.querySelectorAll('#nav button')) b.addEventListener('click', () => montrer(b.dataset.v));

// Glisser le doigt à gauche / à droite pour changer d'onglet (téléphone).
{
  let x0 = null, y0 = 0, t0 = 0;
  const ignorer = (t) => t.closest('.cmap, input, textarea, select, .sheet, #csos') || $('nav').hidden;
  document.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 1 || ignorer(e.target)) { x0 = null; return; }
    x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; t0 = Date.now();
  }, { passive: true });
  document.addEventListener('touchend', (e) => {
    if (x0 == null) return;
    const t = e.changedTouches[0], dx = t.clientX - x0, dy = t.clientY - y0;
    x0 = null;
    if (Date.now() - t0 > 800 || Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy)) return;
    if (!$('sheet').hidden) return;
    const i = VUES.indexOf(vue) + (dx < 0 ? 1 : -1);
    if (i < 0 || i >= VUES.length) return;
    try { localStorage.setItem('simvelo:cafeGlisse', '1'); } catch {}
    montrer(VUES[i], dx < 0 ? 1 : -1);
  }, { passive: true });
}
function astuceGlisser() {
  if (!TEL || !('ontouchstart' in window)) return;
  try { if (localStorage.getItem('simvelo:cafeGlisse')) return; localStorage.setItem('simvelo:cafeGlisse', '1'); } catch { return; }
  setTimeout(() => toast('👆 Astuce : glissez le doigt à gauche ou à droite pour changer d\'onglet', 5), 1200);
}

// Couleurs : une teinte par copain, une pastille colorée devant chaque titre.
function teinte(p) { let x = 0; for (const c of p || '') x = (x * 31 + c.charCodeAt(0)) >>> 0; return x % 360; }
function egayer(root) {
  let k = 0;
  for (const t of root.querySelectorAll('.card h2')) {
    const m = t.firstChild?.nodeType === 3 && t.firstChild.data.match(/^(\p{Extended_Pictographic}\uFE0F?)\s*/u);
    if (!m) continue;
    t.firstChild.data = t.firstChild.data.slice(m[0].length);
    t.prepend(h('span', { class: 'puce p' + (k++ % 5 + 1) }, m[1]));
  }
  for (const pal of root.querySelectorAll('.pal')) {
    const av = pal.querySelector('.av'), nom = pal.querySelector('.who b')?.textContent;
    if (av && nom) { const hu = teinte(nom); av.style.background = `linear-gradient(135deg,hsl(${hu} 85% 62%),hsl(${(hu + 35) % 360} 80% 50%))`; }
  }
}

let rendu = '';   // évite de redessiner (et de perdre la saisie) quand rien n'a changé
function dessiner(force) {
  if (!D) return;
  if (!D.pseudo) return ecranPseudo();
  $('nav').hidden = false;
  const cle = vue + JSON.stringify(D);
  if (!force && cle === rendu) return;
  if (!force && document.activeElement?.tagName === 'INPUT' && document.activeElement.closest('#main')) return;   // on écrit : on ne touche à rien
  rendu = cle;
  const f = { direct: vueDirect, comptoir: vueComptoir, copains: vueCopains, parcours: vueParcours, moi: vueMoi }[vue];
  if (vue === 'comptoir') fermerFil();
  $('main').replaceChildren(...f().filter(Boolean));
  egayer($('main'));
  $('points').hidden = false;
}

// ---------------- En direct ----------------
function carteSeance(s, titre) {
  const pct = s.km_total ? Math.min(100, s.km / s.km_total * 100) : 0;
  return h('div', { class: 'card live', 'data-titre': titre, 'data-sig': JSON.stringify([s.km, s.watts, s.kmh, s.fc, s.depuis_min, s.en_cours]) },
    h('span', { class: 'badge' + (s.en_cours ? '' : ' fini') }, s.en_cours ? 'En direct · ' + titre : 'Sortie terminée · ' + titre),
    h('div', { class: 'parcours' }, nomP(s.parcours) || 'Parcours'),
    h('div', { class: 'km' }, h('b', {}, fmt(s.km, 1)), h('span', {}, s.km_total ? `/ ${fmt(s.km_total, 0)} km` : 'km')),
    h('div', { class: 'bar' }, h('div', { style: `width:${pct}%` })),
    h('div', { class: 'tiles' },
      h('div', { class: 'tile w' }, h('em', {}, '⚡'), h('b', {}, s.watts != null ? fmt(s.watts) : '–'), h('span', {}, 'watts')),
      h('div', { class: 'tile v' }, h('em', {}, '💨'), h('b', {}, s.kmh != null ? fmt(s.kmh, 1) : '–'), h('span', {}, 'km/h')),
      h('div', { class: 'tile c' }, h('em', {}, '❤️'), h('b', {}, s.fc ? String(s.fc) : '–'), h('span', {}, 'cardio')),
      h('div', { class: 'tile t' }, h('em', {}, '⏱️'), h('b', {}, hm(s.depuis_min * 60)), h('span', {}, 'en selle'))),
    !s.en_cours ? h('p', { class: 'mute small', style: 'margin:10px 0 0' }, `Dernières nouvelles il y a ${hm(s.il_y_a_s)}.`) : null);
}

// Encouragement écrit sur une banderole de SA route (demande Patrick) : texte court, aperçu avant l'envoi.
// Passe par le fil de la sortie : visible par ses copains, on peut le signaler comme les autres messages.
// 13.05 : ou peint sur la chaussée, comme au Tour de France (sol = true).
const boutonBanderole = (p, inp) => h('div', { class: 'ban2' },
  h('button', { class: 'ghost ride ban', onclick: () => feuilleBanderole(p, inp) }, '📣 Écrire sur une banderole de sa route'),
  h('button', { class: 'ghost ride ban sol', onclick: () => feuilleBanderole(p, inp, true) }, '🖌️ Peindre un mot sur sa route'));
function feuilleBanderole(p, source, sol = false) {
  const court = sol ? pourRoute : pourBanderole, max = sol ? ROUTE_MAX : BAN_MAX;
  const roule = (SV.get(p)?.s || D?.copains.find(c => c.pseudo === p)?.seance)?.en_cours;
  if (!roule) { toast(`${p} ne roule plus en ce moment.`); return; }
  const vue = h('canvas', { width: BAN_W, height: sol ? 560 : BAN_H, class: 'banvue', role: 'img', 'aria-label': sol ? 'Aperçu de la peinture sur la route' : 'Aperçu de la banderole' });
  const inp = h('input', { maxlength: max, placeholder: 'Votre encouragement', enterkeyhint: 'send', value: court(source?.value) || encouragements(p)[0] });
  const reste = h('span', {});
  const maj = () => { const t = court(inp.value) || '…'; if (sol) apercuRoute(vue, t); else dessineBanderole(vue.getContext('2d'), t); reste.textContent = `${inp.value.length} / ${max}`; };
  const go = h('button', { class: 'main ride', onclick: async () => {
    const t = court(inp.value); if (!t || go.disabled) return; go.disabled = true;
    try { await api('/fil/' + encodeURIComponent(p), { methode: 'POST', corps: { texte: (sol ? MARQUE_ROUTE : MARQUE) + t } }); if (source) source.value = ''; fermerFeuille(); toast(sol ? `🖌️ ${p} le verra peint sur sa route` : `📣 ${p} le verra sur une prochaine banderole`, 4); lireSuivis(); }
    catch (e) { toast(e.message); go.disabled = false; }
  } }, `Envoyer à ${p}`);
  inp.addEventListener('input', maj); inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') go.click(); });
  feuille(h('h2', {}, sol ? `🖌️ Un mot peint sur la route de ${p}` : `📣 Une banderole pour ${p}`), vue,
    h('div', { class: 'bans' }, encouragements(p).map(x => h('button', { class: 'ghost', onclick: () => { inp.value = x; maj(); } }, x))),
    h('div', { class: 'write' }, inp, boutonDictee(h, inp, toast)),
    h('p', { class: 'mute small' }, sol ? 'Il apparaît en grand sur la chaussée, un peu plus loin, puis s\'efface après son passage. Votre pseudo n\'est pas écrit : il est donné à la fin de sa sortie, avec votre message. ' : 'Elle apparaît au-dessus ou au bord de sa route, puis disparaît après son passage. Votre pseudo n\'est pas écrit : il est donné à la fin de sa sortie, avec votre message. ', reste), go);
  maj();
}
function blocFil(qui, invite) {
  const box = h('div', { class: 'fil', id: 'fil' }, h('div', { class: 'mute small' }, 'Chargement des messages…'));
  const inp = h('input', { maxlength: 300, placeholder: invite, enterkeyhint: 'send' });
  const envoyer = async () => {
    const t = inp.value.trim(); if (!t) return; inp.disabled = true;
    try { await api('/fil/' + encodeURIComponent(qui), { methode: 'POST', corps: { texte: t } }); inp.value = ''; await lireFil(); }
    catch (e) { toast(e.message); } finally { inp.disabled = false; inp.focus(); }
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') envoyer(); });
  ouvrirFil(qui);
  return h('div', { class: 'card' }, h('h2', {}, '💬 Le fil de la sortie'), box, h('div', { class: 'write' }, inp, boutonDictee(h, inp, toast), h('button', { class: 'main', onclick: envoyer }, 'Envoyer')),
    qui !== 'moi' ? boutonBanderole(qui, inp) : null);
}
// ---------------- carte en direct (11.13 : suivre un copain sur la carte) ----------------
let carte = null, carteQui = null, carteDebut = null;
function blocCarte(qui, s, label) {
  const zone = h('div');
  if (carte && carteQui === qui) zone.append(carte.el);   // même cycliste : on garde la carte (zoom, suivi)
  else {
    carte?.detruire(); carteQui = qui; carteDebut = null;
    carte = new CafeMap(zone); carte.label = label;
  }
  carteMaj(s);
  return h('div', { class: 'card' }, h('h2', {}, '📍 Sur la carte'), zone,
    h('p', { class: 'small mute', style: 'margin:8px 0 0' }, 'Le point avance en direct. Glissez pour regarder ailleurs, 🎯 pour le suivre à nouveau.'));
}
async function carteMaj(s) {
  if (!carte || !s) return;
  carte.update({ km: s.km, km_total: s.km_total, kmh: s.kmh, lat: s.lat, lon: s.lon, age: s.il_y_a_s, en_cours: s.en_cours, label: carte.label });
  // 11.53 : le tracé est relu aussi quand le copain change de parcours pendant la sortie (pas seulement à une nouvelle sortie)
  // et toutes les 30 s tant que la position GPS du copain est loin du tracé reçu (tracé pas encore renvoyé par son appli)
  if (carte.hors() && Date.now() - (carte.relu || 0) > 30000) { carte.relu = Date.now(); carteDebut = null; }
  const cle = s.debut + '|' + s.parcours + '|' + s.km_total;
  if (s.carte && carteDebut !== cle) {
    carteDebut = cle; const qui = carteQui;
    try { const r = await api('/trace/' + encodeURIComponent(qui)); if (carte && carteQui === qui) carte.setTrace(r.trace); } catch (e) { carteDebut = null; }
  }
}
function fermerCarte() { carte?.detruire(); carte = null; carteQui = null; carteDebut = null; }

function ouvrirFil(qui) {
  filDernier = 0; filSeance = null;   // nouvelle boîte de messages : tout redessiner
  filQui = qui; clearTimeout(filT); setTimeout(lireFil, 0);
}
function fermerFil() { filQui = null; clearTimeout(filT); fermerCarte(); }
async function lireFil() {
  clearTimeout(filT); const qui = filQui; if (!qui) return;
  try {
    const r = await api('/fil/' + encodeURIComponent(qui));
    const box = $('fil'); if (!box || qui !== filQui) return;
    if (r.seance && carteQui === qui) carteMaj(r.seance);
    // 11.52 (Patrick : chiffres figés en suivant un copain) : la carte des chiffres se met à jour à chaque lecture du fil
    if (r.seance) {
      const old = (!$('sheet').hidden ? $('sheetIn') : $('main')).querySelector('.card.live');
      const s = r.seance, sig = JSON.stringify([s.km, s.watts, s.kmh, s.fc, s.depuis_min, s.en_cours]);
      if (old && old.dataset.sig !== sig) old.replaceWith(carteSeance(s, old.dataset.titre));
    }
    const msgs = r.messages || [];
    const sig = JSON.stringify(msgs.map(m => m.id)) + (r.seance?.debut || '');
    if (sig !== filSeance) {
      filSeance = sig;
      const bas = box.scrollHeight - box.scrollTop - box.clientHeight < 40;
      box.replaceChildren(...(msgs.length ? msgs.map(m => h('div', { class: 'msg' + (m.moi && qui === 'moi' || m.de === D?.pseudo ? ' moi' : '') },
        h('b', {}, m.de === D?.pseudo ? 'Vous' : nom(m.de), h('time', {}, new Date(m.quand * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))), m.texte,
        m.de !== D?.pseudo ? h('button', { class: 'sig', title: 'Signaler ce message', onclick: () => menuSignaler(m.de, m.id, m.texte) }, '⚑') : null))
        : [h('div', { class: 'mute small' }, qui === 'moi' ? 'Pas encore de message. Ce que vous écrivez ici s\'affiche sur l\'écran où vous roulez, et vos copains le voient.' : 'Pas encore de message : lancez les encouragements !')]));
      if (bas || !filDernier) box.scrollTop = box.scrollHeight;
      filDernier = msgs.length ? msgs[msgs.length - 1].id : 0;
    }
  } catch (e) {}
  filT = setTimeout(lireFil, document.hidden ? 30000 : 5000);
}

function vueDirect() {
  const s = D.ma_seance, out = [];
  if (s && !s.ici) {
    out.push(carteSeance(s, 'sur ' + (NOM_PLATEFORME[s.plateforme] || NOM_PLATEFORME.autre)));
    if (s.lat != null || s.carte) out.push(blocCarte('moi', s, 'Vous'));
    out.push(blocFil('moi', 'Écrire (s\'affiche sur l\'écran où vous roulez)'));
  } else {
    fermerFil();
    out.push(h('div', { class: 'card' }, h('div', { class: 'empty' }, h('span', { class: 'big' }, '📺'),
      h('b', { style: 'color:var(--txt)' }, 'Aucune sortie en cours sur vos autres écrans'),
      h('p', {}, TEL ? 'Lancez une sortie sur la TV ou l\'ordinateur avec le même compte : ce téléphone passe tout seul au café, avec vos compteurs, la carte et les messages des copains.'
        : 'Vous roulez sur cet ordinateur (grand écran, TV branchée…) ? Lancez la sortie ici avec votre compte, et ouvrez le café sur votre téléphone : il suit la sortie tout seul.'))));
    if (!TEL) out.push(h('div', { class: 'card' }, h('h2', {}, '📱 Le café sur votre téléphone'),
      h('p', { class: 'mute small' }, 'Sur le téléphone, ouvrez l\'appli BRIKO-RIDE ULTRA (ou cette adresse dans Chrome / Safari) et connectez-vous avec le même compte. Dès que la sortie démarre sur l\'ordinateur, le téléphone passe au café : compteurs, carte, messages.'),
      h('p', {}, h('b', { style: 'color:var(--cara);user-select:all' }, 'brikobike.github.io/SIMULATEUR-VELO/cafe.html'))));
  }
  out.push(...vueSuivis());
  const enRoute = D.copains.filter(c => c.seance?.en_cours);
  out.push(h('div', { class: 'card' }, h('h2', {}, `🚴 Copains en route (${enRoute.length})`),
    enRoute.length ? h('div', { class: 'pals' }, enRoute.map(ligneCopain)) : h('p', { class: 'mute small' }, 'Personne ne roule en ce moment.')));
  out.push(h('button', { class: 'ghost ride', onclick: allerRouler }, RETOUR));
  return out;
}

// ---------------- Suivre des copains dans la page (11.55, demande Patrick) ----------------
// « sans fenêtre en superposition et pouvoir en suivre plusieurs à la fois » : les copains suivis restent dans l'onglet
// En direct, sur une seule carte (une couleur chacun), avec leurs chiffres (dont D+ et pente), un mot d'encouragement
// et « Rejoindre » si l'on a le même parcours sur cet appareil.
const COUL = ['#ff6a1a', '#3fa7ff', '#2fc46b', '#c25cff', '#ffc61a', '#ff4f8a'];
let suivis = (() => { try { return JSON.parse(localStorage.getItem('simvelo:cafeSuivis') || '[]').filter(x => typeof x === 'string').slice(0, 6); } catch (e) { return []; } })();
const SV = new Map();   // pseudo -> { s: séance, msgs, cle (tracé lu), relu }
let carteS = null, svT = 0;
const estSuivi = (p) => suivis.includes(p);
const couleur = (p) => COUL[Math.max(0, suivis.indexOf(p)) % COUL.length];
function basculerSuivi(p) {
  suivis = estSuivi(p) ? suivis.filter(x => x !== p) : [...suivis, p].slice(-6);
  try { localStorage.setItem('simvelo:cafeSuivis', JSON.stringify(suivis)); } catch (e) {}
  if (!estSuivi(p)) { SV.delete(p); carteS?.retirer(p); }
  for (const q of suivis) carteS?.R.get(q) && (carteS.R.get(q).pos.couleur = couleur(q));
  if (vue !== 'direct') montrer('direct'); else dessiner(true);
  if (estSuivi(p)) document.querySelector('.suivis')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}
const suivisActifs = () => suivis.filter(p => D?.copains.find(c => c.pseudo === p)?.seance);
function vueSuivis() {
  const L = suivisActifs();
  if (!L.length) { carteS?.detruire(); carteS = null; clearTimeout(svT); return []; }
  for (const q of [...SV.keys()]) if (!L.includes(q)) { SV.delete(q); carteS?.retirer(q); }
  const zone = h('div');
  if (carteS) zone.append(carteS.el); else carteS = new CafeMap(zone);
  const out = [h('div', { class: 'card suivis' }, h('h2', {}, L.length > 1 ? `👀 Vous suivez ${L.length} copains` : `👀 Vous suivez ${L[0]}`), zone,
    h('p', { class: 'small mute', style: 'margin:8px 0 0' }, 'Les points avancent en direct. Glissez pour regarder ailleurs, 🎯 pour revenir sur eux.'))];
  for (const p of L) {
    const c = D.copains.find(x => x.pseudo === p), s = SV.get(p)?.s || c.seance;
    out.push(h('div', { 'data-suivi': p }, carteSuivi(p, s), filSuivi(p)));
  }
  clearTimeout(svT); svT = setTimeout(lireSuivis, 0);
  return out;
}
const sigSuivi = (s) => JSON.stringify([s.km, s.watts, s.kmh, s.fc, s.depuis_min, s.en_cours, s.dplus, s.pente, s.parcours]);
function carteSuivi(p, s) {
  const pct = s.km_total ? Math.min(100, s.km / s.km_total * 100) : 0, coul = couleur(p), lib = monParcours(p, s);
  return h('div', { class: 'card live suivi', 'data-sig': sigSuivi(s), style: `border-color:${coul}` },
    h('div', { class: 'shead' }, h('span', { class: 'pastille', style: `background:${coul}` }, initiale(p)), h('b', {}, nom(p)),
      h('span', { class: 'badge' + (s.en_cours ? '' : ' fini') }, s.en_cours ? 'En direct · ' + (NOM_PLATEFORME[s.plateforme] || NOM_PLATEFORME.autre) : 'Sortie terminée'),
      h('button', { class: 'ghost x', title: 'Ne plus suivre', onclick: () => basculerSuivi(p) }, '✕')),
    h('div', { class: 'parcours' }, nomP(s.parcours) || 'Parcours'),
    h('div', { class: 'km' }, h('b', {}, fmt(s.km, 1)), h('span', {}, s.km_total ? `/ ${fmt(s.km_total, 0)} km` : 'km')),
    h('div', { class: 'bar' }, h('div', { style: `width:${pct}%` })),
    h('div', { class: 'tiles six' },
      h('div', { class: 'tile w' }, h('em', {}, '⚡'), h('b', {}, s.watts != null ? fmt(s.watts) : '–'), h('span', {}, 'watts')),
      h('div', { class: 'tile v' }, h('em', {}, '💨'), h('b', {}, s.kmh != null ? fmt(s.kmh, 1) : '–'), h('span', {}, 'km/h')),
      h('div', { class: 'tile c' }, h('em', {}, '❤️'), h('b', {}, s.fc ? String(s.fc) : '–'), h('span', {}, 'cardio')),
      h('div', { class: 'tile t' }, h('em', {}, '⏱️'), h('b', {}, hm(s.depuis_min * 60)), h('span', {}, 'en selle')),
      h('div', { class: 'tile d' }, h('em', {}, '⛰️'), h('b', {}, s.dplus != null ? fmt(s.dplus) + ' m' : '–'), h('span', {}, 'D+ fait')),
      h('div', { class: 'tile p' }, h('em', {}, '📐'), h('b', {}, s.pente != null ? (s.pente > 0 ? '+' : '') + fmt(s.pente, 1) + ' %' : '–'), h('span', {}, 'pente'))),
    s.en_cours && lib ? h('button', { class: 'main rejoindre', onclick: () => rejoindre(p, lib) }, `🚴 Rejoindre ${p}`) : null,
    !s.en_cours ? h('p', { class: 'mute small', style: 'margin:10px 0 0' }, `Dernières nouvelles il y a ${hm(s.il_y_a_s)}.`) : null);
}
function filSuivi(p) {
  const msgs = SV.get(p)?.msgs || [];
  const inp = h('input', { maxlength: 300, placeholder: `Un mot pour ${p} (s'affiche sur son écran)`, enterkeyhint: 'send' });
  const envoyer = async () => {
    const t = inp.value.trim(); if (!t) return; inp.disabled = true;
    try { await api('/fil/' + encodeURIComponent(p), { methode: 'POST', corps: { texte: t } }); inp.value = ''; toast('Envoyé à ' + p); lireSuivis(); }
    catch (e) { toast(e.message); } finally { inp.disabled = false; }
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') envoyer(); });
  return h('div', { class: 'card sfil' },
    h('div', { class: 'smsgs' }, msgs.slice(-3).map(m => h('div', { class: 'msg' + (m.de === D?.pseudo ? ' moi' : '') }, h('b', {}, m.de === D?.pseudo ? 'Vous' : nom(m.de),
      h('time', {}, new Date(m.quand * 1000).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }))), m.texte))),
    h('div', { class: 'write' }, inp, boutonDictee(h, inp, toast), h('button', { class: 'main', onclick: envoyer }, 'Envoyer')),
    boutonBanderole(p, inp));
}
async function lireSuivis() {
  clearTimeout(svT);
  const L = suivisActifs(); if (!L.length || vue !== 'direct' || !carteS) return;
  await Promise.all(L.map(async (p) => {
    try {
      const r = await api('/fil/' + encodeURIComponent(p)), s = r.seance; if (!s || !estSuivi(p)) return;
      const e = SV.get(p) || {}; SV.set(p, e);
      const msgSig = JSON.stringify((r.messages || []).map(m => m.id)), neufMsg = e.msgSig !== msgSig;
      e.s = s; e.msgs = r.messages || []; e.msgSig = msgSig;
      carteS.update({ km: s.km, km_total: s.km_total, kmh: s.kmh, lat: s.lat, lon: s.lon, age: s.il_y_a_s, en_cours: s.en_cours, label: p, couleur: couleur(p) }, p);
      // tracé : relu à une nouvelle sortie, un autre parcours, ou toutes les 30 s s'il ne colle pas à sa position (11.53)
      const cle = s.debut + '|' + s.parcours + '|' + s.km_total;
      if (s.carte && (e.cle !== cle || (carteS.hors(p) && Date.now() - (e.relu || 0) > 30000))) {
        e.cle = cle; e.relu = Date.now();
        api('/trace/' + encodeURIComponent(p)).then(t => carteS && estSuivi(p) && carteS.setTrace(t.trace, p)).catch(() => { e.cle = null; });
      }
      const bloc = document.querySelector(`[data-suivi="${CSS.escape(p)}"]`); if (!bloc) return;
      const old = bloc.querySelector('.card.live');
      if (old && old.dataset.sig !== sigSuivi(s)) old.replaceWith(carteSuivi(p, s));
      if (neufMsg && !bloc.contains(document.activeElement)) bloc.querySelector('.sfil')?.replaceWith(filSuivi(p));
    } catch (e) {}
  }));
  svT = setTimeout(lireSuivis, document.hidden ? 30000 : 5000);
}
// « Rejoindre » (11.55) : seulement si ce parcours est dans « Mes parcours » de cet appareil (choix Patrick, pas de prêt).
// Reconnu par sa longueur et son point de départ (tracé envoyé par son appli), sinon par son nom.
let BIB = null;
function lireBiblio() {
  try {
    const r = indexedDB.open('simvelo', 1);
    r.onupgradeneeded = () => { r.transaction.abort(); };
    r.onsuccess = () => {
      const db = r.result; if (!db.objectStoreNames.contains('packs')) { BIB = []; return; }
      const q = db.transaction('packs').objectStore('packs').get('libindex');
      q.onsuccess = () => { BIB = (q.result || []).filter(e => e.kind === 'pack'); if (vue === 'direct' && suivisActifs().length) dessiner(true); };
      q.onerror = () => { BIB = []; };
    };
    r.onerror = () => { BIB = []; };
  } catch (e) { BIB = []; }
}
lireBiblio();
function monParcours(p, s) {
  if (!BIB || !s?.parcours) return null;
  const r = carteS?.R.get(p), t0 = r?.trace && !r.horsTrace ? r.trace[0] : null;
  const proche = (a, b) => a && b && Math.abs(a[0] - b[0]) < 0.003 && Math.abs(a[1] - b[1]) < 0.004;
  const km = (e) => !s.km_total || !e.km || Math.abs(e.km - s.km_total) < Math.max(0.5, s.km_total * 0.02);
  const e = (t0 && BIB.find(e => e.p0 && proche(e.p0, t0) && km(e))) || BIB.find(e => (e.nom0 || e.name) === s.parcours && km(e));
  if (e) return e.id;
  if (s.parcours === 'Nouvel An 2027 · Cap Corse' && Date.now() < Date.UTC(2027, 1, 1)) return 'nouvelan';   // 13.60, intégré aussi
  // Cap Corse intégré à l'appli (tout le monde l'a)
  if ((/corse/i.test(s.parcours) || s.parcours === '1-BMC_2026_start_CP1') && s.km_total > 150) return 'corse';
  return null;
}
async function rejoindre(p, lib) {
  try { localStorage.setItem('simvelo:rejoindre', JSON.stringify({ pseudo: p, lib, t: Date.now() })); } catch (e) {}
  const envoi = api('/fil/' + encodeURIComponent(p), { methode: 'POST', corps: { texte: `🚴 ${D?.pseudo || 'Un copain'} vous rejoint !` } }).catch(() => {});
  await Promise.race([envoi, new Promise(ok => setTimeout(ok, 1500))]);   // fermer le café tout de suite annulerait l'envoi
  allerRouler();
}

// ---------------- Copains ----------------
function etatCopain(c) {
  const s = c.seance;
  if (s?.en_cours) return h('span', { class: 'r' }, `● roule · ${nomP(s.parcours) || ''} · km ${fmt(s.km, 1)}${s.watts != null ? ' · ' + fmt(s.watts) + ' W' : ''}`);
  const d = c.derniere;
  if (d) return h('span', {}, `a roulé ${quand(d.quand)} · ${d.parcours || ''} · ${fmt(d.km, 1)} km${d.duree ? ' en ' + hm(d.duree) : ''}`);
  return h('span', {}, 'pas encore de sortie');
}
function ligneCopain(c) {
  const on = !!c.seance?.en_cours;
  return h('div', { class: 'pal' }, h('div', { class: 'av' + (on ? ' on' : '') }, initiale(c.pseudo)),
    h('div', { class: 'who', onclick: () => ficheCopain(c.pseudo) }, h('b', {}, nom(c.pseudo)), etatCopain(c)),
    on ? h('button', { class: estSuivi(c.pseudo) ? 'ghost' : 'live', onclick: () => basculerSuivi(c.pseudo) }, estSuivi(c.pseudo) ? '✓ Suivi' : '📍 Suivre')
      : c.seance ? h('button', { onclick: () => ficheCopain(c.pseudo) }, 'Fil') : h('button', { class: 'ghost', onclick: () => menuCopain(c.pseudo), 'aria-label': 'Plus' }, '⋯'));
}
function vueCopains() {
  const add = h('input', { maxlength: 20, placeholder: 'Pseudo de votre copain' }), err = h('div', { class: 'err' });
  const ajouter = async (e) => {
    const p = add.value.trim(); if (!p) return; e && (e.target.disabled = true);
    try { const r = await api('/copains', { methode: 'POST', corps: { pseudo: p } }); toast(r.etat === 'ami' ? `${p} est maintenant votre copain !` : `Demande envoyée à ${p}`); add.value = ''; await rafraichir(); dessiner(true); }
    catch (x) { err.textContent = x.message; } finally { e && (e.target.disabled = false); }
  };
  add.addEventListener('keydown', (e) => { if (e.key === 'Enter') ajouter(); });
  const out = [h('div', { class: 'card' }, h('h2', {}, '➕ Ajouter un copain'), h('div', { class: 'row' }, add, h('button', { class: 'main', onclick: ajouter }, 'Ajouter')), err,
    h('p', { class: 'mute small', style: 'margin:8px 0 0' }, `Donnez-lui votre pseudo : `, h('b', { style: 'color:var(--cara)' }, D.pseudo), '.'))];
  if (D.demandes.length) out.push(h('div', { class: 'card' }, h('h2', {}, '📨 Ils veulent rouler avec vous'),
    h('div', { class: 'pals' }, D.demandes.map(p => h('div', { class: 'pal' }, h('div', { class: 'av' }, initiale(p)), h('div', { class: 'who' }, h('b', {}, nom(p))),
      h('button', { class: 'main', onclick: async () => { await api('/copains', { methode: 'POST', corps: { pseudo: p } }).catch(e => toast(e.message)); await rafraichir(); dessiner(true); } }, 'Accepter'),
      h('button', { class: 'ghost', onclick: async () => { await api('/copains/retirer', { methode: 'POST', corps: { pseudo: p } }).catch(() => {}); await rafraichir(); dessiner(true); } }, 'Non'))))));
  out.push(h('div', { class: 'card' }, h('h2', {}, `👥 Mes copains (${D.copains.length})`),
    D.copains.length ? h('div', { class: 'pals' }, D.copains.map(ligneCopain)) : h('div', { class: 'empty' }, h('span', { class: 'big' }, '🤝'), 'Ajoutez vos copains avec leur pseudo : vous verrez quand ils roulent, et vous pourrez les encourager pendant leur sortie.')));
  out.push(carteAlertes(h, api, toast));   // 12.76 : alertes « un copain part rouler »
  if (D.envoyees.length) out.push(h('div', { class: 'card' }, h('h3', { style: 'margin-top:0' }, 'Demandes en attente'),
    h('div', { class: 'pals' }, D.envoyees.map(p => h('div', { class: 'pal' }, h('div', { class: 'av', style: 'opacity:.5' }, initiale(p)), h('div', { class: 'who' }, h('b', {}, nom(p)), h('span', {}, 'attend sa réponse')),
      h('button', { class: 'ghost', onclick: async () => { await api('/copains/retirer', { methode: 'POST', corps: { pseudo: p } }).catch(() => {}); await rafraichir(); dessiner(true); } }, 'Annuler'))))));
  return out;
}

function feuille(...kids) { $('sheetIn').replaceChildren(h('button', { class: 'close', onclick: fermerFeuille, 'aria-label': 'Fermer' }, '✕'), ...kids.flat().filter(Boolean)); egayer($('sheetIn')); $('sheet').hidden = false; }
function fermerFeuille() { $('sheet').hidden = true; $('sheetIn').replaceChildren(); if (vue === 'direct' && D?.ma_seance && !D.ma_seance.ici) { ouvrirFil('moi'); dessiner(true); } else fermerFil(); }
$('sheet').addEventListener('click', (e) => { if (e.target === $('sheet')) fermerFeuille(); });

function ficheCopain(pseudo) {
  const c = D.copains.find(x => x.pseudo === pseudo); if (!c) return;
  const kids = [h('h2', { style: 'margin:4px 0 10px' }, nom(c.pseudo))];
  if (c.seance) { kids.push(carteSeance(c.seance, 'sur ' + (NOM_PLATEFORME[c.seance.plateforme] || NOM_PLATEFORME.autre))); if (c.seance.lat != null || c.seance.carte) kids.push(blocCarte(c.pseudo, c.seance, c.pseudo)); kids.push(blocFil(c.pseudo, 'Un mot d\'encouragement (il s\'affiche sur son écran)')); }
  else kids.push(h('p', { class: 'mute' }, c.derniere ? `Dernière sortie ${quand(c.derniere.quand)} : ${c.derniere.parcours || ''}, ${fmt(c.derniere.km, 1)} km${c.derniere.dplus ? ', ' + fmt(c.derniere.dplus) + ' m D+' : ''}${c.derniere.duree ? ' en ' + hm(c.derniere.duree) : ''}${c.derniere.watts ? ', ' + c.derniere.watts + ' W de moyenne' : ''}.` : 'Pas encore de sortie.'));
  kids.push(h('button', { class: 'ghost ride', onclick: () => menuCopain(c.pseudo) }, '⋯ Retirer, bloquer ou signaler'));
  feuille(...kids);
}
function menuCopain(p) {
  feuille(h('h2', {}, p), h('div', { class: 'acts' },
    h('button', { onclick: async () => { if (!confirm(`Retirer ${p} de vos copains ?`)) return; await api('/copains/retirer', { methode: 'POST', corps: { pseudo: p } }).catch(() => {}); fermerFeuille(); await rafraichir(); dessiner(true); } }, 'Retirer de mes copains'),
    h('button', { onclick: async () => { if (!confirm(`Bloquer ${p} ? Vous ne vous verrez plus et il ne pourra plus vous écrire.`)) return; await api('/bloquer', { methode: 'POST', corps: { pseudo: p } }).catch(e => toast(e.message)); fermerFeuille(); toast(`${p} est bloqué`); await rafraichir(); dessiner(true); } }, '🚫 Bloquer'),
    h('button', { onclick: () => menuSignaler(p) }, '⚑ Signaler à l\'équipe BRIKO-RIDE')));
}
function menuSignaler(p, mid, texte) {
  const motif = h('input', { maxlength: 300, placeholder: 'Ce qui ne va pas (facultatif)' });
  feuille(h('h2', {}, '⚑ Signaler ' + p), texte ? h('p', { class: 'mute' }, `« ${texte} »`) : null, motif,
    h('div', { class: 'acts' }, h('button', { class: 'main', onclick: async () => {
      try { await api('/signaler', { methode: 'POST', corps: { pseudo: p, message: mid || null, motif: motif.value.trim() } }); toast('Merci, l\'équipe BRIKO-RIDE va regarder.'); fermerFeuille(); }
      catch (e) { toast(e.message); }
    } }, 'Envoyer le signalement'),
    h('button', { onclick: async () => { if (!confirm(`Bloquer aussi ${p} ?`)) return; await api('/bloquer', { methode: 'POST', corps: { pseudo: p } }).catch(() => {}); fermerFeuille(); await rafraichir(); dessiner(true); } }, '🚫 Bloquer aussi')));
}

// ---------------- Parcours ----------------
let parcoursCache = null, convMsg = '', convPct = -1, convTropLong = null;
function vueParcours() {
  fermerFil();
  const file = h('input', { type: 'file', accept: FORMATS_TRACE, hidden: true, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) convertir(f); } });
  const conv = h('div', { class: 'card' }, h('h2', {}, '☁️ Convertir une sortie'),
    h('p', { class: 'mute small' }, 'Choisissez un fichier sur le téléphone : GPX, ou fichier .fit / .tcx de votre compteur (Garmin, Wahoo, COROS, Hammerhead) : le serveur prépare le décor réel, et le parcours arrive sur votre compte, donc sur la TV et le PC.'),
    file, h('button', { class: 'main ride', onclick: () => file.click() }, 'Choisir un fichier'),
    convPct >= 0 ? h('div', { class: 'prog' }, h('div', { class: 'bar' }, h('div', { style: `width:${convPct}%` })), h('div', { class: 'small mute', id: 'convTxt' }, convMsg)) : (convMsg ? h('p', { class: 'small' }, convMsg) : null),
    convTropLong && convPct < 0 ? h('div', { class: 'acts' }, proposerConvertisseur(convTropLong.km, undefined, 'main')[1]) : null);
  const plist = h('div', { class: 'list', id: 'plist' }, h('div', { class: 'mute small' }, 'Chargement…'));
  const liste = h('div', { class: 'card' }, h('h2', {}, '🗺️ Mes parcours sur le compte'), plist);
  chargerParcours(plist);
  return [conv, liste];
}
// 11.26 : la liste est remplie dans SON élément. Avant, elle cherchait #plist dans la page : avec la liste déjà en
// mémoire, le remplissage passait avant l'affichage de la vue (rien trouvé) et « Chargement… » restait
// (Patrick : « les parcours apparaissent puis disparaissent », à chaque rafraîchissement du café).
let parcoursEnCours = null;
// nom choisi avec ✏️ dans Mes parcours (11.63) : gardé sur le compte, ou lu sur l'appareil pour un parcours en tronçons
function nomParcours(p) {
  const n = parcoursCache?.donnees?.['nom:' + p.h]?.v; if (n) return n;
  try {
    const m = JSON.parse(localStorage.getItem('simvelo:libh') || '{}'), e = (BIB || []).find(x => x.serie && x.nomT && m[x.id]?.h === p.h);
    if (e) return `${e.serie.nom} · ${e.serie.n}/${e.serie.total}`;
  } catch (e) {}
  return (p.nom || 'parcours').replace(/\.simvelo$/i, '');
}
async function chargerParcours(l) {
  try {
    if (!parcoursCache) parcoursCache = await (parcoursEnCours ??= new Synchro(serveur(), jeton()).etat().finally(() => { parcoursEnCours = null; }));
  } catch (e) { l.replaceChildren(h('div', { class: 'err' }, 'Liste indisponible : ' + e.message)); return; }
  const P = parcoursCache.parcours || [];
  l.replaceChildren(...(P.length ? P.map(p => h('div', { class: 'it' }, h('span', { style: 'font-size:22px' }, '🏔️'),
    h('div', {}, h('b', {}, nomParcours(p)), h('span', { class: 'small mute' }, `ajouté ${quand(p.ajoute || 0)} · ${fmt((p.octets || 0) / 1048576, 1)} Mo`))))
    : [h('div', { class: 'mute small' }, 'Aucun parcours sur le compte pour l\'instant.')]),
    h('p', { class: 'small mute', style: 'margin:10px 0 0' }, `Place utilisée : ${fmt((parcoursCache.place?.utilise || 0) / 1048576, 0)} Mo sur ${fmt((parcoursCache.place?.maxi || 0) / 1048576, 0)} Mo. Pour rouler : ouvrez l'appli sur la TV ou le PC, le parcours y est (Mes parcours).`));
}
let convCtl = null;
function convEtat(e) {
  convPct = Math.round((e.avancement || 0) * 100);
  convMsg = e.etat === 'envoi' ? 'Envoi du fichier…' : e.etat === 'attente' ? (e.place === 1 ? 'Démarrage dans moins d\'une minute…' : `En file d'attente${e.place ? ' : place ' + e.place : ''}`) + (e.estimation_min ? ` (conversion d'environ ${Math.max(1, Math.round(e.estimation_min))} min)` : '')
    : e.etat === 'encours' ? `Préparation du décor : ${convPct} %` : e.etat === 'telechargement' ? 'Presque fini…' : e.etat === 'fini' ? 'Prêt !' : (e.texte || '');
  const t = $('convTxt'); if (t && vue === 'parcours') { t.textContent = convMsg; t.previousSibling.firstChild.style.width = convPct + '%'; }
}
async function convertir(f, reprise = false) {
  convCtl?.abort(); convCtl = new AbortController(); convTropLong = null;
  convEtat({ etat: 'envoi' }); if (vue === 'parcours') dessiner(true);
  try {
    const packs = reprise ? await reprendreConversion({ onEtat: convEtat, signal: convCtl.signal }) : await convertirEnLigne(await enGPX(await f.arrayBuffer(), f.name).then((g) => new File([g.texte], g.nom, { type: 'application/gpx+xml' })), { serveur: serveur(), onEtat: convEtat, signal: convCtl.signal });
    convPct = -1; convMsg = packs && packs.length > 1 ? `✅ Prêt : ${packs.length} tronçons sont sur votre compte.` : '✅ Prêt : le parcours est sur votre compte. Il apparaît sur la TV et le PC à la prochaine ouverture de l\'appli.';
    parcoursCache = null; toast('Parcours prêt !');
  } catch (e) { convPct = -1; if (e.surPC) { convTropLong = e; convMsg = proposerConvertisseur(e.km)[0]; } else convMsg = 'Conversion impossible : ' + e.message; }
  if (vue === 'parcours') dessiner(true);
}

// ---------------- Moi ----------------
function vueMoi() {
  fermerFil();
  const ps = h('input', { maxlength: 20, value: D.pseudo }), err = h('div', { class: 'err' }), pays = choixPays();
  pays.addEventListener('change', async () => {
    garderPays(pays.value);
    try { await api('/pays', { methode: 'POST', corps: { pays: pays.value } }); toast(pays.value ? 'Drapeau changé' : 'Drapeau retiré'); await rafraichir(); if (pays.value === 'auto') remplirPays(pays); }
    catch (e) { toast(e.status === 404 ? 'Drapeau gardé sur cet appareil. Il s\'affichera au café après la mise à jour du serveur.' : e.message, 5); }
  });
  let mail = ''; try { mail = localStorage.getItem('simvelo:acctMail') || ''; } catch (e) {}
  return [
    h('div', { class: 'card' }, h('h2', {}, '👤 Mon pseudo'), h('div', { class: 'row' }, ps, h('button', { onclick: async () => {
      try { await api('/pseudo', { methode: 'POST', corps: { pseudo: ps.value.trim() } }); toast('Pseudo changé'); await rafraichir(); dessiner(true); } catch (e) { err.textContent = pseudoPris(ps, e) ? '' : e.message; } } }, 'Changer')), err,
      h('label', { class: 'small mute lpays' }, 'Drapeau à côté du pseudo', pays),
      mail ? h('p', { class: 'small mute', style: 'margin:8px 0 0' }, 'Compte : ' + mail + ' (jamais montré aux autres)') : null),
    h('div', { class: 'card' }, h('h2', {}, '📈 Mes dernières sorties'), D.mes_sorties.length ? h('div', { class: 'list' }, D.mes_sorties.map(s => h('div', { class: 'it' }, h('span', { style: 'font-size:22px' }, '🚴'),
      h('div', {}, h('b', {}, s.parcours || 'Sortie'), h('span', { class: 'small mute' }, `${quand(s.quand)} · ${fmt(s.km, 1)} km${s.dplus ? ' · ' + fmt(s.dplus) + ' m D+' : ''}${s.duree ? ' · ' + hm(s.duree) : ''}${s.watts ? ' · ' + s.watts + ' W' : ''}`)))))
      : h('p', { class: 'mute small' }, 'Vos sorties avec le compte connecté apparaîtront ici (et chez vos copains).')),
    D.bloques.length ? h('div', { class: 'card' }, h('h2', {}, '🚫 Cyclistes bloqués'), h('div', { class: 'pals' }, D.bloques.map(p => h('div', { class: 'pal' }, h('div', { class: 'who' }, h('b', {}, p)),
      h('button', { class: 'ghost', onclick: async () => { await api('/debloquer', { methode: 'POST', corps: { pseudo: p } }).catch(() => {}); await rafraichir(); dessiner(true); } }, 'Débloquer'))))) : null,
    comptoirCache()?.facebook ? h('div', { class: 'card' }, h('a', { class: 'fb', href: comptoirCache().facebook, target: '_blank', rel: 'noopener' }, '👍 Suivez BRIKO-RIDE ULTRA sur Facebook')) : null,
    charte(),
    h('div', { class: 'card' }, h('div', { class: 'acts' },
      h('button', { class: 'main', onclick: allerRouler }, RETOUR),
      h('button', { class: 'ghost', onclick: async () => { if (!confirm('Se déconnecter ? Vos parcours restent sur le compte.')) return; await deconnexion(serveur()); try { localStorage.removeItem('simvelo:acctMail'); } catch (e) {} ecranConnexion(); } }, 'Se déconnecter'),
      h('button', { class: 'ghost', style: 'color:var(--bad)', onclick: async () => {
        if (!confirm('Supprimer définitivement votre compte ? Parcours du compte, pseudo, copains et messages seront effacés. Les parcours gardés sur vos appareils restent.')) return;
        try { await supprimerCompte(serveur()); try { localStorage.removeItem('simvelo:acctMail'); } catch (e) {} toast('Compte supprimé'); ecranConnexion(); } catch (e) { toast(e.message); }
      } }, 'Supprimer mon compte'))),
    h('p', { class: 'small mute', style: 'text-align:center;margin:14px 0 4px' }, '© 2026-2027 BRIKO-RIDE ULTRA. Tous droits réservés. · Réalisé par ', h('a', { href: 'https://ohmygrowth.fr/', target: '_blank', rel: 'noopener', style: 'color:inherit' }, 'Oh My Growth')),
  ];
}

// ---------------- URGENCE (11.44) ----------------
// Sur PC pas de SMS : le téléphone, à côté, alerte à sa place. Mêmes réglages que l'onglet Urgence (synchronisés par le compte).
// Appli Android : SMS envoyé tout seul + appel ; navigateur : appel, puis SMS déjà écrit à un appui. E-mail au proche en plus.
// Le fil de la sortie reçoit « 🚨 URGENCE… » : le PC se met en pause et relâche la résistance (≤ 15 s).
const ID = (x) => x;   // textes du café en français
// Déplaçable au doigt comme pendant la sortie (Patrick : « il reste au milieu, on ne peut plus le déplacer ») : place retenue,
// jamais sous l'en-tête ni sur les onglets du bas ; un simple appui ouvre toujours l'alerte.
function csosMettre(x, y) {
  const b = $('csos'), w = b.offsetWidth || 64, H = b.offsetHeight || 64, nav = $('nav').hidden ? innerHeight : $('nav').getBoundingClientRect().top;
  const haut = document.querySelector('header').getBoundingClientRect().bottom + 4;
  b.style.left = Math.max(4, Math.min(innerWidth - w - 4, x)) + 'px';
  b.style.top = Math.max(haut, Math.min(nav - H - 6, y)) + 'px';
  b.style.right = b.style.bottom = 'auto';
}
function csosPlacer() {
  if ($('csos').hidden || $('csos').classList.contains('drag')) return;
  try { const p = JSON.parse(localStorage.getItem('simvelo:csosPos') || 'null'); if (p) csosMettre(p[0] * innerWidth, p[1] * innerHeight); } catch (e) {}
}
{
  const b = $('csos'); let st = null, bouge = false;
  addEventListener('resize', csosPlacer);
  b.addEventListener('pointerdown', (e) => { if (e.button > 0) return; const r = b.getBoundingClientRect(); st = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY }; bouge = false; try { b.setPointerCapture(e.pointerId); } catch (_) {} });
  b.addEventListener('pointermove', (e) => {
    if (!st || (!bouge && Math.hypot(e.clientX - st.x0, e.clientY - st.y0) < 10)) return;
    bouge = true; b.classList.add('drag'); csosMettre(e.clientX - st.dx, e.clientY - st.dy);
  });
  const fin = () => {
    if (st && bouge) { const r = b.getBoundingClientRect(); try { localStorage.setItem('simvelo:csosPos', JSON.stringify([r.left / innerWidth, r.top / innerHeight])); } catch (e) {} }
    b.classList.remove('drag'); st = null;
  };
  b.addEventListener('pointerup', fin); b.addEventListener('pointercancel', fin);
  b.addEventListener('click', (e) => { if (bouge) { e.stopImmediatePropagation(); e.preventDefault(); bouge = false; } }, true);
}
let sosPos = null, sosMailOk = false;
$('csos').addEventListener('click', async () => {
  const n = sosNumero(), kin = sosProche(), adr = sosAdresse();
  $('csosNum').textContent = n; $('csosAdr').hidden = !adr; $('csosAdr').textContent = adr;
  $('csosTxt').textContent = kin ? `Un appui : SMS à votre proche avec l'adresse et la position, puis appel du ${n}.` : `Un appui : appel du ${n}. (Ajoutez un proche dans l'onglet Urgence du menu.)`;
  if (kin) window.Capacitor?.Plugins?.SimVelo?.sosStatus?.().then((st) => { if (st?.smsPossible === false) $('csosTxt').textContent = `Un appui : appel du ${n}, puis SMS déjà écrit à envoyer à votre proche.`; }).catch(() => {});
  $('csosFait').hidden = true; $('csosSms').hidden = true; sosMailOk = false; $('csosP').hidden = false;
  sosPos = await sosPosition();
});
$('csosNon').addEventListener('click', () => { $('csosP').hidden = true; });
$('csosGo').addEventListener('click', async () => {
  api('/fil/moi', { methode: 'POST', corps: { texte: '🚨 URGENCE lancée depuis le téléphone' } }).catch(() => {});   // 11.57 : seulement quand l'alerte part (met la sortie en pause sur le PC), plus à l'ouverture
  const n = sosNumero(), kin = sosProche(), mail = sosEmail(), fait = $('csosFait'), P = window.Capacitor?.Plugins?.SimVelo;
  const texte = sosTexte(ID, sosAdresse(), sosPos);
  fait.hidden = false; fait.textContent = 'Alerte en cours…';
  const mailP = mail && !sosMailOk ? sosEnvoyerEmail(serveur(), { email: mail, adresse: sosAdresse(), pos: sosPos, nom: D?.pseudo || '', langue: 'fr' }).then((ok) => (sosMailOk = ok)) : Promise.resolve(null);
  const finMail = (ok) => { if (ok != null) fait.textContent += ok ? ' ✓ E-mail envoyé au proche.' : ' E-mail non envoyé.'; };
  if (P?.sos) {
    let r = {};
    let sansSms = false;   // version Google Play : SMS déjà écrit, à envoyer d'un appui
    try { const st = await P.sosStatus(); sansSms = !!kin && st.smsPossible === false; if (!((st.sms || st.smsPossible === false) && st.call)) { fait.textContent = st.smsPossible === false ? 'Autorisez Téléphone, l\'appel part juste après.' : 'Autorisez SMS et Téléphone, l\'alerte part juste après.'; await P.sosPrepare(); } } catch (e) {}
    try { r = await P.sos({ num: n, kin, text: texte }); } catch (e) { r = {}; }
    fait.textContent = (kin && !sansSms ? (r.sms ? `✓ SMS envoyé à ${kin}. ` : 'SMS non envoyé (autorisation manquante). ') : '') + (r.call === 'dialer' ? `Appuyez sur le bouton vert pour appeler le ${n}.` : `Appel du ${n}…`) + (sansSms ? ' Ensuite : « SMS à un proche » (message déjà écrit).' : '');
    if (kin && !r.sms) { $('csosSms').href = lienSms(kin, texte); $('csosSms').hidden = false; }
    finMail(await mailP); return;
  }
  if (kin) { $('csosSms').href = lienSms(kin, texte); $('csosSms').hidden = false; }
  fait.textContent = kin ? `Appel du ${n}… Ensuite : « SMS à un proche » (message déjà écrit).` : `Appel du ${n}…`;
  finMail(mail ? await Promise.race([mailP, new Promise((ok) => setTimeout(ok, 2500))]) : null);
  (DANS_APPLI ? window.parent : window).location.href = 'tel:' + n;
});

initComptoir({ h, feuille, fermerFeuille, toast, quand, fmt, hm, D: () => D, redessiner: () => { if (vue === 'comptoir') dessiner(true); } });

// ---------------- démarrage ----------------
async function demarrer() {
  clearTimeout(pollT);
  if (!jeton()) return ecranConnexion();
  try { await rafraichir(); }
  catch (e) {
    if (e.status === 401 || !jeton()) return ecranConnexion();
    $('main').replaceChildren(h('div', { class: 'card' }, h('div', { class: 'empty' }, h('span', { class: 'big' }, '🔌'),
      e.status === 404 ? 'Le serveur BRIKO-RIDE doit être mis à jour (1.10) pour ouvrir le café.' : 'Le café ne répond pas pour le moment. Réessayez dans un instant.')),
      h('button', { class: 'ghost ride', onclick: allerRouler }, RETOUR));
    pollT = setTimeout(demarrer, 15000);   // le café s'ouvre tout seul dès que le serveur répond
    return;
  }
  vue = D.pseudo && !(D.ma_seance && !D.ma_seance.ici) && auto === false && D.demandes.length ? 'copains' : 'direct';
  if (D.pseudo) { montrer(vue); astuceGlisser(); } else ecranPseudo();
  if (auto && D.ma_seance && !D.ma_seance.ici) toast('Vous roulez sur ' + (NOM_PLATEFORME[D.ma_seance.plateforme] || NOM_PLATEFORME.autre) + ' : bienvenue au café ☕', 4);
  if (conversionEnCours()) convertir(null, true);
  pollT = setTimeout(boucle, 15000);
  if (!DANS_APPLI) entretenirAlertes(api);   // dans l'appli, le menu l'a déjà fait
}
if (window.top === window) presence.ouverte(serveur());   // café ouvert seul (téléphone) ; dans l'appli, elle a déjà envoyé le signal
demarrer();
