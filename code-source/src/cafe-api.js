// Briko-ride café (11.13) : appels au serveur (≥ 1.10.0), partagés par l'appli qui roule (main.js) et la page café (cafe.html).
import { jeton } from './compte.js';
import { SERVEUR_PAR_DEFAUT } from './convert.js';

export const serveur = () => { try { const v = (localStorage.getItem('simvelo:convSrv') || '').trim().replace(/\/+$/, ''); return /^https?:\/\//.test(v) ? v : SERVEUR_PAR_DEFAUT; } catch (e) { return SERVEUR_PAR_DEFAUT; } };

// identifiant de CET appareil (pour savoir si la sortie en cours roule ici ou ailleurs)
export function appareil() {
  try { let v = localStorage.getItem('simvelo:appareil'); if (!v) { v = Math.random().toString(36).slice(2, 12); localStorage.setItem('simvelo:appareil', v); } return v; }
  catch (e) { return 'x'; }
}
export function plateforme() {
  const ua = navigator.userAgent || '';
  if (/Android/i.test(ua)) return /TV|AFT|BRAVIA|SMART-TV|AndroidTV|GoogleTV/i.test(ua) || (navigator.maxTouchPoints === 0 && !matchMedia('(pointer:fine)').matches) ? 'tv' : 'android';
  if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
  if (/SMART-TV|Tizen|Web0S|AppleTV|CrKey/i.test(ua)) return 'tv';
  if (/Windows|Macintosh|Linux|CrOS/i.test(ua)) return 'pc';
  return 'autre';
}
// téléphone ou tablette tactile (là où le café a un sens) ; jamais une TV ni un PC
export const estTelephone = () => { const p = plateforme(); return (p === 'android' || p === 'ios') && matchMedia('(pointer:coarse)').matches; };

export async function api(chemin, { methode = 'GET', corps, delai = 15000 } = {}) {
  const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), delai);
  try {
    const h = { Authorization: 'Bearer ' + jeton() };
    if (corps) h['Content-Type'] = 'text/plain';
    const r = await fetch(serveur() + '/api/cafe' + chemin, { method: methode, headers: h, body: corps ? JSON.stringify(corps) : undefined, cache: 'no-store', signal: ctl.signal });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.erreur || 'erreur ' + r.status); e.status = r.status; throw e; }
    return j;
  } finally { clearTimeout(tm); }
}
export const NOM_PLATEFORME = { tv: 'la télévision', pc: 'l\'ordinateur', android: 'un téléphone', ios: 'un iPhone', autre: 'un autre écran' };
