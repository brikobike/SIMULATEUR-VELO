// 11.86 (Patrick) : première connexion guidée, avant le menu.
//   étape 3, montrée avant les autres : « Avant de rouler », conseils de santé, une seule fois par personne (Patrick, 2026-12-26) ;
//             aussi pour ceux qui ont déjà un compte, retenue avec les réglages du compte (simvelo:secu) ;
//   étape 1 : compte e-mail, seulement la première fois (ni compte sur l'appareil, ni « Continuer sans compte ») ;
//   étape 2 : gros boutons home-trainer / ceinture cardio / manettes Zwift Ride, qui passent au vert une fois connectés ;
//             capteur de cadence, pédales à capteur de puissance et simulateur de pente en plus (12.03, 12.08, 12.80), facultatifs : jamais demandés ;
//             « Suivant » apparaît dès qu'UN appareil est connecté (12.21, retour d'un utilisateur : home-trainer au vert mais pas de
//             ceinture ni de manettes = aucun bouton), ou quand tous sont marqués « Je n'en ai pas ».
// L'étape 2 revient à chaque ouverture de l'appli (le Bluetooth est à reconnecter), une seule fois par session.
// Les connexions passent par les boutons de l'onglet Matériel : mêmes recherches, mêmes messages, un seul code.
import { t } from './i18n.js';

const $ = (id) => document.getElementById(id);
const CLE_SANS = 'simvelo:bvSans', CLE_FAIT = 'simvelo:bvFait', CLE_ETAPE = 'simvelo:bvEtape', CLE_SECU = 'simvelo:secu';
const lire = (s, k) => { try { return s.getItem(k); } catch (e) { return null; } };
const ecrire = (s, k, v) => { try { v == null ? s.removeItem(k) : s.setItem(k, v); } catch (e) {} };
const sansAppareil = () => { try { return JSON.parse(localStorage.getItem(CLE_SANS)) || []; } catch (e) { return []; } };

// liens d'invitation, écran TV, essais automatiques, retour de Strava : on va droit au menu
export function bienvenueUtile(search = location.search, hash = location.hash) {
  const q = new URLSearchParams(search);
  return !['test', 'tv', 'tab', 'tod', 'ami', 'invit', 'nocafe'].some(k => q.has(k)) && !/strava/.test(hash)
    && !lire(localStorage, 'simvelo:rejoindre') && !lire(sessionStorage, CLE_FAIT);
}

// « Avant de rouler » : aussi montré quand on arrive par une invitation, jamais sur une TV ni dans les essais automatiques
export function secuUtile(search = location.search) {
  const q = new URLSearchParams(search);
  return !['test', 'tv', 'tab', 'tod', 'nocafe'].some(k => q.has(k)) && !lire(localStorage, CLE_SECU) && !lire(sessionStorage, CLE_FAIT);
}

export class Bienvenue {
  // appareils : [{ cle, bouton, etat, large?, facultatif?, connecte(), mesure() }] ; compteOk() : connecté ou compte refusé
  constructor({ appareils, compteOk, bluetoothOk }) {
    this.app = appareils; this.compteOk = compteOk; this.bluetoothOk = bluetoothOk; this.etape = 0;
    for (const a of appareils) {
      const c = a.carte = document.querySelector(`#bvDevs [data-dev="${a.cle}"]`);
      a.gros = c.querySelector('.bvbig'); a.txt = c.querySelector('.bvst'); a.non = c.querySelector('.bvnon'); a.plus = c.querySelector('.bvplus');
      a.gros.addEventListener('click', () => { if (a.connecte() || a.occupe) return; if (a.choix) this.choisir(a); else this.chercher(a, a.bouton); });
      a.plus?.addEventListener('click', () => { if (!a.occupe) this.chercher(a, a.large); });
      a.non?.addEventListener('click', () => {
        const l = sansAppareil(), i = l.indexOf(a.cle); if (i < 0) { l.push(a.cle); a.touche = false; } else l.splice(i, 1);
        ecrire(localStorage, CLE_SANS, JSON.stringify(l)); this.maj();
      });
      new MutationObserver(() => this.maj()).observe($(a.etat), { childList: true, characterData: true, subtree: true, attributes: true });
    }
    $('bvSecuOk').addEventListener('click', () => this.secuLue());
    $('bvSuivant').addEventListener('click', () => this.fermer());
    $('bvPasser').addEventListener('click', () => this.fermer());
    setInterval(() => { if (this.etape === 2) this.maj(); }, 1000);
  }
  get ouvert() { return this.etape > 0; }
  get occupe() { return this.app.some(a => a.occupe); }
  chercher(a, bouton) { a.touche = true; $(bouton).click(); }
  // une icône pour plusieurs appareils (Wahoo CLIMB ou Tacx Alpine, 12.80) : petite fenêtre ; chaque choix appuie sur le bouton de Matériel
  choisir(a) {
    const f = $(a.choix); for (const b of f.querySelectorAll('[data-bouton]')) b.classList.toggle('on', $(b.dataset.bouton).classList.contains('on'));
    f.hidden = false; f.querySelector('button').focus({ preventScroll: true });
    f.onkeydown = (e) => { if (e.key === 'Escape') { e.stopPropagation(); f.hidden = true; } };
    f.onclick = (e) => { const b = e.target.closest('button'); if (!b && e.target !== f) return; f.hidden = true; if (b?.dataset.bouton) this.chercher(a, b.dataset.bouton); this.maj(); };
  }
  // conseils de santé d'abord, puis la suite (compte et appareils, ou le menu)
  secu(suite) { this.suite = suite; this.montrer(3); }
  secuLue() {
    if (this.etape !== 3) return;
    ecrire(localStorage, CLE_SECU, '1'); const s = this.suite; this.suite = null;
    if (s) s(); else { this.etape = 0; $('bienvenue').hidden = true; }
  }
  // à l'ouverture de l'appli
  demarrer() {
    const apres = lire(sessionStorage, CLE_ETAPE) === '2'; ecrire(sessionStorage, CLE_ETAPE, null);
    if (!apres && !this.compteOk()) this.montrer(1); else this.appareils();
  }
  // étape 2, sauf si la personne n'a aucun de ces appareils
  appareils() {
    if (this.app.every(a => a.facultatif || sansAppareil().includes(a.cle))) { this.fermer(); return; }
    this.montrer(2);
  }
  montrer(n) {
    this.etape = n; $('bienvenue').dataset.etape = n; $('bienvenue').hidden = false; $('bvCompte').hidden = n !== 1; $('bvAppareils').hidden = n !== 2; $('bvSecu').hidden = n !== 3; $('bienvenue').querySelector('.bvpas').hidden = n === 3;
    for (const p of document.querySelectorAll('#bienvenue .bvpas i')) p.classList.toggle('on', +p.dataset.n === n);
    $('bienvenue').scrollTop = 0; if (n === 2) this.maj();
  }
  // réglages du compte reçus : la page se recharge et reprend à l'étape 2
  retenirEtape2() { ecrire(sessionStorage, CLE_ETAPE, '2'); }
  fermer() { this.etape = 0; $('bienvenue').hidden = true; ecrire(sessionStorage, CLE_FAIT, '1'); }
  get pret() { const s = sansAppareil(); return this.app.every(a => a.facultatif || a.connecte() || s.includes(a.cle)); }
  maj() {
    if (this.etape !== 2) return;
    let sans = sansAppareil(); const bt = this.bluetoothOk(), eu = sans.filter(c => !this.app.find(a => a.cle === c)?.connecte());
    if (eu.length < sans.length) { sans = eu; ecrire(localStorage, CLE_SANS, JSON.stringify(sans)); }   // connecté : il l'a, finalement
    for (const a of this.app) {
      const st = $(a.etat), err = st.classList.contains('err'), on = a.connecte(), non = !on && sans.includes(a.cle);
      a.occupe = !on && !err && /…/.test(st.textContent);
      const etat = on ? 'on' : a.occupe ? 'busy' : non && !(err && a.touche) ? 'non' : err ? 'err' : 'off';
      a.carte.dataset.etat = etat;
      const txt = on ? [t('Connecté'), a.mesure()].filter(Boolean).join(' · ') : etat === 'busy' || etat === 'err' ? st.textContent : non ? t("Je n'en ai pas") : a.attente?.() || t(a.facultatif ? 'Facultatif' : 'Touchez pour connecter');
      if (a.txt.textContent !== txt) a.txt.textContent = txt;
      a.gros.setAttribute('aria-pressed', on);
      if (a.non) { a.non.hidden = on || etat === 'busy'; const nt = t(non ? 'Finalement, j\'en ai' : "Je n'en ai pas"); if (a.non.textContent !== nt) a.non.textContent = nt; }
      if (a.plus) a.plus.hidden = etat !== 'err';
    }
    const pret = this.pret, un = this.app.some(a => a.connecte());
    $('bvSuivant').hidden = !pret && !un; $('bvPasser').hidden = pret || un;
    $('bvBt').hidden = bt; $('bvAide').style.visibility = pret ? 'hidden' : '';
    const titre = t(pret && un ? 'Tout est prêt !' : 'Connectez vos appareils'); if ($('bvTitre').textContent !== titre) $('bvTitre').textContent = titre;
  }
}
