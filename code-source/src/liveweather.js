// « Météo du jour » : la météo réelle là où se trouve le téléphone (géolocalisation), via Open-Meteo
// (gratuit, sans clé, pour un usage non commercial). Position arrondie à ~1 km avant l'envoi.
const KEY = 'simvelo:livewx', TTL = 15 * 60e3;

// codes météo OMM → ambiances du simulateur
export function codeToKey(code, cloud = 50) {
  if (code >= 95) return 'storm';
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return 'rain';
  if (code >= 71 && code <= 77 || code === 85 || code === 86) return 'overcast';   // neige : ciel couvert (pas encore de neige)
  if (code === 45 || code === 48) return 'fog';
  if (code === 3) return 'overcast';
  if (code === 2 || cloud > 45) return 'cloudy';
  return 'sun';
}
export const CODE_FR = (c) => c >= 95 ? 'orage' : c >= 80 ? 'averses' : c >= 71 && c <= 77 || c === 85 || c === 86 ? 'neige' : c >= 61 ? 'pluie' : c >= 51 ? 'bruine' : c === 45 || c === 48 ? 'brouillard' : c === 3 ? 'couvert' : c === 2 ? 'nuageux' : c === 1 ? 'peu nuageux' : 'ciel dégagé';

export function getPosition(timeout = 12000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('nogeo'));
    navigator.geolocation.getCurrentPosition(p => res({ lat: p.coords.latitude, lon: p.coords.longitude }), e => rej(e), { timeout, maximumAge: 30 * 60e3, enableHighAccuracy: false });
  });
}

export async function fetchLiveWeather(lat, lon, force = false) {
  lat = Math.round(lat * 100) / 100; lon = Math.round(lon * 100) / 100;
  try { const c = JSON.parse(localStorage.getItem(KEY) || 'null'); if (!force && c && Date.now() - c.t < TTL && Math.abs(c.lat - lat) < 0.05 && Math.abs(c.lon - lon) < 0.05) return c; } catch (e) {}
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=weather_code,cloud_cover,temperature_2m,wind_speed_10m,wind_direction_10m,precipitation&wind_speed_unit=ms&timezone=auto`;
  const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
  const j = await r.json(), c = j.current || {};
  const o = { t: Date.now(), lat, lon, code: c.weather_code | 0, cloud: c.cloud_cover ?? 50, temp: c.temperature_2m, wind: c.wind_speed_10m || 0, dir: c.wind_direction_10m || 0, rain: c.precipitation || 0 };
  o.key = codeToKey(o.code, o.cloud);
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) {}
  return o;
}
