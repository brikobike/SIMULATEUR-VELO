// 11.67 (Patrick) : au-delà de ce que le serveur accepte (600 km), la conversion se fait sur ordinateur et l'appli propose
// directement le téléchargement du convertisseur. Le logiciel est gratuit ; aucun lien d'achat ici (règle Google Play).
export const KM_MAX_EN_LIGNE = 600;   // KM_MAX du serveur (serveur/commun.py)
export const CONVERTISSEUR = {
  win: 'https://apps.microsoft.com/detail/9NG9CTCFND50',   // Microsoft Store : pas d'avertissement SmartScreen, mises à jour automatiques
  mac: 'https://github.com/brikobike/SIMULATEUR-VELO/releases/download/convertisseur-mac/Convertisseur-GPX-Mac.dmg',   // un seul fichier, Intel et Apple Silicon, macOS 11 ou plus récent
};
export class ConversionSurPC extends Error {
  constructor(km) { super('parcours trop long pour la conversion en ligne'); this.surPC = true; this.km = km; }
}
const systeme = () => {
  const u = navigator.userAgent;
  if (/Android|iPhone|iPad|iPod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) return 'mobile';
  return /Mac/i.test(navigator.platform || u) ? 'mac' : /Win/i.test(navigator.platform || u) ? 'win' : 'autre';
};
// Rend [texte, éléments] ; T = fonction de traduction, btn = classe des boutons
export function proposerConvertisseur(km, T = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k]), btn = 'dev', sys = systeme()) {
  const n = { km: Math.round(km), max: KM_MAX_EN_LIGNE }, mac = CONVERTISSEUR.mac;
  const texte = (km ? T('Ce parcours fait {km} km : la conversion en ligne s\'arrête à {max} km.', n) : T('Ce parcours est trop long pour la conversion en ligne ({max} km maximum).', n)) + ' '
    + T('Faites-la sur un ordinateur avec le convertisseur BRIKO-RIDE ULTRA : connectez-vous avec le même compte, le parcours arrivera ici tout seul.');
  const lien = (libelle, url) => { const b = document.createElement('button'); b.type = 'button'; b.className = btn; b.textContent = libelle; b.onclick = () => window.open(url, '_blank', 'noopener'); return b; };
  const note = (s) => { const e = document.createElement('p'); e.className = 'note small'; e.textContent = s; return e; };
  const W = () => lien(T('⬇️ Télécharger pour Windows'), CONVERTISSEUR.win), M = () => lien(T('⬇️ Télécharger pour Mac'), mac);
  if (sys === 'mobile') {   // le logiciel ne s'installe pas sur un téléphone : on envoie le lien vers l'ordinateur
    const b = document.createElement('button'), info = note(mac ? T('Le convertisseur s\'installe sur un ordinateur Windows ou Mac, pas sur un téléphone.') : T('Le convertisseur s\'installe sur un ordinateur Windows, pas sur un téléphone.'));
    b.type = 'button'; b.className = btn; b.textContent = T('✉️ M\'envoyer le lien');
    b.onclick = async () => {
      const txt = T('Convertisseur BRIKO-RIDE ULTRA, à ouvrir sur un ordinateur') + ' :\nWindows : ' + CONVERTISSEUR.win + (mac ? '\nMac : ' + mac : '');
      try { if (navigator.share) { await navigator.share({ text: txt }); return; } } catch (e) { if (e.name === 'AbortError') return; }
      try { await navigator.clipboard.writeText(txt); info.textContent = T('Lien copié : collez-le dans un e-mail ou un message à vous-même.'); } catch (e) { info.textContent = txt; }
    };
    return [texte, [info, b]];
  }
  if (sys === 'mac') return [texte, mac ? [M(), W()] : [note(T('La version Mac n\'est pas encore disponible : il faut un PC Windows pour le moment.')), W()]];
  return [texte, mac ? [W(), M()] : [W()]];
}
