// MAQUETTE « Circuits Premium » (Patrick, 2026-12-29), PAS en ligne : visible seulement avec ?premium dans l'adresse.
// La liste vient du vrai serveur (serveur/circuits.py, 1.16.0). Le bouton Rouler ne télécharge encore rien.
// Pas de prix, de lien ni de bouton d'achat ici : règles de Google Play et d'Apple (la vente se fait sur le site).
import { t, LOCALE } from './i18n.js';
const el = (tag, cl, txt) => { const e = document.createElement(tag); if (cl) e.className = cl; if (txt != null) e.textContent = txt; return e; };
const nb = (x, d = 0) => Number(x).toLocaleString(LOCALE, { maximumFractionDigits: d });
const CSS = `.cpbox{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px;margin-top:12px}#menu section.tab.sous[data-tab=circuits]{max-width:none}
.cpc{display:flex;flex-direction:column;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:rgba(255,255,255,.06)}
.cpi{position:relative;aspect-ratio:16/9;background:linear-gradient(#35566b,#22343a)}.cpi img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}.cpc.ferme .cpi img{filter:saturate(.55) brightness(.75)}
.cpb{position:absolute;top:10px;left:10px;padding:4px 10px;border-radius:99px;font-size:14px;font-weight:700;background:rgba(10,18,22,.85);color:#fff}.cpb.libre{background:#1f7a3a}.cpb.oui{background:var(--acc);color:#10181c}
.cpt{display:flex;flex-direction:column;gap:4px;padding:12px 14px 14px;flex:1}.cpt b{font-size:19px;line-height:1.25}.cpt small{color:var(--mute);font-size:15px}.cpt p{margin:4px 0;font-size:15px;line-height:1.4}
.cpp{width:100%;height:54px;display:block;margin:6px 0 2px}.cpp polygon{fill:rgba(244,211,94,.22)}.cpp polyline{fill:none;stroke:var(--acc);stroke-width:2;vector-effect:non-scaling-stroke}
#menu .cpt .dev{margin-top:auto;width:100%}.cpc.ferme .dev{opacity:.75}`;
function profil(z) {
  const a = Math.min(...z), e = Math.max(Math.max(...z) - a, 60), p = z.map((v, i) => `${(i * 300 / (z.length - 1)).toFixed(1)},${(52 - (v - a) * 46 / e).toFixed(1)}`).join(' ');
  const d = document.createElement('div'); d.innerHTML = `<svg class="cpp" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,54 ${p} 300,54"/><polyline points="${p}"/></svg>`;
  return d.firstChild;
}
export function maquetteCircuits({ serveur, jeton, ouvrir, toast }) {
  document.head.append(el('style', '', CSS));
  const sec = el('section', 'tab sous'); Object.assign(sec.dataset, { tab: 'circuits', titre: 'Circuits Premium', parent: 'parcours' }); sec.hidden = true;
  const etat = el('p', 'note'), box = el('div', 'cpbox'); sec.append(etat, box);
  const parcours = document.querySelector('section.tab[data-tab=parcours]'); parcours.after(sec);
  const b = el('button', 'mrow'); b.type = 'button'; b.id = 'cpRow';
  b.innerHTML = '<i>⛰️</i><span class="mt"><b></b><small></small></span><em>›</em>';
  b.querySelector('b').textContent = t('Circuits Premium'); b.querySelector('small').textContent = t('Des circuits préparés et soignés par BRIKO-RIDE');
  parcours.prepend(b);
  b.addEventListener('click', () => { ouvrir('circuits'); charger(); });
  async function charger() {
    etat.textContent = t('Chargement…'); box.textContent = '';
    let r;
    try {
      const x = await fetch(serveur() + '/api/circuits', { cache: 'no-store', headers: jeton() ? { Authorization: 'Bearer ' + jeton() } : {} });
      if (!x.ok) throw 0; r = await x.json();
    } catch (e) { etat.textContent = t('réseau indisponible'); return; }
    const jour = (s) => new Date(s * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
    etat.textContent = !r.circuits.length ? t('Bientôt disponible.') : r.abonne ? t('Votre abonnement est actif jusqu\'au {d}.', { d: jour(r.fin) })
      : t('Les circuits gratuits sont ouverts à tous. Les autres sont réservés aux abonnés.');
    for (const c of r.circuits) {
      const k = el('article', 'cpc' + (c.acces ? '' : ' ferme')), im = el('div', 'cpi'), tx = el('div', 'cpt');
      if (c.image) { const g = el('img'); g.alt = ''; g.loading = 'lazy'; g.src = serveur() + '/api/circuits/' + c.id + '/image'; im.append(g); }
      im.append(el('span', 'cpb' + (c.gratuit ? ' libre' : c.acces ? ' oui' : ''), c.gratuit ? t('Gratuit') : c.acces ? t('Inclus') : '🔒 ' + t('Abonnés')));
      const go = el('button', 'dev', c.acces ? t('Rouler ce circuit') : t('Réservé aux abonnés')); go.type = 'button'; go.disabled = !c.acces;
      go.addEventListener('click', () => toast(t('Maquette : ce bouton chargera le circuit.'), 3));
      tx.append(el('b', '', c.nom), el('small', '', [c.region, nb(c.km, 1) + ' km', nb(c.dplus) + ' m D+'].filter(Boolean).join(' · ')), profil(c.profil));
      if (c.texte) tx.append(el('p', '', c.texte));
      tx.append(go); k.append(im, tx); box.append(k);
    }
  }
}
