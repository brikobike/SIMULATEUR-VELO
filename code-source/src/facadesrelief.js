// Vraies façades en relief. Le convertisseur relève sur les photos de rue libres (Panoramax) la couleur du mur, les étages, les fenêtres,
// les volets, les balcons et le rez-de-chaussée ; ici on les construit droits et en vrai volume : fenêtres en retrait, volets, appuis,
// balcons et corniches qui dépassent. Seulement près de la route ; plus loin, la façade dessinée par buildings.js (mêmes couleurs).
// Un mur = { a, b : [la, lo] (gauche et droite vus de la rue), m : centre du bâtiment, r : relevé en mètres :
//   { l, h, c : mur, v : volets ou null, f : [[y, hauteur, balcon, [[x, largeur, 0 nue | 1 volets ouverts | 2 fermés]…]]…], r : ouvertures du rez-de-chaussée [[x0, x1]…], e : couleur d'enseigne } }.
// Tous les murs d'un même bout de rue (LOT m) = un seul objet, un seul matériau.
import * as THREE from 'three';

const PRES = 170, LOIN = 210, LOT = 60, D = 0.24;   // D : épaisseur posée devant le mur dessiné, donc profondeur des fenêtres
const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const PIERRE = lin('#d9d2c4'), BLANC = lin('#e9e7e1'), FER = lin('#23272a'), VITRE = lin('#1c262e'), SOMBRE = lin('#3b3f42');
const K = { mur: 0, volet: 1, vitre: 2, uni: 3 };
const mul = (c, k) => c.map(v => Math.min(1, v * k));

class Tas {
  constructor() { this.p = []; this.n = []; this.c = []; this.k = []; this.i = []; }
  // repère du mur : s le long (gauche → droite), y hauteur, d vers la rue
  mur(a, b, bas) { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); this.o = a; this.u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; this.v = [-this.u[1], this.u[0]]; this.y = bas; return l; }
  quad(P, n, c, k) {
    const e = this.p.length / 3, [ux, uz] = this.u, [vx, vz] = this.v, a = P[0], b = P[1], d = P[3], x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const sens = (x[1] * y[2] - x[2] * y[1]) * n[0] + (x[2] * y[0] - x[0] * y[2]) * n[1] + (x[0] * y[1] - x[1] * y[0]) * n[2] > 0;
    for (const [s, h, q] of P) { this.p.push(this.o[0] + ux * s + vx * q, this.y + h, this.o[1] + uz * s + vz * q); this.n.push(ux * n[0] + vx * n[2], n[1], uz * n[0] + vz * n[2]); this.c.push(...c); this.k.push(k); }
    sens ? this.i.push(e, e + 1, e + 2, e, e + 2, e + 3) : this.i.push(e, e + 2, e + 1, e, e + 3, e + 2);
  }
  face(s0, s1, y0, y1, d, c, k) { if (s1 - s0 > 0.005 && y1 - y0 > 0.005) this.quad([[s0, y0, d], [s1, y0, d], [s1, y1, d], [s0, y1, d]], [0, 0, 1], c, k); }
  // volume qui dépasse : devant, dessus, dessous et côtés (jamais l'arrière)
  bloc(s0, s1, y0, y1, d0, d1, c, k = K.uni) {
    this.face(s0, s1, y0, y1, d1, c, k);
    this.quad([[s0, y1, d0], [s1, y1, d0], [s1, y1, d1], [s0, y1, d1]], [0, 1, 0], c, K.uni); this.quad([[s0, y0, d0], [s1, y0, d0], [s1, y0, d1], [s0, y0, d1]], [0, -1, 0], c, K.uni);
    this.quad([[s0, y0, d0], [s0, y0, d1], [s0, y1, d1], [s0, y1, d0]], [-1, 0, 0], c, K.uni); this.quad([[s1, y0, d0], [s1, y0, d1], [s1, y1, d1], [s1, y1, d0]], [1, 0, 0], c, K.uni);
  }
  // tableau d'une ouverture : les quatre retours vers le fond
  trou(s0, s1, y0, y1, c) {
    this.quad([[s0, y0, 0], [s0, y0, D], [s0, y1, D], [s0, y1, 0]], [1, 0, 0], c, K.mur); this.quad([[s1, y0, 0], [s1, y0, D], [s1, y1, D], [s1, y1, 0]], [-1, 0, 0], c, K.mur);
    this.quad([[s0, y1, 0], [s1, y1, 0], [s1, y1, D], [s0, y1, D]], [0, -1, 0], c, K.mur); this.quad([[s0, y0, 0], [s1, y0, 0], [s1, y0, D], [s0, y0, D]], [0, 1, 0], c, K.mur);
  }
  volet(s0, s1, y0, y1, d0, c) {   // cadre plein, lames en creux
    const e = 0.055, d = d0 + 0.045; this.face(s0 + e, s1 - e, y0 + e, y1 - e, d - 0.018, c, K.volet);
    this.bloc(s0, s0 + e, y0, y1, d0, d, c); this.bloc(s1 - e, s1, y0, y1, d0, d, c); this.bloc(s0 + e, s1 - e, y0, y0 + e, d0, d, c); this.bloc(s0 + e, s1 - e, y1 - e, y1, d0, d, c);
    const m = y0 + (y1 - y0) * 0.45; this.bloc(s0 + e, s1 - e, m, m + e, d0, d, c);
  }
  fenetre(s0, s1, y0, y1, c = BLANC) {
    const e = 0.06, m = (s0 + s1) / 2, d = 0.05; this.face(s0, s1, y0, y1, d, VITRE, K.vitre);
    for (const [a, b] of [[s0, s0 + e], [m - e * 0.7, m + e * 0.7], [s1 - e, s1]]) this.bloc(a, b, y0, y1, d, d + 0.05, c);
    const t = y1 - y0 > 1.5 ? [y0, y0 + (y1 - y0) * 0.36, y0 + (y1 - y0) * 0.68, y1 - e] : [y0, y0 + (y1 - y0) * 0.5, y1 - e];
    t.forEach((y, i) => this.bloc(s0, s1, y, y + (i && i < t.length - 1 ? e * 0.55 : e), d, d + 0.045, c));
  }
  garde(s0, s1, y, h, d0, d1) {   // garde-corps en fer : lisses et barreaux, retours sur les côtés quand il avance
    this.bloc(s0, s1, y + h - 0.045, y + h, d1 - 0.04, d1, FER); this.bloc(s0, s1, y + 0.06, y + 0.09, d1 - 0.03, d1, FER);
    const n = Math.max(2, Math.round((s1 - s0) / 0.13)); for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n; this.bloc(s - 0.011, s + 0.011, y, y + h, d1 - 0.03, d1 - 0.008, FER); }
    if (d1 - d0 > 0.3) for (const s of [s0, s1]) { this.bloc(s - 0.02, s + 0.02, y + h - 0.045, y + h, d0, d1, FER); const m = Math.round((d1 - d0) / 0.13); for (let i = 0; i < m; i++) { const d = d0 + (d1 - d0) * i / m; this.bloc(s - 0.011, s + 0.011, y, y + h, d, d + 0.022, FER); } }
  }
}

export function facadeRelief(T, a, b, bas, haut, r, sol = 0, pris = []) {
  const L = T.mur(a, b, bas), H = haut - bas, sx = L / r.l, sy = H / r.h, mur = lin(r.c), vol = lin(r.v || '#8d918c'), tab = mul(mur, 0.96);
  const F = r.f.map(([y, h, bal, C]) => {
    const t = C.map(([x, w, e]) => { const l = Math.min(1.9, Math.max(0.7, w * sx)); return [Math.max(l / 2 + 0.34, Math.min(L - l / 2 - 0.34, x * sx)), l, e]; }).sort((p, q) => p[0] - q[0]);
    return { y0: y * sy, y1: (y + h) * sy, bal, t: t.filter((o, i) => !i || o[0] - o[1] / 2 > t[i - 1][0] + t[i - 1][1] / 2 + 0.12) };
  }).filter(f => f.y1 < H - 0.35 && f.y0 > sol + 2.7).sort((p, q) => p.y0 - q.y0);
  const etage = F.length ? Math.max(sol + 2.9, Math.min(F[0].y0 - 0.25, sol + 3.9)) : Math.min(H - 0.3, sol + 3.2);   // haut du rez-de-chaussée
  // étages : le mur en bandes, percé au droit des fenêtres
  let y = etage;
  for (const f of F) {
    if (f.y0 < y + 0.02) f.y0 = y + 0.02; if (f.y1 - f.y0 < 0.5) continue; T.face(0, L, y, f.y0, D, mur, K.mur); let s = 0; const pf = f.y1 - f.y0 > 1.95;
    f.t.forEach(([x, w, e], i) => {
      const s0 = x - w / 2, s1 = x + w / 2; T.face(s, s0, f.y0, f.y1, D, mur, K.mur); s = s1; T.trou(s0, s1, f.y0, f.y1, tab);
      if (e === 2) { T.volet(s0 + 0.01, x - 0.004, f.y0 + 0.02, f.y1 - 0.02, D - 0.1, vol); T.volet(x + 0.004, s1 - 0.01, f.y0 + 0.02, f.y1 - 0.02, D - 0.1, vol); }
      else T.fenetre(s0, s1, f.y0, f.y1);
      if (e === 1) {   // vantaux rabattus contre le mur, sans toucher ceux d'à côté
        const g = i ? f.t[i - 1] : null, h = f.t[i + 1], pg = g ? (s0 - g[0] - g[1] / 2) / (g[2] === 1 ? 2 : 1) : s0, pd = h ? (h[0] - h[1] / 2 - s1) / (h[2] === 1 ? 2 : 1) : L - s1;
        if (pg > 0.2) T.volet(s0 - Math.min(w / 2, pg - 0.02), s0 - 0.01, f.y0, f.y1, D + 0.01, vol); if (pd > 0.2) T.volet(s1 + 0.01, s1 + Math.min(w / 2, pd - 0.02), f.y0, f.y1, D + 0.01, vol);
      }
      if (f.bal === 2) {
        const g = Math.max(0.06, s0 - w * 0.62), d = Math.min(L - 0.06, s1 + w * 0.62), a1 = D + 0.78; T.bloc(g, d, f.y0 - 0.16, f.y0, D, a1, PIERRE); T.bloc(g + 0.05, d - 0.05, f.y0 - 0.22, f.y0 - 0.16, D, a1 - 0.08, PIERRE);
        for (const c of [g + 0.18, d - 0.3]) { T.bloc(c, c + 0.12, f.y0 - 0.42, f.y0 - 0.22, D, D + 0.5, PIERRE); T.bloc(c, c + 0.12, f.y0 - 0.62, f.y0 - 0.42, D, D + 0.24, PIERRE); }
        T.garde(g + 0.04, d - 0.04, f.y0, 0.98, D, a1 - 0.04);
      } else { T.bloc(s0 - 0.09, s1 + 0.09, f.y0 - 0.09, f.y0, D, D + 0.11, PIERRE); if (f.bal === 1 || pf) T.garde(s0 - 0.02, s1 + 0.02, f.y0, 0.95, D, D + 0.09); }
    });
    T.face(s, L, f.y0, f.y1, D, mur, K.mur); y = f.y1;
  }
  T.face(0, L, y, H, D, mur, K.mur);
  for (const s of [0, L]) T.quad([[s, 0, 0], [s, 0, D], [s, H, D], [s, H, 0]], [s ? 1 : -1, 0, 0], mur, K.mur);
  // bandeau au-dessus du rez-de-chaussée et corniche en trois ressauts sous le toit
  T.bloc(0, L, etage - 0.1, etage + 0.06, D, D + 0.07, PIERRE);
  const cor = mul(mur, 1.08); T.bloc(0, L, H - 0.42, H - 0.28, D, D + 0.1, cor); T.bloc(0, L, H - 0.28, H - 0.14, D, D + 0.22, cor); T.bloc(0, L, H - 0.14, H, D, D + 0.36, cor);
  // rez-de-chaussée : boutiques déjà placées par rue.js (pris), sinon ouvertures relevées, sinon une porte et des fenêtres
  let O = [], h0 = etage - 0.75;
  const plein = r.r.some(([p, q]) => (q - p) * sx > 5) , libre = (p, q) => pris.every(([g, d]) => q < g - 0.1 || p > d + 0.1);
  if (r.r.length && !(plein && !r.e)) for (let [p, q] of r.r) { p = Math.max(0.3, p * sx); q = Math.min(L - 0.3, q * sx); const m = (p + q) / 2; if (!r.e && q - p > 1.55 && q - p < 2.3) { p = m - 0.6; q = m + 0.6; O.push([p, q, 'fenetre']); } else if (q - p > 0.7) O.push([p, q, q - p < 1.55 ? 'porte' : r.e ? 'boutique' : q - p < 4 ? 'rideau' : 'boutique']); }
  else (F[0]?.t || [[L / 2, 1]]).forEach(([x], i, t) => { x = Math.max(0.75, Math.min(L - 0.75, x)); if (!i || x - 0.75 > O[O.length - 1][1]) O.push([x - 0.52, x + 0.52, i === (t.length >> 1) ? 'porte' : 'fenetre']); });
  O = O.filter(o => o[0] > 0.1 && o[1] < L - 0.1 && libre(o[0], o[1])).sort((p, q) => p[0] - q[0]);
  let s = 0; const soub = mul(mur, 0.9);
  for (const [p, q, g] of O) {
    const y0 = g === 'fenetre' ? sol + 1 : sol, y1 = Math.min(h0, sol + (g === 'porte' || g === 'fenetre' ? 2.45 : 2.75));
    T.face(s, p, 0, etage, D, mur, K.mur); T.face(p, q, y1, etage, D, mur, K.mur); T.face(p, q, 0, y0, D, mur, K.mur); s = q; T.trou(p, q, y0, y1, tab);
    if (g === 'fenetre') { T.fenetre(p, q, y0, y1); T.bloc(p - 0.09, q + 0.09, y0 - 0.09, y0, D, D + 0.11, PIERRE); if (r.v) { T.volet(Math.max(0.02, p - 0.52), p - 0.01, y0, y1, D + 0.01, vol); T.volet(q + 0.01, Math.min(L - 0.02, q + 0.52), y0, y1, D + 0.01, vol); } }
    else if (g === 'porte') {
      const c = mul(vol, 0.62); T.face(p, q, y0, y1 - 0.4, 0.06, c, K.uni); T.face(p, q, y1 - 0.4, y1, 0.05, VITRE, K.vitre); T.bloc(p, q, y1 - 0.44, y1 - 0.38, 0.05, 0.12, c); const m = (p + q) / 2; T.bloc(m - 0.025, m + 0.025, y0, y1 - 0.42, 0.06, 0.11, c);
      for (const [u, v] of [[p + 0.07, m - 0.07], [m + 0.07, q - 0.07]]) for (const [k, l] of [[0.12, 0.85], [0.95, y1 - y0 - 0.55]]) T.bloc(u, v, y0 + k, y0 + l, 0.06, 0.09, mul(c, 1.12));
      T.bloc(p - 0.14, p, y0, y1 + 0.14, D, D + 0.04, PIERRE); T.bloc(q, q + 0.14, y0, y1 + 0.14, D, D + 0.04, PIERRE); T.bloc(p, q, y1, y1 + 0.14, D, D + 0.04, PIERRE); T.bloc(p, q, sol, sol + 0.14, 0.02, D + 0.18, PIERRE);
    } else if (g === 'rideau') { T.face(p, q, y0, y1, 0.08, SOMBRE, K.volet); T.bloc(p, q, y1 - 0.28, y1, 0.02, 0.2, SOMBRE); }
    else {   // devanture : soubassement, grandes vitres entre montants, porte vitrée, bandeau en saillie
      const c = lin(r.e || '#3a3f44'), n = Math.max(2, Math.round((q - p) / 1.5)); T.face(p, q, y0, y1, 0.05, VITRE, K.vitre);
      for (let i = 0; i <= n; i++) { const m = p + (q - p) * i / n; T.bloc(Math.max(p, m - 0.05), Math.min(q, m + 0.05), y0, y1, 0.05, 0.17, c); if (i < n && i !== n >> 1) T.bloc(m, p + (q - p) * (i + 1) / n, y0, y0 + 0.5, 0.05, 0.14, c); }
      T.bloc(p, q, y1 - 0.4, y1 - 0.34, 0.05, 0.15, c); T.bloc(p - 0.12, q + 0.12, y1, y1 + 0.55, D, D + 0.16, c); T.bloc(p - 0.16, q + 0.16, y1 + 0.55, y1 + 0.62, D, D + 0.26, c);
    }
  }
  T.face(s, L, 0, etage, D, mur, K.mur);
  let e = 0; for (const [p, q] of [...O.filter(o => o[2] !== 'fenetre'), ...pris, [L, L]].sort((g, d) => g[0] - d[0])) { if (p - e > 0.3) T.bloc(e, p - (p < L ? 0.15 : 0), 0, sol + 0.55, D, D + 0.035, soub, K.mur); e = Math.max(e, q + 0.15); }
}

function matiere() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93 }); m.userData.jour = { value: 1 };   // un peu de clarté gardée à l'ombre : la couleur du mur reste reconnaissable
  m.onBeforeCompile = (s) => {
    s.uniforms.jour = m.userData.jour; s.vertexShader = 'attribute float genre;varying float vG;varying vec3 vP;varying vec3 vNm;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvG=genre;vP=position;vNm=normal;');
    s.fragmentShader = 'uniform float jour;varying float vG;varying vec3 vP;varying vec3 vNm;float h2(vec2 p){return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5);}float nz(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}\n'
      + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec2 q=vec2(vP.x*vNm.z-vP.z*vNm.x,vP.y);
      if(vG<.5){ float n=nz(q*.55)*.5+nz(q*2.3)*.3+nz(q*vec2(6.,1.1))*.2; float g=nz(q*38.)*clamp(1.-fwidth(q.y)*30.,0.,1.); diffuseColor.rgb*=.93+.12*n+.05*(g-.5); }
      else if(vG<1.5){ float t=fract(vP.y/.062),w=clamp(1.-fwidth(vP.y)/.05,0.,1.); diffuseColor.rgb*=mix(.8,mix(.5,1.06,smoothstep(.02,.55,t)),w); }
      else if(vG<2.5){ vec3 v=normalize(vP-cameraPosition),r=reflect(v,normalize(vNm)); float c=h2(floor(q*vec2(.9,.33))); float k=pow(1.-abs(dot(v,normalize(vNm))),2.); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.3,.42,.55),clamp(.04+.4*k+.14*smoothstep(-.1,.7,r.y),0.,.5)); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.6,.55),step(.72,c)*.14); } }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif(vG>1.5&&vG<2.5)roughnessFactor=.4;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*.11*jour;');
  };
  m.customProgramCacheKey = () => 'relief1'; return m;
}

let MURS = [];   // murs en relief du parcours, pour que les devantures de rue.js se posent devant
export function saillieRelief(x, z, nx, nz) { for (const m of MURS) { const t = (x - m.a[0]) * m.ux + (z - m.a[1]) * m.uz, d = (x - m.a[0]) * -m.uz + (z - m.a[1]) * m.ux; if (t > -0.3 && t < m.l + 0.3 && Math.abs(d) < 0.8 && nx * -m.uz + nz * m.ux > 0.8) return D; } return 0; }

export class FacadesRelief {
  constructor(scene) { this.scene = scene; this.L = new Map(); this.ombres = true; }
  clear() { for (const g of this.L.values()) this.drop(g); this.L.clear(); MURS = []; }
  drop(g) { if (g.o) { this.scene.remove(g.o); g.o.geometry.dispose(); g.o = null; } g.fait = false; }
  setShadows(on) { this.ombres = on; for (const g of this.L.values()) if (g.o) g.o.castShadow = on; }
  // haut(x, z) : { bas, haut } du bâtiment dessiné ; sol(x, z) : hauteur du trottoir au pied ; pris(mur) : boutiques déjà posées [[s0, s1]…]
  setRoute(list, route, { haut, sol, pris }) {
    this.clear(); Object.assign(this, { haut, sol, pris }); const kx = Math.cos(route.lat0 * Math.PI / 180) * 111320, xz = (p) => [(p[1] - route.lon0) * kx, (route.lat0 - p[0]) * 110540];
    for (const w of Array.isArray(list) ? list : []) {
      if (!w?.a || !w.b || !w.r?.f) continue; const a = xz(w.a), b = xz(w.b), l = Math.hypot(b[0] - a[0], b[1] - a[1]), x = (a[0] + b[0]) / 2, z = (a[1] + b[1]) / 2, k = Math.floor(x / LOT) + ',' + Math.floor(z / LOT);
      const m = { a, b, l, x, z, ux: (b[0] - a[0]) / l, uz: (b[1] - a[1]) / l, r: w.r }; MURS.push(m); (this.L.get(k) || this.L.set(k, { M: [], x: (Math.floor(x / LOT) + 0.5) * LOT, z: (Math.floor(z / LOT) + 0.5) * LOT }).get(k)).M.push(m);
    }
  }
  update(x, z, lum = 1) { if (this.mat) this.mat.userData.jour.value = lum; for (const g of this.L.values()) { const d = Math.hypot(g.x - x, g.z - z); if (d > LOIN) { if (g.fait) this.drop(g); } else if (d < PRES && !g.fait) { this.construit(g); return; } } }   // un lot par image au plus
  construit(g) {
    g.fait = true; const T = new Tas();
    for (const m of g.M) {
      const h = this.haut(m.x, m.z); if (!h) continue; const vx = -m.uz, vz = m.ux; let s = -1e9; for (const t of [0.1, 0.5, 0.9]) s = Math.max(s, this.sol(m.a[0] + m.ux * m.l * t + vx * 0.7, m.a[1] + m.uz * m.l * t + vz * 0.7));
      facadeRelief(T, m.a, m.b, h.bas, h.haut, m.r, Math.max(0, Math.min(3, s - h.bas)), this.pris?.(m) || []);
    }
    if (!T.i.length) return; const G = new THREE.BufferGeometry(), f = (n, a, k) => G.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); f('position', T.p, 3); f('normal', T.n, 3); f('color', T.c, 3); f('genre', T.k, 1); G.setIndex(T.i);
    this.mat ||= matiere(); g.o = new THREE.Mesh(G, this.mat); g.o.name = 'façade relief'; g.o.castShadow = this.ombres; g.o.receiveShadow = true; this.scene.add(g.o);
  }
}
