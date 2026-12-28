// Icône adaptative Android (fond sombre jusqu'au bord, sans contour blanc) et écrans de démarrage
// Android 12+ / iPhone, dessinés depuis le logo SVG. Usage : node android-app/icones-demarrage.cjs logo.svg
// (police « Inter Display » et Playwright nécessaires)
const fs = require('fs'), path = require('path'), { chromium } = require('playwright');
const FOND = '#0c1418', RES = path.join(__dirname, 'android/app/src/main/res'), IOS = path.join(__dirname, '../ios-app');
let logo = fs.readFileSync(process.argv[2], 'utf8').replace(/<metadata>[\s\S]*?<\/metadata>/, '');
// sans le cadre carré : montagnes entières, fond transparent
logo = logo.slice(logo.indexOf('<g transform='), logo.lastIndexOf('</g>'));
// icône : montagnes prolongées pour qu'elles touchent les bords quelle que soit la forme du téléphone
const large = logo.replace(/points="-60,400/g, 'points="-140,400').replace(/600,400"/g, '680,400"');
// taille : côté de l'image ; part : largeur du logo (512 unités) dans l'image ; dy : décalage vertical en unités
const svg = (dessin, part, dy, fond) => {
  const v = 512 / part, o = 256 - v / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%" viewBox="${o} ${o + dy} ${v} ${v}">` +
    (fond ? `<rect x="${o}" y="${o + dy}" width="${v}" height="${v}" fill="${fond}"/>` : '') + dessin + '</svg>';
};
(async () => {
  const b = await chromium.launch(), p = await b.newPage();
  const png = async (fichier, taille, s) => {
    fs.mkdirSync(path.dirname(fichier), { recursive: true });
    await p.setViewportSize({ width: taille, height: taille });
    await p.setContent(`<body style="margin:0;height:100vh;display:grid;background:transparent">${s}</body>`);
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: fichier, omitBackground: true });
  };
  const DPI = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [d, k] of Object.entries(DPI)) {
    await png(`${RES}/mipmap-${d}/ic_launcher_foreground.png`, 108 * k, svg(large, 62 / 108, 25));
    // écran de démarrage Android 12+ : 288 dp, seul le rond central de 192 dp est visible
    await png(`${RES}/drawable-${d}/splash_logo.png`, 288 * k, svg(logo, 158 / 288, 25));
  }
  // 2400 px : iOS refuse une image de démarrage qui dépasse 25 Mo en mémoire
  if (fs.existsSync(IOS)) await png(`${IOS}/demarrage-2400.png`, 2400, svg(logo, 900 / 2400, 25, FOND));
  await b.close();
})();
