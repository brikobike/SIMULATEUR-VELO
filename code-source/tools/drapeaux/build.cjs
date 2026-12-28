// Planche des drapeaux (src/assets/drapeaux.webp) + liste des codes (src/drapeaux-codes.js).
// Dessins : flag-icons (licence MIT, https://github.com/lipis/flag-icons). Usage : npm pack flag-icons, l'extraire, puis
//   node tools/drapeaux/build.cjs <dossier package de flag-icons>
// Chrome et Edge sous Windows n'affichent pas les drapeaux en émoji (« FR » à la place) : d'où ces images.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const W = 48, H = 36, COL = 16, src = process.argv[2], S = path.join(__dirname, '../../src');
const SANS = new Set(['aq', 'bv', 'hm', 'um', 'tf', 'io', 'gs', 'eu', 'un', 'ac', 'cp', 'dg', 'ea', 'ic', 'ta']);   // pas d'habitants ou pas un pays
const codes = fs.readdirSync(path.join(src, 'flags/4x3')).map(f => f.replace('.svg', '')).filter(c => /^[a-z]{2}$/.test(c) && !SANS.has(c)).sort();
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const L = codes.map(c => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(src, 'flags/4x3', c + '.svg')).toString('base64'));
  const u = await p.evaluate(async ({ L, W, H, COL }) => {
    const cv = document.createElement('canvas'); cv.width = COL * W; cv.height = Math.ceil(L.length / COL) * H; const g = cv.getContext('2d'); g.imageSmoothingQuality = 'high';
    for (let i = 0; i < L.length; i++) { const im = new Image(); im.src = L[i]; await im.decode(); g.drawImage(im, i % COL * W, (i / COL | 0) * H, W, H); }
    return cv.toDataURL('image/webp', 0.85);
  }, { L, W, H, COL });
  await b.close();
  const buf = Buffer.from(u.split(',')[1], 'base64'); fs.writeFileSync(path.join(S, 'assets/drapeaux.webp'), buf);
  fs.writeFileSync(path.join(S, 'drapeaux-codes.js'), `// fait par tools/drapeaux/build.cjs, ne pas modifier : ordre des drapeaux dans assets/drapeaux.webp (${COL} par ligne, ${W} × ${H})\nexport const CODES = '${codes.join(' ')}'.split(' '), COL = ${COL}, W = ${W}, H = ${H};\n`);
  console.log(codes.length, 'drapeaux,', buf.length, 'octets');
})();
