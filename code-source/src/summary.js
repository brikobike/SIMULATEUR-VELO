// Récapitulatif de la sortie, analysé à partir de la FTP : puissance normalisée (NP), facteur d'intensité (IF),
// charge d'entraînement (TSS), temps passé dans chaque zone de puissance, cardio, cadence.
// Points du Recorder : [t ms, lat, lon, alt, distance m, vitesse m/s, puissance W, cadence, fc]
import { ZONES } from './workouts.js';

// distance (m) et temps (s) en roulant : sous 0,5 m/s on est à l'arrêt, et un trou de plus de 5 s entre deux points est une pause
export const V_ARRET = 0.5;
export function enRoulant(pts) {
  let d = 0, t = 0;
  for (let i = 1; i < pts.length; i++) {
    const dt = (pts[i][0] - pts[i - 1][0]) / 1000, dd = pts[i][4] - pts[i - 1][4];
    if (dt > 0 && dt <= 5 && dd > V_ARRET * dt) { d += dd; t += dt; }
  }
  return { d, t };
}

export function analyse(pts, ftp) {
  if (!pts || pts.length < 30) return null;
  const n = pts.length, sec = (pts[n - 1][0] - pts[0][0]) / 1000 || n;
  const P = pts.map(p => p[6] || 0);
  let sum = 0, up = 0, cadS = 0, cadN = 0, hrS = 0, hrN = 0, hrMax = 0, pMax = 0, vMax = 0;
  for (let i = 0; i < n; i++) {
    const p = pts[i]; sum += P[i]; pMax = Math.max(pMax, P[i]); vMax = Math.max(vMax, p[5]);
    if (i && p[3] > pts[i - 1][3]) up += p[3] - pts[i - 1][3];
    if (p[7] > 0 && P[i] > 0) { cadS += p[7]; cadN++; }
    if (p[8] > 0) { hrS += p[8]; hrN++; hrMax = Math.max(hrMax, p[8]); }
  }
  const avgP = sum / n, r = enRoulant(pts);
  // puissance normalisée : moyenne glissante 30 s, puissance 4, moyenne, racine 4
  let acc = 0, q = 0, m = 0; const roll = [];
  for (let i = 0; i < n; i++) { acc += P[i]; if (i >= 30) acc -= P[i - 30]; if (i >= 29) { const r = acc / 30; q += r ** 4; m++; } }
  const np = m ? Math.pow(q / m, 0.25) : avgP;
  const IF = ftp ? np / ftp : 0, tss = ftp ? (sec * np * IF) / (ftp * 3600) * 100 : 0;
  // meilleures puissances (5 s, 1 min, 5 min, 20 min)
  const best = {};
  for (const w of [5, 60, 300, 1200]) {
    if (n < w) continue; let s = 0, b = 0;
    for (let i = 0; i < n; i++) { s += P[i]; if (i >= w) s -= P[i - w]; if (i >= w - 1) b = Math.max(b, s / w); }
    best[w] = Math.round(b);
  }
  const zones = ZONES.map(z => ({ ...z, s: 0 }));
  if (ftp) for (const p of P) { if (p <= 0) continue; const k = ZONES.findIndex(z => p / ftp < z.max); zones[k < 0 ? zones.length - 1 : k].s++; }
  return {
    sec, km: pts[n - 1][4] / 1000, up, avgP, np, IF, tss, kj: sum / 1000, pMax, vMax, avgV: r.t ? r.d / r.t : 0,
    cad: cadN ? cadS / cadN : 0, hr: hrN ? hrS / hrN : 0, hrMax, best, zones, ftp,
  };
}

// petite analyse en clair (traduite par t)
export function verdict(a, t) {
  const out = [];
  if (!a.ftp) return out;
  const IF = a.IF;
  out.push(IF < 0.65 ? t('Sortie très facile : idéale pour récupérer.')
    : IF < 0.75 ? t('Sortie d\'endurance : elle développe le fond sans trop fatiguer.')
    : IF < 0.85 ? t('Sortie tempo : un bon travail aérobie, soutenu mais tenable.')
    : IF < 0.95 ? t('Sortie au seuil (sweet spot) : très efficace pour faire monter la FTP.')
    : IF < 1.05 ? t('Effort au niveau de la FTP : très intense sur cette durée.')
    : t('Intensité au-dessus de la FTP : effort maximal, ou FTP à réévaluer (faites un test FTP).'));
  out.push(a.tss < 50 ? t('Charge faible : vous serez frais demain.')
    : a.tss < 150 ? t('Charge modérée : récupéré en un jour.')
    : a.tss < 300 ? t('Charge importante : comptez un à deux jours de récupération.')
    : t('Charge très importante : prévoyez plusieurs jours de récupération.'));
  const z2 = (a.zones[1]?.s || 0) / Math.max(1, a.sec), z45 = ((a.zones[3]?.s || 0) + (a.zones[4]?.s || 0)) / Math.max(1, a.sec);
  if (z45 > 0.25) out.push(t('Beaucoup de temps entre sweet spot et seuil : excellent pour progresser, gardez des jours faciles autour.'));
  else if (z2 > 0.5) out.push(t('Surtout en endurance : la base de toute progression.'));
  if (a.cad && a.cad < 70) out.push(t('Cadence moyenne basse ({c} tr/min) : essayez de mouliner un peu plus vite (80-95) pour ménager les jambes.', { c: Math.round(a.cad) }));
  else if (a.cad > 100) out.push(t('Cadence moyenne élevée ({c} tr/min) : très souple, pensez aussi à travailler en force.', { c: Math.round(a.cad) }));
  if (a.best[1200] && a.best[1200] * 0.95 > a.ftp * 1.03) out.push(t('Vos 20 meilleures minutes ({w} W) laissent penser que votre FTP est plus haute : environ {f} W.', { w: a.best[1200], f: Math.round(a.best[1200] * 0.95) }));
  return out;
}

export function renderSummary(el, a, { t, fmt, hms, zoneName }) {
  if (!a) { el.innerHTML = ''; return; }
  const cell = (v, u, l) => `<div><b>${v}<span class="u">${u}</span></b><span class="lab">${l}</span></div>`;
  const tot = a.zones.reduce((s, z) => s + z.s, 0) || 1;
  const bars = a.zones.map(z => `<div class="zrow"><span class="zl">${zoneName(z.name)}</span><span class="zb"><i style="width:${(z.s / tot * 100).toFixed(1)}%;background:${z.color}"></i></span><span class="zt">${hms(z.s).replace(/^0:/, '')}</span></div>`).join('');
  const best = [[5, '5 s'], [60, '1 min'], [300, '5 min'], [1200, '20 min']].filter(([w]) => a.best[w]).map(([w, l]) => cell(a.best[w], 'W', t('meilleure {d}', { d: l }))).join('');
  el.innerHTML = `
    <div class="sgrid">
      ${cell(fmt(a.km, 1), 'km', t('distance'))}${cell(hms(a.sec), '', t('durée'))}${cell(fmt(a.avgV * 3.6, 1), 'km/h', t('vitesse moyenne'))}${cell(fmt(a.up), 'm', t('dénivelé positif'))}
      ${cell(Math.round(a.avgP), 'W', t('puissance moyenne'))}${cell(Math.round(a.np), 'W', t('puissance normalisée'))}${a.ftp ? cell(fmt(a.IF, 2), '', t('intensité (IF)')) + cell(Math.round(a.tss), '', t('charge (TSS)')) : ''}
      ${cell(Math.round(a.kj), 'kJ', t('travail'))}${a.cad ? cell(Math.round(a.cad), 'tr/min', t('cadence moyenne')) : ''}${a.hr ? cell(Math.round(a.hr), 'bpm', t('cardio moyen')) + cell(a.hrMax, 'bpm', t('cardio max')) : ''}
      ${best}
    </div>
    ${a.ftp ? `<p class="lab" style="margin:10px 0 4px">${t('Temps par zone (FTP {f} W)', { f: a.ftp })}</p><div class="zones">${bars}</div>` : ''}
    <ul class="verdict">${verdict(a, t).map(s => `<li>${s}</li>`).join('')}</ul>`;
}
