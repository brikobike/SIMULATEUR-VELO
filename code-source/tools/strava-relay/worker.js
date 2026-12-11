// Relais Strava pour le simulateur (Cloudflare Worker, offre gratuite).
// Il garde le code secret de l'appli Strava et transmet les envois de sorties.
// Variables à définir dans Cloudflare : STRAVA_CLIENT_ID, STRAVA_CLIENT_SECRET (secret),
// ALLOWED_ORIGIN (ex. https://brikobike.github.io).
const API = 'https://www.strava.com';

function cors(env, res) {
  const h = new Headers(res.headers);
  h.set('Access-Control-Allow-Origin', env.ALLOWED_ORIGIN || '*');
  h.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
  h.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  return new Response(res.body, { status: res.status, headers: h });
}
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'Content-Type': 'application/json' } });
const okReturn = (env, url) => { try { const u = new URL(url); return !env.ALLOWED_ORIGIN || u.origin === env.ALLOWED_ORIGIN; } catch { return false; } };

async function tokenCall(env, params) {
  const r = await fetch(API + '/oauth/token', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ client_id: env.STRAVA_CLIENT_ID, client_secret: env.STRAVA_CLIENT_SECRET, ...params }) });
  const d = await r.json();
  if (!r.ok) throw new Error(d.message || 'Strava a refusé');
  return { access_token: d.access_token, refresh_token: d.refresh_token, expires_at: d.expires_at, athlete: d.athlete ? d.athlete.firstname : undefined };
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return cors(env, new Response(null, { status: 204 }));
    try {
      // 1. le simulateur envoie l'utilisateur ici pour autoriser l'accès à Strava
      if (url.pathname === '/auth') {
        const back = url.searchParams.get('return') || '';
        if (!okReturn(env, back)) return new Response('Adresse de retour refusée', { status: 400 });
        const a = new URL(API + '/oauth/authorize');
        a.search = new URLSearchParams({ client_id: env.STRAVA_CLIENT_ID, response_type: 'code', approval_prompt: 'auto',
          scope: 'activity:write', redirect_uri: url.origin + '/callback', state: back });
        return Response.redirect(a.toString(), 302);
      }
      // 2. Strava revient ici avec un code : on l'échange contre les jetons et on retourne au simulateur
      if (url.pathname === '/callback') {
        const back = url.searchParams.get('state') || '';
        if (!okReturn(env, back)) return new Response('Adresse de retour refusée', { status: 400 });
        const err = url.searchParams.get('error');
        if (err) return Response.redirect(back + '#strava_error=' + encodeURIComponent(err), 302);
        let tok;
        try { tok = await tokenCall(env, { code: url.searchParams.get('code'), grant_type: 'authorization_code' }); }
        catch (e) { return Response.redirect(back + '#strava_error=' + encodeURIComponent(e.message), 302); }   // ex. limite d'athlètes atteinte
        return Response.redirect(back + '#strava=' + encodeURIComponent(btoa(JSON.stringify(tok))), 302);
      }
      // 3. renouvellement du jeton (il expire au bout de 6 h)
      if (url.pathname === '/refresh' && req.method === 'POST') {
        const { refresh_token } = await req.json();
        return cors(env, json(await tokenCall(env, { refresh_token, grant_type: 'refresh_token' })));
      }
      // 4. envoi d'une sortie (.tcx) et suivi de son traitement
      if (url.pathname === '/upload' && req.method === 'POST') {
        const r = await fetch(API + '/api/v3/uploads', { method: 'POST', headers: { Authorization: req.headers.get('Authorization') || '' }, body: await req.formData() });
        return cors(env, new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json' } }));
      }
      const m = /^\/upload\/(\d+)$/.exec(url.pathname);
      if (m && req.method === 'GET') {
        const r = await fetch(API + '/api/v3/uploads/' + m[1], { headers: { Authorization: req.headers.get('Authorization') || '' } });
        return cors(env, new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json' } }));
      }
      const ma = /^\/activity\/(\d+)$/.exec(url.pathname);
      if (ma && req.method === 'POST') {   // passer l'activité en « Vélo virtuel »
        const r = await fetch(API + '/api/v3/activities/' + ma[1], { method: 'PUT', headers: { Authorization: req.headers.get('Authorization') || '', 'Content-Type': 'application/json' }, body: await req.text() });
        return cors(env, new Response(await r.text(), { status: r.status, headers: { 'Content-Type': 'application/json' } }));
      }
      return cors(env, json({ ok: true, service: 'relais Strava du simulateur vélo' }));
    } catch (e) { return cors(env, json({ error: String(e.message || e) }, 500)); }
  },
};
