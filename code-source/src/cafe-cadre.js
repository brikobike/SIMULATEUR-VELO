// 12.26 (Patrick, « il va dans le café, il revient au menu et le home-trainer est déconnecté ») : le café s'ouvre dans un cadre
// PAR-DESSUS le menu. Avant, cafe.html remplaçait l'appli : quitter la page coupait le Bluetooth de tous les appareils.
// cafe.html reste une page normale quand on l'ouvre seule (téléphone pendant une sortie sur la TV, lien direct).
const $ = (id) => document.getElementById(id);
let cadre = null, auRetour = null, minuteur = 0;

export const cafeOuvert = () => !!cadre;

// marges de l'encoche : env() vaut 0 dans un cadre sur iPhone, on les mesure ici et on les transmet
function marges() {
  if (!cadre) return;
  const s = getComputedStyle($('cafeVue'));
  try { const d = cadre.contentDocument.documentElement.style; d.setProperty('--sat', s.scrollMarginTop || '0px'); d.setProperty('--sab', s.scrollMarginBottom || '0px'); } catch (e) {}
}

export function ouvrirCafe({ auto = false, retour, echec }) {
  if (cadre) return;
  auRetour = retour;
  // src posé avant l'insertion : pas d'entrée en plus dans l'historique
  const f = cadre = document.createElement('iframe'); f.title = 'Briko-ride café'; f.allow = 'geolocation; clipboard-write; web-share; microphone; camera';
  f.src = 'cafe.html' + (auto ? '?auto=1' : '');
  const rate = () => { if (cadre === f) { fermerCafe(); echec?.(); } };
  minuteur = setTimeout(rate, 25000);
  f.addEventListener('load', () => {
    if (cadre !== f) return;
    clearTimeout(minuteur);
    let ok = false; try { ok = !!f.contentDocument.getElementById('retour'); } catch (e) {}
    if (!ok) return rate();   // hors connexion : pas de page d'erreur sans bouton de retour
    marges();
    // café encore dans le cache du navigateur (version d'avant) : son bouton charge index.html, on referme le cadre à la place
    f.contentWindow.addEventListener('pagehide', () => { if (cadre === f) fermerCafe(); });
    try { f.contentWindow.focus(); } catch (e) {}
  });
  $('cafeVue').append(f); $('cafeVue').hidden = false;
  try { history.pushState({ cafe: 1 }, ''); } catch (e) {}
}

function oter() {
  if (!cadre) return;
  const f = cadre, r = auRetour; cadre = auRetour = null; clearTimeout(minuteur);
  $('cafeVue').hidden = true; f.remove(); r?.();
}
export function fermerCafe() { const h = history.state?.cafe; oter(); if (h) history.back(); }
window.__fermerCafe = fermerCafe;   // appelé par le bouton « ← Menu » du café (cafe.js)
addEventListener('popstate', oter);   // bouton Retour du téléphone
addEventListener('resize', () => setTimeout(marges, 300));
