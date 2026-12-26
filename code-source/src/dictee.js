// Dictée vocale pour les cases de message du Briko-ride café (12.31, demande Patrick : ses copains qui roulent sur Mac
// suivent la sortie au café sur leur téléphone et veulent dicter leurs messages comme avec le 🎤 de la sortie).
// Ordre : dictée Google de l'appli Android (SimVelo.ecouter, seulement si l'appli la connaît), dictée du navigateur
// (Chrome Android, Safari iPhone), sinon on ouvre le clavier : son micro fait la dictée.

// café ouvert dans un cadre par-dessus le menu (12.20, autre fil) : l'appli Android ne s'injecte que dans la page
// principale, on y prend donc Capacitor et SIMVELO_APP (même origine).
const hote = () => { try { return window.parent !== window && window.parent.Capacitor ? window.parent : window; } catch (e) { return window; } };
const appli = () => { try { return window.SIMVELO_APP || (window.parent !== window && window.parent.SIMVELO_APP) || ''; } catch (e) { return window.SIMVELO_APP || ''; } };
function natifDispo() {
  const C = hote().Capacitor, P = C?.Plugins?.SimVelo;
  const hd = C?.PluginHeaders?.find?.((x) => x.name === 'SimVelo');
  if (hd) return hd.methods?.some((m) => m.name === 'ecouter') ? P : null;
  return typeof P?.ecouter === 'function' && appli() === 'android' ? P : null;
}
const navigateurSR = () => (appli() ? null : window.SpeechRecognition || window.webkitSpeechRecognition || null);

export const dicteeDispo = () => !!(natifDispo() || navigateurSR());

let enCours = null;   // { arreter }

// Écoute et rend le texte reconnu ('' si rien). onPartiel(texte) reçoit le texte provisoire (dictée du navigateur).
export function dicter({ lang = 'fr-FR', invite = 'Parlez…', onPartiel } = {}) {
  enCours?.arreter();
  const P = natifDispo();
  if (P) return new Promise((ok, ko) => {
    // si la fenêtre Google ne s'ouvre pas (la page ne perd jamais la main) en 4 s : échec, l'appelant ouvre le clavier
    let parti = false, fini = false; const vu = () => { parti = true; };
    const W = hote(); for (const w of new Set([window, W])) { w.addEventListener('blur', vu, { once: true }); w.document.addEventListener('pause', vu, { once: true }); w.document.addEventListener('visibilitychange', vu, { once: true }); }
    const w = setTimeout(() => { if (!parti && !fini) { fini = true; enCours = null; ko(new Error('la fenêtre de dictée ne s\'est pas ouverte')); } }, 4000);
    enCours = { arreter: () => { if (!fini) { fini = true; clearTimeout(w); enCours = null; ok(''); } } };
    P.ecouter({ lang, invite }).then((r) => { clearTimeout(w); if (!fini) { fini = true; enCours = null; ok((r?.texte || '').trim()); } },
      (e) => { clearTimeout(w); if (!fini) { fini = true; enCours = null; ko(e); } });
  });
  const SR = navigateurSR();
  if (!SR) return Promise.reject(new Error('pas de dictée'));
  return new Promise((ok, ko) => {
    const R = new SR(); let fin = '', bout = '', fini = false;
    const finir = (f) => { if (fini) return; fini = true; clearTimeout(st); enCours = null; f(); };
    R.lang = lang; R.interimResults = true; R.maxAlternatives = 1; R.continuous = false;
    R.onresult = (e) => { fin = ''; bout = ''; for (const r of e.results) (r.isFinal ? (fin += r[0].transcript) : (bout += r[0].transcript)); onPartiel?.((fin + bout).trim()); };
    R.onerror = (e) => finir(() => (e.error === 'no-speech' || e.error === 'aborted' ? ok('') : ko(new Error(e.error === 'not-allowed' ? 'micro refusé : autorisez-le pour ce site' : 'dictée : ' + e.error))));
    R.onend = () => finir(() => ok((fin || bout).trim()));
    const st = setTimeout(() => { try { R.stop(); } catch (e) {} }, 20000);
    enCours = { arreter: () => { try { R.stop(); } catch (e) {} } };
    try { R.start(); } catch (e) { finir(() => ko(e)); }
  });
}

// Bouton 🎤 pour une case de texte : le texte dicté s'ajoute à la case (on relit, puis Envoyer).
export function boutonDictee(h, champ, toast) {
  const b = h('button', { type: 'button', class: 'ghost micro', title: 'Dicter le message', 'aria-label': 'Dicter le message' }, '🎤');
  b.addEventListener('click', async () => {
    if (b.classList.contains('ecoute')) { enCours?.arreter(); return; }
    if (!dicteeDispo()) { champ.focus(); toast?.('Touchez le micro du clavier pour dicter.'); return; }
    const avant = champ.value.trim(), joindre = (x) => (avant && x ? avant + ' ' : avant) + x;
    b.classList.add('ecoute'); b.textContent = '⏺'; champ.dataset.ph ??= champ.placeholder; champ.placeholder = '🎤 Parlez…';
    try {
      const t = await dicter({ onPartiel: (x) => { champ.value = joindre(x); } });
      champ.value = joindre(t);
      if (!t) toast?.('Je n\'ai rien entendu.');
    } catch (e) {
      champ.value = avant; champ.focus();
      toast?.(/refusé/.test(e.message) ? e.message : 'Dictée indisponible : touchez le micro du clavier.');
    } finally {
      b.classList.remove('ecoute'); b.textContent = '🎤'; champ.placeholder = champ.dataset.ph;
    }
  });
  return b;
}
