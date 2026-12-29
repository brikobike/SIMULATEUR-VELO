// Heure du lieu du parcours : fuseau horaire réel (donné par Open-Meteo, retenu pour chaque lieu) ou, sans réseau, estimé.
const KEY = 'simvelo:fuseaux';
const cle = (lat, lon) => (Math.round(lat * 5) / 5).toFixed(1) + ',' + (Math.round(lon * 5) / 5).toFixed(1);   // cases d'environ 20 km
const lire = () => { try { return JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { return {}; } };
export const fuseauAppareil = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch (e) { return 'UTC'; } };
export function fuseauValide(tz) { try { return !!tz && !!new Intl.DateTimeFormat('fr', { timeZone: tz }); } catch (e) { return false; } }

export const fuseauConnu = (lat, lon) => { const z = lire()[cle(lat, lon)]; return fuseauValide(z) ? z : null; };
export function retenirFuseau(lat, lon, tz) {
  if (!fuseauValide(tz)) return;
  const o = lire(), k = cle(lat, lon); if (o[k] === tz) return;
  delete o[k]; o[k] = tz; const l = Object.keys(o); while (l.length > 80) delete o[l.shift()];
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
}
// sans réseau : le fuseau de l'appareil s'il est plausible à cette longitude (France, pays voisins), sinon d'après la longitude
export function fuseauEstime(lon, date = new Date(), appareil = fuseauAppareil()) {
  const sol = lon / 15, d = Math.abs(((decalage(appareil, date) / 60 - sol + 36) % 24) - 12);
  if (d <= 2.7) return appareil;
  const h = Math.round(sol); return h ? `Etc/GMT${h > 0 ? '-' : '+'}${Math.abs(h)}` : 'UTC';   // signe inversé dans les noms Etc/GMT
}

const FMT = new Map();
function parties(tz, date) {
  let f = FMT.get(tz); if (!f) FMT.set(tz, f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }));
  const o = {}; for (const p of f.formatToParts(date)) o[p.type] = +p.value; return o;
}
// décalage avec l'heure universelle, en minutes (heure d'été comprise)
export function decalage(tz, date) {
  const p = parties(tz, date); return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}
// instant où il est h:m là-bas, le jour qu'il y est à l'instant donné
export function heureLa(tz, jour, h, m = 0) {
  const p = parties(tz, jour), u = Date.UTC(p.year, p.month - 1, p.day, h, m);
  let r = u - decalage(tz, jour) * 60000; r = u - decalage(tz, new Date(r)) * 60000; return new Date(r);
}
