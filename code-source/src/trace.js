// 12.11 (Patrick : « importer les traces directement d'un compteur Garmin, Coros, Wahoo ou Hammerhead ») :
// lit une sortie ou un parcours tel que le compteur l'enregistre et en fait un GPX, que la conversion connaît déjà.
//   .fit (Garmin, Wahoo, COROS, Hammerhead), .tcx, .gpx, seuls ou compressés (.zip de Garmin Connect, .gz)
// Rien ne change côté serveur : il reçoit toujours un GPX.
export const FORMATS_TRACE = '.gpx,.fit,.tcx,.zip,.gz,application/gpx+xml,application/vnd.ant.fit,application/vnd.garmin.tcx+xml,application/zip,application/gzip';
const MAXI = 80e6;   // taille décompressée la plus grande acceptée (une sortie de 24 h fait moins de 10 Mo)
const EPOQUE_FIT = 631065600;   // les compteurs comptent les secondes depuis le 31/12/1989

const estFIT = (o) => o.length > 14 && o[8] === 0x2e && o[9] === 0x46 && o[10] === 0x49 && o[11] === 0x54;
const xml = (v) => v.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/[\u0000-\u001f]/g, '');

async function decompresser(octets, format) {
  const l = new Blob([octets]).stream().pipeThrough(new DecompressionStream(format)).getReader(), bouts = []; let n = 0;
  for (;;) { const { done, value } = await l.read(); if (done) break; n += value.length; if (n > MAXI) { l.cancel(); throw new Error('Ce fichier est trop gros.'); } bouts.push(value); }
  const r = new Uint8Array(n); n = 0; for (const b of bouts) { r.set(b, n); n += b.length; } return r;
}
// premier fichier de trace d'un .zip (lu par le répertoire de fin, seul endroit où les tailles sont sûres)
async function dezipper(o) {
  const v = new DataView(o.buffer, o.byteOffset, o.length); let f = o.length - 22;
  while (f >= 0 && v.getUint32(f, true) !== 0x06054b50) f--;
  if (f < 0) throw new Error('Ce fichier .zip est abîmé.');
  let p = v.getUint32(f + 16, true);
  for (let i = v.getUint16(f + 10, true); i > 0 && p + 46 <= o.length && v.getUint32(p, true) === 0x02014b50; i--) {
    const methode = v.getUint16(p + 10, true), taille = v.getUint32(p + 20, true), ln = v.getUint16(p + 28, true), loc = v.getUint32(p + 42, true);
    const nom = new TextDecoder().decode(o.subarray(p + 46, p + 46 + ln));
    p += 46 + ln + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!/\.(fit|gpx|tcx)$/i.test(nom) || /(^|\/)(\._|__MACOSX)/.test(nom)) continue;
    const d = loc + 30 + v.getUint16(loc + 26, true) + v.getUint16(loc + 28, true), brut = o.subarray(d, d + taille);
    return [methode === 0 ? brut : await decompresser(brut, 'deflate-raw'), nom.split('/').pop()];
  }
  throw new Error('Ce fichier .zip ne contient pas de sortie (.fit, .gpx ou .tcx).');
}

// Format FIT : des messages décrits par des « définitions ». On ne garde que les positions (message 20), le nom d'un parcours (31).
export function lireFIT(o) {
  const v = new DataView(o.buffer, o.byteOffset, o.length), pts = []; let nom = '', debut = 0;
  for (let base = 0; base + 14 <= o.length && estFIT(o.subarray(base));) {   // plusieurs enregistrements peuvent se suivre
    const tete = o[base], fin = Math.min(o.length, base + tete + v.getUint32(base + 4, true)), defs = {};
    let p = base + tete;
    while (p < fin) {
      const h = o[p++]; let d;
      if (!(h & 0x80) && (h & 0x40)) {   // définition
        if (p + 5 > fin) break;
        const le = o[p + 1] === 0; d = { le, num: v.getUint16(p + 2, le), ch: {}, taille: 0 };
        let n = o[p + 4]; p += 5;
        if (p + n * 3 > fin) break;
        for (; n > 0; n--, p += 3) { d.ch[o[p]] = [d.taille, o[p + 1]]; d.taille += o[p + 1]; }
        if (h & 0x20) { n = o[p++]; if (p + n * 3 > fin) break; for (; n > 0; n--, p += 3) d.taille += o[p + 1]; }   // champs ajoutés par des applis du compteur
        defs[h & 15] = d; continue;
      }
      d = defs[h & 0x80 ? (h >> 5) & 3 : h & 15];
      if (!d || p + d.taille > fin) break;   // fichier coupé (compteur éteint en route) : on garde ce qui précède
      const lire = (c, t) => { const x = d.ch[c]; return x && x[1] === t ? (t === 4 ? v.getUint32(p + x[0], d.le) : v.getUint16(p + x[0], d.le)) : null; };
      if (d.num === 20) {
        const la = lire(0, 4), lo = lire(1, 4), quand = lire(253, 4);
        if (quand && quand !== 0xffffffff && !debut) debut = quand;
        if (la !== null && lo !== null && la !== 0x7fffffff && lo !== 0x7fffffff && (la || lo)) {
          const h1 = lire(78, 4), h2 = lire(2, 2), alt = h1 !== null && h1 !== 0xffffffff ? h1 : h2 !== null && h2 !== 0xffff ? h2 : NaN;
          const lat = (la | 0) * 180 / 2 ** 31, lon = (lo | 0) * 180 / 2 ** 31;
          if (Math.abs(lat) <= 90) pts.push([lat, lon, alt / 5 - 500]);
        }
      } else if (d.num === 31 && d.ch[5]) nom = new TextDecoder().decode(o.subarray(p + d.ch[5][0], p + d.ch[5][0] + d.ch[5][1])).split('\0')[0].trim();
      p += d.taille;
    }
    base = fin + 2;
  }
  return { nom, debut: debut ? new Date((debut + EPOQUE_FIT) * 1000) : null, pts };
}

function lireTCX(texte) {
  const doc = new DOMParser().parseFromString(texte, 'application/xml'), pts = [];
  const val = (n, t) => { const e = n.getElementsByTagName(t)[0]; return e ? parseFloat(e.textContent) : NaN; };
  for (const n of doc.getElementsByTagName('Trackpoint')) { const la = val(n, 'LatitudeDegrees'), lo = val(n, 'LongitudeDegrees'); if (isFinite(la) && isFinite(lo) && (la || lo)) pts.push([la, lo, val(n, 'AltitudeMeters')]); }
  const c = doc.getElementsByTagName('Course')[0], q = new Date(doc.getElementsByTagName('Time')[0]?.textContent || NaN);
  return { nom: c?.getElementsByTagName('Name')[0]?.textContent.trim() || '', debut: isNaN(q) ? null : q, pts };
}

// « 18234567_ACTIVITY.fit » ou « 2026-12-25-081200-ELEMNT BOLT.fit » ne disent rien : on préfère la date de la sortie
const MOTS_COMPTEUR = /activity|elemnt|bolt|roam|wahoo|karoo|hammerhead|coros|garmin|edge|dura|cycling|ride|road|fit|gmt|utc/gi;
function nommer(tr, fichier, t) {
  if (tr.nom) return tr.nom;
  const b = fichier.replace(/\.(gz|zip)$/i, '').replace(/\.\w+$/, '').trim();
  if (!tr.debut || /\p{L}{3}/u.test(b.replace(MOTS_COMPTEUR, ' '))) return b || 'Parcours';
  const x = tr.debut, z = (n) => String(n).padStart(2, '0');
  return t('Sortie du {d}', { d: `${z(x.getDate())}-${z(x.getMonth() + 1)}-${x.getFullYear()} ${z(x.getHours())}h${z(x.getMinutes())}` });
}

// → { texte: GPX, nom: 'xxx.gpx' }. Un vrai GPX ressort tel quel.
export async function enGPX(tampon, fichier = '', t = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => v[k])) {
  let o = new Uint8Array(tampon);
  if (o[0] === 0x1f && o[1] === 0x8b) { o = await decompresser(o, 'gzip'); fichier = fichier.replace(/\.gz$/i, ''); }
  if (o[0] === 0x50 && o[1] === 0x4b && o[2] === 3 && o[3] === 4) [o, fichier] = await dezipper(o);
  let tr;
  if (estFIT(o)) tr = lireFIT(o);
  else {
    const texte = new TextDecoder().decode(o);
    if (!/<TrainingCenterDatabase[\s>]/.test(texte.slice(0, 2000))) return { texte, nom: fichier };
    tr = lireTCX(texte);
  }
  if (tr.pts.length < 2) throw new Error('Cette sortie n\'a pas de position GPS (sortie sur home-trainer, ou GPS coupé) : il n\'y a pas de route à reproduire.');
  const nom = nommer(tr, fichier, t);
  return { nom: nom.replace(/[\\/:*?"<>|]/g, '-') + '.gpx',
    texte: `<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="BRIKO-RIDE ULTRA" xmlns="http://www.topografix.com/GPX/1/1"><trk><name>${xml(nom)}</name><trkseg>\n`
      + tr.pts.map((p) => `<trkpt lat="${p[0].toFixed(6)}" lon="${p[1].toFixed(6)}">${isFinite(p[2]) ? `<ele>${p[2].toFixed(1)}</ele>` : ''}</trkpt>`).join('\n') + '\n</trkseg></trk></gpx>\n' };
}
