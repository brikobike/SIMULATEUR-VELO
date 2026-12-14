// Mode d'emploi : importer le fichier de la sortie (.fit) sur Strava, à la main (Android, iPhone, ordinateur).
// L'appli Strava du téléphone ne sait pas importer un fichier : on passe par le site strava.com.
const UPLOAD = 'https://www.strava.com/upload/select';
const H = {
  fr: {
    title: 'Importer votre sortie sur Strava',
    intro: 'Le bouton orange « Enregistrer pour Strava » crée un fichier de votre sortie (nommé <b>sortie-date-heure.fit</b>) avec le parcours, la vitesse, la puissance, la cadence et le cardio. Il s\'active après une sortie faite avec le home-trainer connecté : terminez-la avec <b>⏹ Terminer</b>, puis touchez-le. L\'appli Strava du téléphone ne sait pas importer un fichier : on passe par le site strava.com, dans le navigateur.',
    tabs: ['Android', 'iPhone', 'Ordinateur'],
    steps: [
      ['Touchez <b>« Enregistrer pour Strava »</b> : le fichier va dans le dossier <b>Téléchargements</b> du téléphone.',
        'Touchez le bouton <b>« Ouvrir la page d\'import de Strava »</b> ci-dessous (ou tapez strava.com/upload/select dans Chrome) et connectez-vous à votre compte Strava.',
        'Si Chrome vous renvoie vers l\'appli Strava ou affiche une page réduite : menu <b>⋮</b> en haut à droite, cochez <b>« Version pour ordinateur »</b>.',
        'Touchez le bouton qui sert à <b>choisir un fichier</b>, puis <b>Téléchargements</b>, et sélectionnez le fichier <b>sortie-….fit</b>.',
        'Strava lit le fichier (quelques secondes). Donnez un titre si vous voulez, puis touchez <b>« Enregistrer et afficher »</b>. La sortie apparaît aussi dans l\'appli Strava.'],
      ['Touchez <b>« Enregistrer pour Strava »</b>, puis dans le menu de partage choisissez <b>« Enregistrer dans Fichiers »</b> et un dossier (par exemple Sur mon iPhone > Téléchargements).',
        'Ouvrez <b>Safari</b> à l\'adresse strava.com/upload/select (bouton ci-dessous) et connectez-vous.',
        'Si la page est réduite : bouton <b>aA</b> dans la barre d\'adresse, puis <b>« Demander le site pour ordinateur »</b>.',
        'Touchez le bouton qui sert à <b>choisir un fichier</b>, puis <b>Parcourir</b>, et sélectionnez le fichier <b>sortie-….fit</b>.',
        'Donnez un titre si vous voulez, puis <b>« Enregistrer et afficher »</b>.'],
      ['Cliquez sur <b>« Enregistrer pour Strava »</b> : le fichier va dans le dossier <b>Téléchargements</b>.',
        'Allez sur <b>strava.com</b> et connectez-vous.',
        'En haut à droite, cliquez sur le <b>« + »</b> (dans un rond orange), puis <b>« Importer une activité »</b>, puis <b>« Fichier »</b> dans la colonne de gauche. Ou plus simple : bouton ci-dessous.',
        'Cliquez sur le bouton qui sert à <b>choisir un fichier</b> et sélectionnez <b>sortie-….fit</b> dans Téléchargements (vous pouvez aussi le glisser sur la page).',
        'Donnez un titre si vous voulez, puis <b>« Enregistrer et afficher »</b>.'],
    ],
    tips: ['La sortie est déclarée <b>Vélo virtuel</b>, comme l\'exigent les règles de Strava : elle compte dans vos totaux, mais pas dans les classements des segments réels.', 'Ne changez pas la fin du nom du fichier (<b>.fit</b>).', 'Si Strava répond que l\'activité existe déjà (doublon), c\'est qu\'elle a déjà été importée.', 'Les boutons de Strava peuvent changer un peu de nom selon la version de leur site.', 'Envoi direct sans fichier : bientôt, avec le bouton « Envoyer sur Strava » quand il sera activé.'],
    tipsT: 'Bon à savoir', open: 'Ouvrir la page d\'import de Strava', close: 'Fermer',
  },
  en: {
    title: 'Import your ride into Strava',
    intro: 'The orange “Save for Strava” button creates a file of your ride (named <b>sortie-date-time.fit</b>) with route, speed, power, cadence and heart rate. It is enabled after a ride done with the smart trainer connected: finish it with <b>⏹ Finish</b>, then tap it. The Strava phone app cannot import a file, so we use the strava.com website in the browser.',
    tabs: ['Android', 'iPhone', 'Computer'],
    steps: [
      ['Tap <b>“Save for Strava”</b>: the file goes to the phone\'s <b>Downloads</b> folder.',
        'Tap <b>“Open Strava\'s upload page”</b> below (or type strava.com/upload/select in Chrome) and log in to Strava.',
        'If Chrome sends you to the Strava app or shows a reduced page: menu <b>⋮</b> top right, tick <b>“Desktop site”</b>.',
        'Tap the <b>choose file</b> button, then <b>Downloads</b>, and select the <b>sortie-….fit</b> file.',
        'Strava reads the file (a few seconds). Add a title if you like, then tap <b>“Save & View”</b>. The ride also shows up in the Strava app.'],
      ['Tap <b>“Save for Strava”</b>, then in the share menu choose <b>“Save to Files”</b> and a folder (e.g. On My iPhone > Downloads).',
        'Open <b>Safari</b> at strava.com/upload/select (button below) and log in.',
        'If the page is reduced: <b>aA</b> button in the address bar, then <b>“Request Desktop Website”</b>.',
        'Tap the <b>choose file</b> button, then <b>Browse</b>, and select the <b>sortie-….fit</b> file.',
        'Add a title if you like, then <b>“Save & View”</b>.'],
      ['Click <b>“Save for Strava”</b>: the file goes to your <b>Downloads</b> folder.',
        'Go to <b>strava.com</b> and log in.',
        'Top right, click the <b>“+”</b> (orange circle), then <b>“Upload activity”</b>, then <b>“File”</b> in the left column. Or simply use the button below.',
        'Click the <b>choose file</b> button and select <b>sortie-….fit</b> in Downloads (you can also drag it onto the page).',
        'Add a title if you like, then <b>“Save & View”</b>.'],
    ],
    tips: ['The ride is declared a <b>Virtual Ride</b>, as Strava\'s rules require: it counts in your totals, but not on real-world segment leaderboards.', 'Do not change the end of the file name (<b>.fit</b>).', 'If Strava says the activity already exists (duplicate), it has already been imported.', 'Strava\'s button names may vary slightly with their website version.', 'Direct upload without a file: coming soon, with the “Send to Strava” button once it is enabled.'],
    tipsT: 'Good to know', open: 'Open Strava\'s upload page', close: 'Close',
  },
};

export function openStravaHelp(lang) {
  const L = H[lang] || H.en;
  let el = document.getElementById('stvHelp');
  if (!el) { el = document.createElement('div'); el.id = 'stvHelp'; el.className = 'panel'; el.style.zIndex = 40; document.body.appendChild(el); }
  const os = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 1 : /Android/i.test(navigator.userAgent) ? 0 : 2;
  el.innerHTML = `<div class="card glass stvhelp"><h1>${L.title}</h1><p class="lab">${L.intro}</p>
    <div class="stvtabs">${L.tabs.map((n, i) => `<button type="button" data-i="${i}">${n}</button>`).join('')}</div>
    ${L.steps.map((st, i) => `<ol data-i="${i}" hidden>${st.map(s => `<li>${s}</li>`).join('')}</ol>`).join('')}
    <a class="stvopen" href="${UPLOAD}" target="_blank" rel="noopener">${L.open}</a>
    <details class="more"><summary>${L.tipsT}</summary><ul>${L.tips.map(s => `<li>${s}</li>`).join('')}</ul></details>
    <button type="button" class="stvclose">${L.close}</button></div>`;
  const show = (i) => { el.querySelectorAll('.stvtabs button').forEach(b => b.classList.toggle('on', +b.dataset.i === i)); el.querySelectorAll('ol').forEach(o => { o.hidden = +o.dataset.i !== i; }); };
  el.querySelectorAll('.stvtabs button').forEach(b => b.addEventListener('click', () => show(+b.dataset.i)));
  el.querySelector('.stvclose').addEventListener('click', () => { el.hidden = true; });
  show(os); el.hidden = false;
}
