// Petit client de l'API App Store Connect (clé API d'équipe, jeton ES256), utilisé par les workflows Mac.
// Variables : ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_P8 (contenu du fichier .p8, avec ou sans lignes BEGIN/END).
// Usage :
//   node asc.js lister                   -> certificats Developer ID existants (nom, type, date d'expiration)
//   node asc.js creer <fichier.csr> <sortie.cer>  -> crée un certificat Developer ID Application
const crypto = require('crypto');
const fs = require('fs');

function cleP8() {
  let t = (process.env.ASC_KEY_P8 || '').trim().replace(/\\n/g, '\n');
  if (!t) throw new Error('secret ASC_KEY_P8 vide');
  if (!t.includes('BEGIN')) t = `-----BEGIN PRIVATE KEY-----\n${t.replace(/\s+/g, '').match(/.{1,64}/g).join('\n')}\n-----END PRIVATE KEY-----`;
  return crypto.createPrivateKey(t);
}
function jeton() {
  const kid = (process.env.ASC_KEY_ID || '').trim(), iss = (process.env.ASC_ISSUER_ID || '').trim();
  if (!kid || !iss) throw new Error('secrets ASC_KEY_ID / ASC_ISSUER_ID manquants');
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const corps = `${b64({ alg: 'ES256', kid, typ: 'JWT' })}.${b64({ iss, iat: now, exp: now + 1100, aud: 'appstoreconnect-v1' })}`;
  const sig = crypto.sign('sha256', Buffer.from(corps), { key: cleP8(), dsaEncoding: 'ieee-p1363' });
  return `${corps}.${sig.toString('base64url')}`;
}
async function api(chemin, opts = {}) {
  const r = await fetch(`https://api.appstoreconnect.apple.com${chemin}`, {
    ...opts, headers: { Authorization: `Bearer ${jeton()}`, 'Content-Type': 'application/json', ...(opts.headers || {}) },
  });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) {
    const det = (j && j.errors || []).map(e => `${e.status} ${e.code} : ${e.title} — ${e.detail}`).join('\n') || t.slice(0, 500);
    throw new Error(`App Store Connect ${opts.method || 'GET'} ${chemin} -> ${r.status}\n${det}`);
  }
  return j;
}
const TYPES = ['DEVELOPER_ID_APPLICATION_G2', 'DEVELOPER_ID_APPLICATION'];
async function lister() {
  const j = await api(`/v1/certificates?limit=200&filter[certificateType]=${TYPES.join(',')}`);
  return j.data.map(c => ({ id: c.id, nom: c.attributes.name, type: c.attributes.certificateType, expire: c.attributes.expirationDate }));
}
async function creer(csrFichier, sortie) {
  const csr = fs.readFileSync(csrFichier, 'utf8');
  let derniere = null;
  for (const type of TYPES) {
    try {
      const j = await api('/v1/certificates', { method: 'POST', body: JSON.stringify({ data: { type: 'certificates', attributes: { csrContent: csr, certificateType: type } } }) });
      fs.writeFileSync(sortie, Buffer.from(j.data.attributes.certificateContent, 'base64'));
      console.log(`certificat créé : ${j.data.attributes.name} (${type}), expire le ${j.data.attributes.expirationDate}`);
      return;
    } catch (e) { derniere = e; console.log(`essai ${type} refusé :\n${e.message}`); }
  }
  throw derniere;
}
(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'lister') console.log(JSON.stringify(await lister(), null, 2));
  else if (cmd === 'creer') await creer(a, b);
  else throw new Error('commande inconnue');
})().catch(e => { console.error(e.message); process.exit(1); });
