// Mot de passe du certificat Developer ID chiffré dans le dépôt (build/developer-id.p12.enc).
// Il est tiré du secret ASC_KEY_P8 (clé privée App Store Connect, jamais publiée) : sans ce secret, le fichier
// chiffré est inutilisable. Affiche le mot de passe sur la sortie standard (à masquer dans les journaux).
const crypto = require('crypto');
const p8 = (process.env.ASC_KEY_P8 || '').replace(/\\n/g, '\n').replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
if (p8.length < 100) { console.error('secret ASC_KEY_P8 absent ou trop court'); process.exit(1); }
process.stdout.write(crypto.createHash('sha256').update('briko-ride-ultra|developer-id|' + p8).digest('hex'));
