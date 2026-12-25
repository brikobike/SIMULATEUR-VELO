// Journal des plantages : petit fichier texte gardé sur l'appareil (400 dernières lignes), que le testeur peut
// envoyer d'un appui (Partager / Copier / Télécharger). On y note les erreurs, les coupures Bluetooth,
// la perte du contexte 3D, et un « battement de cœur » toutes les 10 s pendant la sortie : si la page
// est rechargée alors que le dernier battement disait « en sortie », c'est que l'appli s'est arrêtée brutalement.
const KEY = 'simvelo:journal', ALIVE = 'simvelo:alive', MAX = 400;
let lines = null, lastMsg = '', lastAt = 0;
const pad = (n) => String(n).padStart(2, '0');
const stamp = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
function all() { if (!lines) { try { lines = JSON.parse(localStorage.getItem(KEY) || '[]'); } catch (e) { lines = []; } } return lines; }
function store() { try { localStorage.setItem(KEY, JSON.stringify(lines.slice(-MAX))); } catch (e) { lines = lines.slice(-100); try { localStorage.setItem(KEY, JSON.stringify(lines)); } catch (e2) {} } }

export function jlog(type, msg = '') {
  msg = String(msg).replace(/\s+/g, ' ').slice(0, 400);
  const now = Date.now();
  if (type + msg === lastMsg && now - lastAt < 5000) return;   // même erreur à chaque image : une seule ligne
  lastMsg = type + msg; lastAt = now;
  all().push(`${stamp()} · ${type} · ${msg}`); if (lines.length > MAX) lines.splice(0, lines.length - MAX);
  store();
}
export function journalText(head = '') { return (head ? head + '\n' : '') + all().join('\n'); }
export function journalClear() { lines = []; store(); }
export const journalCount = () => all().length;

// battement de cœur pendant la sortie (info = { km, ver, q, fps, … })
export function alive(riding, info = {}) {
  try {
    if (!riding) { localStorage.removeItem(ALIVE); return; }
    const m = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) + '/' + Math.round(performance.memory.jsHeapSizeLimit / 1048576) + ' Mo' : '';
    localStorage.setItem(ALIVE, JSON.stringify({ t: Date.now(), vis: document.visibilityState, mem: m, ...info }));
  } catch (e) {}
}
// au lancement : la page précédente s'est-elle arrêtée en pleine sortie ? (renvoie l'info, ou null)
export function checkCrash() {
  let o = null; try { o = JSON.parse(localStorage.getItem(ALIVE) || 'null'); localStorage.removeItem(ALIVE); } catch (e) {}
  if (!o || Date.now() - o.t > 24 * 3600e3) return null;
  const ago = Math.round((Date.now() - o.t) / 1000);
  jlog(o.closed ? 'ARRÊT' : 'PLANTAGE', `${o.closed ? 'page fermée pendant la sortie (par le cycliste ou par le téléphone pour libérer de la mémoire)' : 'l\'appli s\'est arrêtée brutalement en pleine sortie'} (dernier signe de vie il y a ${ago} s, à ${stamp(new Date(o.t))}) · km ${o.km} · version ${o.ver} · qualité ${o.q} · ${o.fps} i/s · page ${o.vis === 'hidden' ? 'en arrière-plan' : 'à l\'écran'}${o.mem ? ' · mémoire ' + o.mem : ''}${o.bt ? ' · ' + o.bt : ''}`);
  return o;
}
// erreurs JavaScript et perte du contexte 3D
export function hookErrors(canvas) {
  addEventListener('error', (e) => jlog('ERREUR', (e.message || e.error) + (e.filename ? ` (${String(e.filename).split('/').pop()}:${e.lineno}:${e.colno})` : '') + (e.error?.stack ? ' · ' + String(e.error.stack).split('\n').slice(1, 4).join(' ') : '')));
  addEventListener('unhandledrejection', (e) => jlog('ERREUR', 'promesse : ' + (e.reason && (e.reason.message || e.reason)) + (e.reason?.stack ? ' · ' + String(e.reason.stack).split('\n').slice(1, 3).join(' ') : '')));
  canvas?.addEventListener('webglcontextlost', () => jlog('3D', 'contexte WebGL perdu (mémoire graphique saturée ou appli mise en veille)'));
  canvas?.addEventListener('webglcontextrestored', () => jlog('3D', 'contexte WebGL rétabli'));
  addEventListener('pagehide', (e) => {
    jlog('PAGE', e.persisted ? 'mise en cache (arrière-plan)' : 'fermée');
    try { const o = JSON.parse(localStorage.getItem(ALIVE) || 'null'); if (o) localStorage.setItem(ALIVE, JSON.stringify({ ...o, closed: Date.now() })); } catch (err) {}
  });
  document.addEventListener('visibilitychange', () => {
    jlog('PAGE', document.hidden ? 'passée en arrière-plan' : 'revenue à l\'écran');
    // appli balayée par le cycliste : elle passe d'abord en arrière-plan ; à ne pas confondre avec un arrêt brutal à l'écran
    try { const o = JSON.parse(localStorage.getItem(ALIVE) || 'null'); if (o) localStorage.setItem(ALIVE, JSON.stringify({ ...o, vis: document.visibilityState })); } catch (err) {}
  });
}
