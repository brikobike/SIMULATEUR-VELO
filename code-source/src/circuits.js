// Circuits Premium (Patrick, 2026-12-29) : page « Circuits Premium » de Parcours, liste du serveur (serveur/circuits.py, 1.16.0).
// Le bouton n'apparaît que si le serveur a des circuits à montrer : rubrique fermée = Patrick seul, ancien serveur = personne.
// Un circuit téléchargé va dans Mes parcours comme un parcours prêté (pretFin) : roulable sans internet jusqu'à cette date, jamais
// envoyé sur le compte ni partageable, puis effacé. La date est prolongée à chaque ouverture tant que l'accès est valable.
// Dossiers (serveur 1.18.0) : une vignette par dossier, puis les circuits non classés ; Retour ramène du dossier à cette liste.
// Compte administrateur (serveur 1.19.0) : fichiers .simvelo déposés sur un dossier ou dans la page, rangés en brouillon, puis « Publier ».
// Dans Mes parcours (13.19) : l'administrateur glisse un de ses parcours (ou un fichier) sur un dossier Premium, ou bouton ⛰️ ;
// pour tout le monde, un fichier déposé ailleurs dans la page est ajouté à Mes parcours.
// Pas de prix, de lien ni de bouton d'achat ici : règles de Google Play et d'Apple (la vente se fait sur le site).
import { t, LOCALE } from './i18n.js';
import { libList, libGet, libAdd, libPatch, parsePack, unwrapPack } from './pack.js';
const el = (tag, cl, txt) => { const e = document.createElement(tag); if (cl) e.className = cl; if (txt != null) e.textContent = txt; return e; };
const nb = (x, d = 0) => Number(x).toLocaleString(LOCALE, { maximumFractionDigits: d });
const CSS = `#menu #cpRow{min-height:62px;padding:5px 14px;margin:8px 0}#cpRow b{font-size:17px}#cpRow small{font-size:14px;line-height:1.25}
.cpbox{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,300px),1fr));gap:16px;margin-top:12px}#menu section.tab.sous[data-tab=circuits]{max-width:none}
.cpc{display:flex;flex-direction:column;min-width:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:rgba(255,255,255,.06)}
.cpi{position:relative;aspect-ratio:16/9;background:linear-gradient(#35566b,#22343a)}.cpf{display:flex;height:100%;overflow-x:auto;scroll-snap-type:x mandatory;scrollbar-width:none}.cpf::-webkit-scrollbar{display:none}
.cpf img{flex:0 0 100%;width:100%;height:100%;object-fit:cover;scroll-snap-align:start}.cpc.ferme .cpf img{filter:saturate(.7) brightness(.85)}
.cpb,.cpn{position:absolute;padding:4px 10px;border-radius:99px;font-size:14px;font-weight:700;background:rgba(10,18,22,.85);color:#fff;pointer-events:none}.cpb{top:10px;left:10px}.cpn{bottom:10px;right:10px}.cpb.libre{background:#1f7a3a}.cpb.oui{background:var(--acc);color:#10181c}
#menu .cpv{position:absolute;top:50%;transform:translateY(-50%);width:44px;height:44px;min-height:0;padding:0;margin:0;border:0;border-radius:50%;background:rgba(10,18,22,.7);color:#fff;font-size:26px;line-height:1;cursor:pointer}.cpv.g{left:8px}.cpv.d{right:8px}
.cpt{display:flex;flex-direction:column;gap:4px;padding:12px 14px 14px;flex:1}.cpt b{font-size:19px;line-height:1.25}.cpt small{color:var(--mute);font-size:15px}.cpt p{margin:4px 0;font-size:15px;line-height:1.4}
.cpp{width:100%;height:54px;display:block;margin:6px 0 2px}.cpp polygon{fill:rgba(244,211,94,.22)}.cpp polyline{fill:none;stroke:var(--acc);stroke-width:2;vector-effect:non-scaling-stroke}
#menu .cpd{position:relative;display:block;width:100%;aspect-ratio:16/9;min-height:0;padding:0;margin:0;border:1px solid var(--line);border-radius:14px;overflow:hidden;background:linear-gradient(#35566b,#22343a);color:#fff;text-align:left;cursor:pointer}.cpd img{width:100%;height:100%;object-fit:cover;display:block}
.cpd span{position:absolute;left:0;right:0;bottom:0;padding:34px 14px 12px;background:linear-gradient(transparent,rgba(6,12,15,.88));display:flex;flex-direction:column;gap:2px}.cpd b{font-size:21px;line-height:1.2;overflow-wrap:anywhere}.cpd small{font-size:15px;color:#e4ecef}.cpbox h3{grid-column:1/-1;margin:6px 0 -4px;font-size:18px}.cpbox [hidden],#menu .cpd[hidden]{display:none}
#menu .cpa{border:2px dashed var(--line);border-radius:14px;padding:12px 14px;margin-top:10px;display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center}.cpa span{flex:1 1 240px;font-size:15px;line-height:1.4}.cpa .dev{flex:0 0 auto;width:auto;margin:0}.cpa ul{flex:1 1 100%;margin:0;padding-left:20px;font-size:15px;color:var(--warn,#ffb27a)}.cpa ul:empty,.cpa[hidden],.cpa [hidden]{display:none!important}
body:not(.cpadmin) .cpvers{display:none}body.cpadmin .libitem[draggable=true]{cursor:grab}.libitem.part{opacity:.5}#lib.vise{outline:2px dashed var(--acc);outline-offset:6px;border-radius:10px}
#menu .cppan{position:fixed;z-index:30;right:16px;bottom:16px;width:min(340px,calc(100vw - 32px));max-height:min(80vh,640px);overflow:auto;box-sizing:border-box;padding:14px;border-radius:14px;border:1px solid var(--acc);background:#10191d;box-shadow:0 10px 40px rgba(0,0,0,.6);display:flex;flex-direction:column;gap:8px}#menu .cppan[hidden],.cppan [hidden]{display:none!important}.cppan b{font-size:17px;line-height:1.3;overflow-wrap:anywhere}.cppan p{margin:0;font-size:15px;line-height:1.4}#menu .cppan .dev{width:100%;margin:0;min-height:48px;text-align:left}#menu .cppan .dev.cpfin{text-align:center;min-height:40px}#menu .cppan .dev.vise{outline:3px solid var(--acc);background:rgba(244,211,94,.2)}
#menu .cpa.vise,#menu .cpd.vise{border:2px solid var(--acc);box-shadow:0 0 0 3px rgba(244,211,94,.35)}.cpb.brouillon{background:#8a5a00}
#menu .cpt .dev{margin-top:auto;width:100%}.cpt .st:empty{display:none}`;
function profil(z) {
  const a = Math.min(...z), e = Math.max(Math.max(...z) - a, 60), p = z.map((v, i) => `${(i * 300 / (z.length - 1)).toFixed(1)},${(52 - (v - a) * 46 / e).toFixed(1)}`).join(' ');
  const d = document.createElement('div'); d.innerHTML = `<svg class="cpp" viewBox="0 0 300 54" preserveAspectRatio="none" aria-hidden="true"><polygon points="0,54 ${p} 300,54"/><polyline points="${p}"/></svg>`;
  return d.firstChild;
}
// photos : on les fait glisser au doigt, ou flèches
function photos(srcs) {
  const box = el('div', 'cpi'), f = el('div', 'cpf'); box.append(f);
  for (const s of srcs) { const g = el('img'); g.alt = ''; g.loading = 'lazy'; g.src = s; f.append(g); }
  if (srcs.length < 2) return box;
  const n = el('span', 'cpn', '1 / ' + srcs.length), i = () => Math.round(f.scrollLeft / f.clientWidth);
  f.addEventListener('scroll', () => { n.textContent = i() + 1 + ' / ' + srcs.length; });
  for (const [c, s, d, nom] of [['cpv g', '‹', -1, 'Photo précédente'], ['cpv d', '›', 1, 'Photo suivante']]) {
    const b = el('button', c, s); b.type = 'button'; b.setAttribute('aria-label', t(nom));
    b.addEventListener('click', () => f.scrollTo({ left: (i() + d + srcs.length) % srcs.length * f.clientWidth, behavior: 'smooth' })); box.append(b);
  }
  box.append(n); return box;
}
// h : { serveur, jeton, ouvrir(page), telecharger(url, avancement), resume(pack) -> { km, …champs de Mes parcours }, charger(id, nom), enRoute(), importer(fichiers), retirer(ids) }
export function initCircuits(h) {
  document.head.append(el('style', '', CSS));
  const sec = el('section', 'tab sous'); Object.assign(sec.dataset, { tab: 'circuits', titre: 'Circuits Premium', parent: 'parcours' }); sec.hidden = true;
  const etat = el('p', 'note'), box = el('div', 'cpbox'); const depot = el('div', 'cpa'); depot.hidden = true; sec.append(etat, depot, box);
  const parcours = document.querySelector('section.tab[data-tab=parcours]'); parcours.after(sec);
  const b = el('button', 'mrow'); b.type = 'button'; b.id = 'cpRow'; b.hidden = true;
  b.innerHTML = '<span class="mt"><b></b><small></small></span><em>›</em>';
  b.querySelector('b').textContent = '⛰️ ' + t('Circuits Premium'); b.querySelector('small').textContent = t('Des circuits préparés et soignés par BRIKO-RIDE');
  document.getElementById('autresBox').append(b);   // avec les parcours officiels et entre amis (Patrick, 13.19)
  b.addEventListener('click', () => { aller(null); charger(); });
  let courant = null, dossiers = [];   // dossier ouvert (id), null = liste des dossiers
  function montrer() {
    if (!dossiers.some(d => d.id === courant)) courant = null;
    sec.dataset.titre = dossiers.find(d => d.id === courant)?.nom || 'Circuits Premium';
    for (const x of box.children) x.hidden = x.dataset.d !== (courant || '');
    majPub();
  }
  function aller(id) { courant = id; montrer(); h.ouvrir('circuits'); }
  let admin = false, occupe = false, lu = 0, luJeton = null;
  async function lire() {
    const j = h.jeton(), x = await fetch(h.serveur() + '/api/circuits', { cache: 'no-store', headers: j ? { Authorization: 'Bearer ' + j } : {} });
    if (!x.ok) throw new Error('erreur ' + x.status);
    const r = await x.json(); lu = Date.now(); luJeton = j;
    b.hidden = !r.circuits.length && !r.admin; admin = !!r.admin; document.body.classList.toggle('cpadmin', admin); dossiers = r.dossiers || [];
    // droit de rouler prolongé tant que l'accès est valable
    for (const e of await libList()) { const c = e.premId && r.circuits.find(c => c.id === e.premId); if (c?.acces && c.valable > e.pretFin) await libPatch(e.id, { pretFin: c.valable }); }
    return r;
  }
  // ---------- dépôt de fichiers, compte administrateur seulement (textes en français : Patrick) ----------
  const dMsg = el('span'), dBtn = el('button', 'dev', 'Choisir des fichiers'), dPub = el('button', 'dev'), dErr = el('ul'), dFic = el('input');
  const AIDE = matchMedia('(hover:hover) and (pointer:fine)').matches ? 'Glissez vos fichiers .simvelo sur un dossier, ou ici.' : 'Ajoutez vos fichiers .simvelo.';
  dMsg.textContent = AIDE; dMsg.setAttribute('role', 'status'); dBtn.type = dPub.type = 'button'; dPub.hidden = true; dFic.type = 'file'; dFic.multiple = true; dFic.hidden = true; depot.append(dMsg, dBtn, dPub, dFic, dErr);
  let brouillons = [];
  const file = [];   // fichiers en attente : { f, d (dossier) }
  let envoi = false, faits = 0;
  const aPublier = () => brouillons.filter(c => !courant || c.dossier === courant).map(c => c.id);
  function majPub() { const n = aPublier().length; dPub.hidden = !n || envoi; dPub.textContent = n > 1 ? `Publier les ${n} brouillons` : 'Publier le brouillon'; }
  const nomDossier = (d) => dossiers.find(x => x.id === d)?.nom;
  const dire = (m) => { dMsg.textContent = pMsg.textContent = m; };
  async function api(url, body) {
    for (let k = 0; ; k++) {
      let x; try { x = await fetch(h.serveur() + '/api/circuits/' + url, { method: 'POST', headers: { Authorization: 'Bearer ' + h.jeton() }, body }); }
      catch (e) { if (k === 2) throw new Error('connexion coupée'); await new Promise(r => setTimeout(r, 2000 * (k + 1))); continue; }   // réseau : trois essais ; un fichier déjà reçu n'est pas doublé
      const j = await x.json().catch(() => ({})); if (!x.ok) throw new Error(j.erreur || 'erreur ' + x.status);
      return j;
    }
  }
  let cours = null;   // envoi en cours : un second dépôt s'y ajoute et attend la même fin
  function deposer(F, d) {
    if (!F.length) return;
    for (const f of F) file.push({ f, d });
    return envoi ? cours : cours = envoyer();
  }
  async function envoyer() {
    envoi = true; faits = 0; dErr.textContent = ''; majPub();
    const vus = new Map(), ko = [], refus = new Set(); let autres = 0;   // circuit → dernière réponse
    while (file.length) {
      const { f, d } = file.shift(); faits++;
      if (!/\.simvelo$/i.test(f.name)) { autres++; continue; }
      dire(`Envoi ${faits} sur ${faits + file.length} : ${f.name.replace(/\.simvelo$/i, '')}`);
      try { const r = await api('ajouter?dossier=' + (d || ''), f), a = vus.get(r.id); vus.set(r.id, { ...r, d, deja: r.deja && (!a || a.deja) }); } catch (e) { ko.push(`${f.name} : ${e.message}`); refus.add(f); }
    }
    envoi = false;
    const V = [...vus.values()], neufs = V.filter(r => !r.deja), D = [...new Set(neufs.map(r => r.d))], s = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : '');
    dire([neufs.length ? s(neufs.length, 'circuit') + (neufs.length > 1 ? ' reçus' : ' reçu') + (D.length === 1 && nomDossier(D[0]) ? ` dans « ${nomDossier(D[0])} »` : '') + '.' : '',
      V.length > neufs.length ? s(V.length - neufs.length, 'circuit') + ' déjà sur le serveur' + (V.length === 1 && nomDossier(V[0].d) ? `, rangé dans « ${nomDossier(V[0].d)} »` : '') + '.' : '', autres ? s(autres, 'fichier') + (autres > 1 ? ' ignorés' : ' ignoré') + ' (seuls les .simvelo sont acceptés).' : '', ko.length ? s(ko.length, 'fichier') + (ko.length > 1 ? ' refusés :' : ' refusé :') : ''].filter(Boolean).join(' '));
    if (ko.length) pMsg.textContent += ' ' + ko.join(' ; ');
    for (const m of ko) dErr.append(el('li', '', m));
    await charger(); return refus;
  }
  dBtn.addEventListener('click', () => dFic.click());
  dFic.addEventListener('change', () => { deposer([...dFic.files], courant); dFic.value = ''; });
  dPub.addEventListener('click', async () => {
    dPub.disabled = true;
    try { const { publies: n } = await api('publier', JSON.stringify({ ids: aPublier() })); dMsg.textContent = n > 1 ? `${n} circuits publiés.` : `${n} circuit publié.`; dErr.textContent = ''; await charger(); } catch (e) { dMsg.textContent = 'Impossible de publier : ' + e.message; }
    dPub.disabled = false;
  });
  // un dossier Windows déposé : on prend les fichiers qu'il contient
  async function contenu(e) {
    if (e.isFile) return [await new Promise((o, n) => e.file(o, n))];
    const lect = e.createReader(), L = [];
    for (let p; (p = await new Promise((o, n) => lect.readEntries(o, n))).length;) L.push(...p);
    return (await Promise.all(L.map(contenu))).flat();
  }
  const fichiers = async (dt) => {   // à appeler sans attendre : le contenu du dépôt disparaît ensuite
    const I = [...dt.items].map(i => i.webkitGetAsEntry?.()).filter(Boolean), F = [...dt.files];
    return I.some(i => i.isDirectory) ? (await Promise.all(I.map(contenu))).flat().sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true })) : F;
  };
  // ---------- Mes parcours : panneau des dossiers Premium ----------
  const pan = el('div', 'cppan'), pTit = el('b'), pMsg = el('p'), pL = el('div'), pFin = el('button', 'dev cpfin', 'Fermer'); pan.hidden = true; pan.setAttribute('role', 'dialog'); pan.setAttribute('aria-label', 'Dossiers des Circuits Premium');
  pL.style.cssText = 'display:flex;flex-direction:column;gap:8px'; pMsg.setAttribute('role', 'status'); pFin.type = 'button'; pan.append(pTit, pL, pMsg, pFin); parcours.append(pan);
  let pris = null;   // parcours de la liste en train d'être rangé
  const fermerPan = () => { pan.hidden = true; pris = null; };
  function ouvrirPan(titre) {
    pTit.textContent = titre; pL.textContent = ''; pL.hidden = false; if (!envoi) pMsg.textContent = '';
    for (const d of [...dossiers, { id: '', nom: 'Sans dossier' }]) {
      const x = el('button', 'dev', (d.id ? '📁 ' : '') + d.nom); x.type = 'button'; x.dataset.id = d.id;
      x.addEventListener('click', () => { if (pris) rangerPris(d.id); }); pL.append(x);
    }
    pFin.textContent = 'Annuler'; pan.hidden = false;
  }
  async function ranger(F, d) { pris = null; pL.hidden = true; pan.hidden = false; pFin.textContent = 'Fermer'; return deposer(F, d); }
  async function rangerPris(d) {
    const e = pris, F = []; pris = null;
    for (const id of e.ids || [e.id]) { const x = await libGet(id), m = e.members?.find(m => m.id === id) || e; if (x) F.push(new File([x], m.name.replace(/\//g, '-') + '.simvelo')); }
    if (!F.length) { pL.hidden = true; pMsg.textContent = 'Ce parcours n\'est pas sur cet appareil : ouvrez-le une fois, puis recommencez.'; return; }
    const refus = await ranger(F, d); await deplacer(e, F, d, F.some(f => refus.has(f)));
  }
  // Déplacé, pas copié (Patrick : « j'aurais voulu les déplacer totalement ») : retiré de Mes parcours seulement quand le serveur
  // montre un circuit complet fait exactement de ces fichiers (empreintes relues), puis corbeille de 30 jours comme avec ✕.
  async function deplacer(e, F, d, refuse) {
    let m = 'Il reste dans Mes parcours : l\'envoi n\'a pas pu être vérifié.';
    if (refuse) m = 'Il reste dans Mes parcours.';
    else try {
      const S = []; for (const f of F) S.push([...new Uint8Array(await crypto.subtle.digest('SHA-256', await f.arrayBuffer()))].map(x => x.toString(16).padStart(2, '0')).join('').slice(0, 12));
      const ids = e.ids || [e.id], sur = (await lire()).circuits.some(c => (!d || c.dossier === d) && c.n === S.length && c.h.length === S.length && S.every(x => c.h.includes(x)));
      if (F.length < (e.serie?.total || 1)) m = 'Il reste dans Mes parcours : tous ses tronçons ne sont pas sur cet appareil.';
      else if (sur && h.enRoute()) m = 'Il reste dans Mes parcours : une sortie est en cours.';
      else if (sur && F.length === ids.length) { await h.retirer(ids); m = 'Retiré de Mes parcours (30 jours dans la corbeille).'; }
    } catch (x) {}
    dire(pMsg.textContent + ' ' + m);
  }
  pFin.addEventListener('click', fermerPan);
  const titreDe = (e) => `Déplacer « ${e.serie ? e.serie.nom || e.name.split(' · ')[0] : e.name} » dans :`;
  // appelé par drawLib pour chaque parcours personnel ; sans effet visible si le compte n'est pas administrateur
  function glissable(item, row, e) {
    const x = el('button', 'dev libdel cpvers', '⛰️'); x.type = 'button'; x.title = 'Déplacer vers les Circuits Premium'; x.setAttribute('aria-label', x.title);
    x.addEventListener('click', () => { ouvrirPan(titreDe(e)); pris = e; pL.firstChild.focus(); }); row.append(x);
    item.addEventListener('pointerenter', () => { item.draggable = admin; });
    item.addEventListener('dragstart', (ev) => {
      if (!admin) return;
      ev.dataTransfer.setData('text/plain', e.name); ev.dataTransfer.effectAllowed = 'move'; pris = e;
      setTimeout(() => { item.classList.add('part'); if (pris === e) { ouvrirPan(titreDe(e)); pris = e; } });   // après le départ : changer la page pendant dragstart annule le geste
    });
    item.addEventListener('dragend', () => { item.classList.remove('part'); if (pris) fermerPan(); });
  }
  const liste = document.getElementById('lib'), enMenu = () => !document.getElementById('menu').hidden, avecFic = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  const surPage = (e) => !parcours.hidden && enMenu() && (avecFic(e) || !!pris), caseDe = (e) => e.target.closest?.('.cppan .dev[data-id]');
  const viserP = (x, fic) => { for (const v of pL.children) v.classList.toggle('vise', v === x); liste.classList.toggle('vise', !!fic && !x); };
  let quitte = 0;
  addEventListener('dragover', (e) => {
    if (!surPage(e)) return;
    e.preventDefault(); clearTimeout(quitte); const fic = !pris, x = caseDe(e);
    if (fic && admin && (pan.hidden || pL.hidden)) ouvrirPan('Déposer dans un dossier Premium :');
    e.dataTransfer.dropEffect = fic ? 'copy' : x ? 'move' : 'none'; viserP(x, fic);
  });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) { viserP(null); if (!pris && !pL.hidden) quitte = setTimeout(fermerPan, 300); } });
  addEventListener('drop', async (e) => {
    if (!surPage(e)) return;
    e.preventDefault(); const x = caseDe(e); viserP(null);
    if (pris) { if (x) rangerPris(x.dataset.id); return; }
    const F = fichiers(e.dataTransfer);
    if (x) return ranger(await F, x.dataset.id);
    fermerPan(); h.importer(await F);
  });
  // ---------- page Circuits Premium ----------
  const actif = (e) => admin && !sec.hidden && !document.getElementById('menu').hidden && [...(e.dataTransfer?.types || [])].includes('Files');
  const cible = (e) => (e.target.closest?.('.cpd') || depot), viser = (x) => { for (const v of [depot, ...box.querySelectorAll('.cpd')]) v.classList.toggle('vise', v === x); };
  addEventListener('dragover', (e) => { if (!actif(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; viser(cible(e)); });
  addEventListener('dragleave', (e) => { if (!e.relatedTarget) viser(null); });
  addEventListener('drop', async (e) => {
    if (!actif(e)) return;
    e.preventDefault(); viser(null);
    const d = cible(e).dataset.id || courant; deposer(await fichiers(e.dataTransfer), d);
  });
  async function telecharger(c, dire) {
    // déjà à moi (parcours personnel de la même série) : on ne l'écrase pas et on ne le télécharge pas
    const L = await libList(), a = [], manque = [];
    for (let i = 0; i < c.n; i++) {
      const e = L.find(e => e.premId === c.id && (e.serie?.n || 1) === i + 1 && e.premH === c.h[i]) || (c.serie && L.find(e => !e.pretFin && e.serie?.id === c.serie && e.serie.n === i + 1));
      if (e) a[i] = e.id; else manque.push(i);
    }
    if (manque.length) {
      const p = await navigator.storage?.estimate?.().catch(() => null), o = c.octets * manque.length / c.n;
      if (p?.quota && p.quota - p.usage < o * 1.1) throw new Error(t('plus assez de place sur cet appareil : il faut {m} Mo', { m: nb(Math.ceil(o / 1e6)) }));
    }
    for (const [k, i] of manque.entries()) {
      const buf = await h.telecharger(`${h.serveur()}/api/circuits/${c.id}/pack/${i}`, (x) => dire(t('Téléchargement du parcours : {p} %', { p: Math.round((k + x) / manque.length * 100) })));
      const p = parsePack(await unwrapPack(buf)), { km, ...infos } = h.resume(p);
      let nom = infos.serie ? p.header.name : c.nom;
      while (L.some(e => e.name === nom && e.kind === 'pack' && e.premId !== c.id)) nom += ' (Premium)';   // libAdd remplace un parcours du même nom
      if (infos.serie) infos.serie = { ...infos.serie, nom: c.nom };
      a[i] = await libAdd(nom, 'pack', buf, km, { ...infos, pretFin: c.valable, premId: c.id, premH: c.h[i] });
    }
    return a[0];
  }
  async function charger() {
    if (occupe) return;
    if (!box.children.length) etat.textContent = t('Chargement…');
    let r; try { r = await lire(); } catch (e) { box.textContent = ''; etat.textContent = t('réseau indisponible'); return; }
    if (occupe) return;
    box.textContent = '';
    const jour = (s) => new Date(s * 1000).toLocaleDateString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric' });
    etat.textContent = r.abonne ? t('Votre abonnement est actif jusqu\'au {d}.', { d: jour(r.fin) }) : t('Les circuits gratuits sont ouverts à tous. Les autres sont réservés aux abonnés.');
    if (!r.ouvert) etat.textContent = t('Rubrique fermée : vous seul voyez ces circuits.');
    depot.hidden = !admin; brouillons = r.circuits.filter(c => c.publie === false);
    if (admin && r.incomplets) etat.textContent += ' Tronçons manquants : ' + r.incomplets.map(c => `${c.nom || 'sans nom'} (${c.recus} sur ${c.n || '?'})`).join(', ') + '.';
    for (const d of dossiers) {
      const L = r.circuits.filter(c => c.dossier === d.id), v = el('button', 'cpd'), s = el('span'), c = L.find(c => c.images.length); v.type = 'button'; v.dataset.d = ''; v.dataset.id = d.id;
      if (c) { const g = el('img'); g.alt = ''; g.loading = 'lazy'; g.src = `${h.serveur()}/api/circuits/${c.id}/image/${c.images[0]}`; v.append(g); }
      s.append(el('b', '', '📁 ' + d.nom), el('small', '', L.length > 1 ? t('{n} circuits', { n: L.length }) : L.length ? t('1 circuit') : 'Vide')); v.append(s);
      v.addEventListener('click', () => aller(d.id)); box.append(v);
    }
    if (dossiers.length && r.circuits.some(c => !c.dossier)) { const x = el('h3', '', t('Autres circuits')); x.dataset.d = ''; box.append(x); }
    for (const c of r.circuits) {
      const k = el('article', 'cpc' + (c.acces ? '' : ' ferme')), im = photos(c.images.map(x => `${h.serveur()}/api/circuits/${c.id}/image/${x}`)), tx = el('div', 'cpt'), st = el('span', 'st');
      im.append(c.publie === false ? el('span', 'cpb brouillon', 'Brouillon') : el('span', 'cpb' + (c.gratuit ? ' libre' : c.acces ? ' oui' : ''), c.gratuit ? t('Gratuit') : c.acces ? t('Inclus') : '🔒 ' + t('Abonnés')));
      const go = el('button', 'dev', c.acces ? t('Rouler ce circuit') : t('Réservé aux abonnés')); go.type = 'button'; go.disabled = !c.acces;
      go.addEventListener('click', async () => {
        if (occupe) return;
        if (h.enRoute()) { st.className = 'st err'; st.textContent = t('Terminez d\'abord la sortie en cours.'); return; }
        occupe = go.disabled = true; st.className = 'st'; st.textContent = t('Chargement…');
        try { await h.charger(await telecharger(c, (m) => { st.textContent = m; }), c.nom); st.textContent = ''; }
        catch (e) { st.className = 'st err'; st.textContent = t('Impossible de charger ce circuit : {m}', { m: t(e.message) }); }
        occupe = go.disabled = false;
      });
      tx.append(el('b', '', c.nom), el('small', '', [c.region, nb(c.km, 1) + ' km', nb(c.dplus) + ' m D+'].filter(Boolean).join(' · ')), profil(c.profil));
      if (c.texte) tx.append(el('p', '', c.texte));
      tx.append(st, go); k.append(im, tx); k.dataset.d = c.dossier || ''; box.append(k);
    }
    const titre = sec.dataset.titre; montrer(); if (!sec.hidden && titre !== sec.dataset.titre) h.ouvrir('circuits');   // dossier renommé ou supprimé entre-temps
  }
  return {
    glissable,
    retour() { if (!courant) return false; courant = null; montrer(); return true; },   // vrai : on était dans un dossier
    // page Parcours ouverte : le bouton doit-il apparaître ? (relu au plus toutes les 10 minutes, ou si le compte change)
    verifier() { if (Date.now() - lu > 6e5 || luJeton !== h.jeton()) lire().catch(() => {}); },
    async prolonger() { if ((await libList()).some(e => e.premId)) await lire().catch(() => {}); },   // à l'ouverture de l'appli
  };
}
