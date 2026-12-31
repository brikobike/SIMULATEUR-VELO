// Fabrique serveur/pays-ip.bin (adresse -> pays) et serveur/pays.json (noms français, drapeaux).
// Sources, à télécharger dans un dossier à part (npm pack puis tar) :
//   @ip-location-db/geo-whois-asn-country (CC0) et country-flag-icons (MIT, dossier 3x2).
// Usage : node serveur/outils/pays.cjs <dossier geo-whois…> <dossier 3x2>
// pays-ip.bin : "BRPAYS1\n", n4 u32, n6 u32, codes (256 x 2 lettres), débuts IPv4 (u32), leurs pays (u8), débuts IPv6 (48 bits), leurs pays (u8). Gros-boutiste.
const fs = require('fs'), path = require('path');
const [geo, drap] = process.argv.slice(2), ici = path.join(__dirname, '..');
const codes = ['??'], no = new Map([['??', 0]]);
const num = cc => { if (!/^[A-Z]{2}$/.test(cc)) return 0; if (!no.has(cc)) { no.set(cc, codes.length); codes.push(cc); } return no.get(cc); };
function lire(f, decal) {
  const L = [[0n, 0]]; let fin = -1n;
  const pose = (d, p) => { const a = L[L.length - 1]; if (a[0] === d) a[1] = p; else L.push([d, p]); };
  for (const l of fs.readFileSync(path.join(geo, f), 'utf8').split('\n')) {
    const [a, b, cc] = l.trim().split(','); if (!cc) continue;
    const d = BigInt(a) >> decal, e = BigInt(b) >> decal;
    if (d < fin) continue;                       // plus petit qu'un bloc /48 : le premier pays est gardé
    if (d > fin) pose(fin < 0n ? 0n : fin, 0);   // trou : pays inconnu
    pose(d, num(cc)); fin = e + 1n;
  }
  pose(fin, 0);
  return L.filter((x, i) => !i || x[1] !== L[i - 1][1]);
}
const v4 = lire('geo-whois-asn-country-ipv4-num.csv', 0n), v6 = lire('geo-whois-asn-country-ipv6-num.csv', 80n);
if (v4[v4.length - 1][0] > 0xffffffffn) v4.pop();
const b = Buffer.alloc(8 + 8 + 512 + v4.length * 5 + v6.length * 7);
b.write('BRPAYS1\n'); b.writeUInt32BE(v4.length, 8); b.writeUInt32BE(v6.length, 12); codes.forEach((c, i) => b.write(c, 16 + 2 * i));
let p = 528; for (const x of v4) p = b.writeUInt32BE(Number(x[0]), p); for (const x of v4) p = b.writeUInt8(x[1], p);
for (const x of v6) p = b.writeUIntBE(Number(x[0]), p, 6); for (const x of v6) p = b.writeUInt8(x[1], p);
fs.writeFileSync(path.join(ici, 'pays-ip.bin'), b);
const noms = new Intl.DisplayNames('fr', { type: 'region' }), P = {};
for (const c of codes.slice(1).sort()) { const f = path.join(drap, c + '.svg'); P[c] = [noms.of(c), fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim() : '']; }
fs.writeFileSync(path.join(ici, 'pays.json'), JSON.stringify(P));
console.log(v4.length, 'plages IPv4,', v6.length, 'IPv6,', codes.length - 1, 'pays,', b.length, 'octets ; sans drapeau :', Object.keys(P).filter(c => !P[c][1]).join(' '));
