// Urgence, partagé par l'appli qui roule (main.js) et le Briko-ride café (cafe.js) — 11.44, demande de Patrick (2026-12-21) :
//   sur PC / Mac / appli Windows (pas de carte SIM), « Alerter maintenant » ouvre WhatsApp avec le message et la position
//   déjà écrits (il reste à appuyer sur Envoyer), et le serveur envoie tout seul un e-mail au proche (secours, gratuit).
//   Sur téléphone, rien ne change (SMS automatique de l'appli Android, sinon SMS pré-rempli) ; l'e-mail part en plus.
import { jeton } from './compte.js';

const get = (k) => { try { return localStorage.getItem(k) || ''; } catch (e) { return ''; } };
// case « Afficher le bouton SOS » (Contacts d'urgence, réglage du compte) : affiché sauf si elle est décochée
export const sosVisible = () => { try { return JSON.parse(get('simvelo:ui') || '{}').sosBtn !== false; } catch (e) { return true; } };
export const sosNumero = () => get('simvelo:sos').replace(/[^0-9+]/g, '') || '112';
export const sosProche = () => get('simvelo:sosKin').replace(/[^0-9+]/g, '');
export const sosAdresse = () => get('simvelo:sosAddr').trim();
export const sosEmail = () => { const v = get('simvelo:sosMail').trim(); return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : ''; };

// dernière position connue : appli Android (sans question), sinon navigateur seulement si déjà autorisé
export async function sosPosition() {
  try { const P = window.Capacitor?.Plugins?.SimVelo; if (P?.lastLocation) { const r = await P.lastLocation(); if (r && r.lat != null) return r; } } catch (e) {}
  try {
    const st = await navigator.permissions?.query({ name: 'geolocation' });
    if (st?.state !== 'granted') return null;
    return await new Promise((ok) => navigator.geolocation.getCurrentPosition((p) => ok({ lat: p.coords.latitude, lon: p.coords.longitude }), () => ok(null), { maximumAge: 600000, timeout: 4000 }));
  } catch (e) { return null; }
}
export const lienCarte = (pos) => pos ? `https://maps.google.com/?q=${(+pos.lat).toFixed(5)},${(+pos.lon).toFixed(5)}` : '';

export function sosTexte(t, adresse, pos) {
  return t('ALERTE : malaise pendant ma séance de vélo. J\'ai besoin d\'aide.') + (adresse ? ' ' + t('Adresse : {a}', { a: adresse.replace(/\s*\n\s*/g, ', ') }) : '')
    + (pos ? ' ' + t('Position : {u}', { u: lienCarte(pos) }) : '');
}

// numéro au format international sans « + » pour wa.me (06 12 34 56 78 → 33612345678 ; indicatif selon la langue)
// pays d'après la langue du navigateur (fr-BE → Belgique…), sinon d'après la langue de l'appli ; France par défaut
const INDICATIF = { fr: '33', en: '44', de: '49', it: '39', es: '34' };
const PAYS = { FR: '33', BE: '32', CH: '41', LU: '352', MC: '377', DE: '49', AT: '43', IT: '39', ES: '34', GB: '44', IE: '353', NL: '31', PT: '351', CA: '1', US: '1' };
function indicatif(langue) {
  for (const l of navigator.languages || [navigator.language || '']) { const r = /-([A-Z]{2})$/i.exec(l || ''); if (r && PAYS[r[1].toUpperCase()]) return PAYS[r[1].toUpperCase()]; }
  return INDICATIF[langue] || '33';
}
export function numeroIntl(n, langue = 'fr') {
  n = String(n || '').replace(/[^0-9+]/g, '');
  if (n.startsWith('+')) return n.slice(1).replace(/\+/g, '');
  if (n.startsWith('00')) return n.slice(2);
  const ind = indicatif(langue);
  if (ind === '39') return n.startsWith('39') && n.length > 10 ? n : ind + n;   // Italie : le 0 du fixe se garde
  if (n.startsWith('0')) return ind + n.slice(1);
  return n.length <= 10 && ind === '1' ? '1' + n : n;
}
export const lienWhatsApp = (num, texte, langue) => 'https://wa.me/' + numeroIntl(num, langue) + '?text=' + encodeURIComponent(texte);
export function lienSms(num, texte) {
  const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return 'sms:' + num + (ios ? '&' : '?') + 'body=' + encodeURIComponent(texte);
}

// e-mail au proche envoyé par le serveur (≥ 1.12.0) : part tout seul. Renvoie true si le serveur l'a accepté.
export async function sosEnvoyerEmail(serveur, { email, adresse, pos, nom, langue }) {
  if (!email || !serveur) return false;
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 12000);
  try {
    const h = { 'Content-Type': 'text/plain' }; const j = jeton(); if (j) h.Authorization = 'Bearer ' + j;
    const r = await fetch(serveur.replace(/\/+$/, '') + '/api/sos', { method: 'POST', headers: h, cache: 'no-store', signal: ctl.signal,
      body: JSON.stringify({ email, adresse: adresse || '', lat: pos?.lat ?? null, lon: pos?.lon ?? null, nom: nom || '', langue: langue || 'fr' }) });
    const o = await r.json().catch(() => ({}));
    return !!(r.ok && o.ok);
  } catch (e) { return false; } finally { clearTimeout(tm); }
}
