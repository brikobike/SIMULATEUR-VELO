const fs = require('fs'), crypto = require('crypto');
// 4 tronçons fabriqués avec le Cap Corse découpé (décor de Siblas : seule la carte compte)
async function troncons() {
  const src = fs.readFileSync(__dirname + '/../../src/pack.js', 'utf8').replace(/^import .*$/gm, 'const t = (s) => s;') + '\nexport { keyBytes };';
  const M = await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'));
  const { DEFAULT_GPX } = await import('data:text/javascript;base64,' + fs.readFileSync(__dirname + '/../../src/defaultRoute.js').toString('base64'));
  const f = fs.readFileSync(__dirname + '/packs/siblas.simvelo'), c = Buffer.from(await M.unwrapPack(f.buffer.slice(f.byteOffset, f.byteOffset + f.length)));
  const L = c.readUInt32LE(8), H0 = JSON.parse(c.subarray(12, 12 + L)), fin = c.subarray(12 + L), P = DEFAULT_GPX.pts, cum = [0];
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i]; cum.push(cum[i - 1] + Math.hypot((b[0] - a[0]) * 110540, (b[1] - a[1]) * 111320 * Math.cos(b[0] * Math.PI / 180)) / 1000); }
  const tot = cum[cum.length - 1], pas = tot / 4;
  return [1, 2, 3, 4].map(n => {
    const i0 = cum.findIndex(k => k >= (n - 1) * pas), i1 = n === 4 ? P.length : cum.findIndex(k => k >= n * pas + 1);   // 1 km de recouvrement
    const H = JSON.parse(JSON.stringify(H0)); H.name = `Grand tour (${n}/4)`; H.serie = { id: 'gc1', n, total: 4, km0: cum[i0], km_total: tot, nom: 'Grand tour' };
    H.route = { name: H.name, pts: P.slice(i0, i1) }; for (const k of ['places', 'landmarks', 'lakes', 'roads', 'rails']) delete H[k];
    let len = 0, j; for (let k = 0; k < 6; k++) { for (const s of Object.keys(H0.sections)) if (H0.sections[s]) H.sections[s].offset = H0.sections[s].offset + len - L; j = Buffer.from(JSON.stringify(H)); if (j.length === len) break; len = j.length; }
    const t = Buffer.alloc(12); t.write('SIMVELO1'); t.writeUInt32LE(len, 8);
    const iv = crypto.randomBytes(12), a = crypto.createCipheriv('aes-256-gcm', Buffer.from(M.keyBytes()), iv);
    return { name: `gt-${n}.simvelo`, mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from('SIMVELO2'), iv, a.update(Buffer.concat([t, j, fin])), a.final(), a.getAuthTag()]) };
  });
}
module.exports = troncons;
