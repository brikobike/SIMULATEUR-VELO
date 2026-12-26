// Un utilisateur sur iPad (2026-12-26) : après plusieurs changements d'heure, le cycliste est devenu gris-bleu, comme
// transparent, et l'est resté. Ses images étaient vides : quand l'appareil reprend la mémoire graphique à la page, le moteur 3D renvoie
// ses textures à la puce graphique, mais les images décodées (ImageBitmap) peuvent avoir été effacées elles aussi.
// Elles sont décodées à nouveau dès que l'affichage 3D revient, et contrôlées au retour à l'écran et à la demande.
import { imagesVides, rechargerRider2 } from './riderglb.js';
import { renouvelerImages } from './riderbody.js';

// apres() : ce que la page doit refaire de son côté quand l'affichage 3D revient (reflets du ciel, photos du sol) ; renvoie le contrôle à la demande
export function surveillerImages(canvas, apres = () => {}, noter = () => {}) {
  if (new URLSearchParams(location.search).has('oldimg')) return () => {};   // essais : comme avant la 12.58
  let enCours = null, encore = false;
  const refaire = (pourquoi) => {
    if (enCours) { encore = true; return enCours; }   // nouvelle coupure pendant le décodage : on recommence après
    return enCours = (async () => {
      do { encore = false; renouvelerImages(await rechargerRider2()); } while (encore);
      noter('images du cycliste rechargées (' + pourquoi + ')');
    })().catch(e => noter('images du cycliste non rechargées : ' + (e.message || e))).finally(() => { enCours = null; });
  };
  const controler = () => { if (!enCours && imagesVides()) refaire('images vides'); };
  canvas.addEventListener('webglcontextrestored', () => { apres(); refaire('affichage 3D rétabli'); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) controler(); });
  return controler;
}
