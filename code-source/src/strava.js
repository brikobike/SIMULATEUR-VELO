// Envoi automatique des sorties sur Strava. Le code secret de l'appli Strava reste sur le serveur de Patrick
// (serveur/strava.py, /api/strava/…), activé dès que /api/sante répond "strava": true.
// Un autre relais (ancien worker Cloudflare, tools/strava-relay/) reste possible avec ?stravaRelay=<adresse>.
const K = 'simvelo:strava';
export const DEFAULT_RELAY = '';
let srvRelay = '';
try { srvRelay = localStorage.getItem(K + 'Srv') || ''; } catch (e) {}
// appelé après /api/sante : serveur = adresse du serveur si l'envoi Strava y est réglé, sinon ''
export function stravaServeur(serveur) {
  srvRelay = serveur ? serveur.replace(/\/$/, '') + '/api/strava' : '';
  try { srvRelay ? localStorage.setItem(K + 'Srv', srvRelay) : localStorage.removeItem(K + 'Srv'); } catch (e) {}
}
export function relayUrl() {
  const q = new URLSearchParams(location.search).get('stravaRelay');
  if (q) try { localStorage.setItem(K + 'Relay', q); } catch (e) {}
  try { return (localStorage.getItem(K + 'Relay') || DEFAULT_RELAY || srvRelay).replace(/\/$/, ''); } catch (e) { return DEFAULT_RELAY || srvRelay; }
}
const load = () => { try { return JSON.parse(localStorage.getItem(K)) || null; } catch (e) { return null; } };
const save = (t) => { try { t ? localStorage.setItem(K, JSON.stringify(t)) : localStorage.removeItem(K); } catch (e) {} };

export const strava = {
  get available() { return !!relayUrl(); },
  get connected() { return !!load(); },
  get athlete() { return load()?.athlete || ''; },
  // au retour de Strava, les jetons arrivent dans l'adresse (#strava=…)
  catchReturn() {
    const m = /[#&]strava=([^&]+)/.exec(location.hash), e = /[#&]strava_error=([^&]+)/.exec(location.hash);
    if (m) { try { save(JSON.parse(atob(decodeURIComponent(m[1])))); } catch (err) {} }
    if (m || e) history.replaceState(null, '', location.pathname + location.search);
    return m ? 'ok' : e ? 'refus' : null;
  },
  connect() { location.href = relayUrl() + '/auth?return=' + encodeURIComponent(location.origin + location.pathname + location.search); },
  disconnect() { save(null); },
  async token() {
    let t = load(); if (!t) throw new Error('non connecté');
    if (t.expires_at * 1000 < Date.now() + 120000) {
      const r = await fetch(relayUrl() + '/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: t.refresh_token }) });
      const d = await r.json(); if (!r.ok) { if (r.status < 500) save(null); throw new Error(d.error || 'jeton refusé'); }
      t = { ...t, ...d, athlete: d.athlete || t.athlete }; save(t);
    }
    return t.access_token;
  },
  // envoie le .tcx ; onstep(texte) suit l'avancement ; renvoie l'adresse de l'activité créée
  async upload(tcx, fileName, name, onstep = () => {}) {
    const tok = await this.token(), H = { Authorization: 'Bearer ' + tok };
    const f = new FormData();
    f.append('file', new Blob([tcx], { type: 'application/octet-stream' }), fileName);
    f.append('data_type', 'fit'); f.append('name', name); f.append('trainer', '1'); f.append('external_id', fileName);
    onstep('envoi');
    let r = await fetch(relayUrl() + '/upload', { method: 'POST', headers: H, body: f });
    let d = await r.json(); if (!r.ok) throw new Error(d.message || d.error || 'envoi refusé');
    for (let i = 0; i < 30 && !d.activity_id && !d.error; i++) {
      onstep('traitement'); await new Promise(res => setTimeout(res, 2000));
      r = await fetch(relayUrl() + '/upload/' + d.id, { headers: H }); d = await r.json();
    }
    if (d.error) throw new Error(d.error);
    if (!d.activity_id) throw new Error('Strava traite encore la sortie : elle apparaîtra dans quelques minutes');
    try { await fetch(relayUrl() + '/activity/' + d.activity_id, { method: 'POST', headers: H, body: JSON.stringify({ sport_type: 'VirtualRide', trainer: true }) }); } catch (e) {}
    return 'https://www.strava.com/activities/' + d.activity_id;
  },
};
