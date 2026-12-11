// Cycliste et vélo de route en 3D, orientés vers +z (x à gauche du cycliste vu de derrière : -x = droite).
// Animation : pédalage synchronisé sur la cadence (cinématique inverse des jambes), roues, léger
// balancement du bassin, et danseuse (en appui sur les pédales) dans les fortes pentes à forte puissance.
import * as THREE from 'three';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);

export function makeRider() {
  const root = new THREE.Group();      // posé au sol, suit la route
  const bike = new THREE.Group();      // inclinaison latérale du vélo en danseuse
  root.add(bike);
  const M = (c, r = 0.6, m = 0, x = {}) => new THREE.MeshPhysicalMaterial({ color: c, roughness: r, metalness: m, ...x });
  const mat = {
    frame: M(0xb00d26, 0.35, 0.2, { clearcoat: 1, clearcoatRoughness: 0.08 }), frame2: M(0xf2f2f2, 0.35, 0.1, { clearcoat: 1, clearcoatRoughness: 0.1 }), carbon: M(0x18191c, 0.4, 0.2, { clearcoat: 0.6, clearcoatRoughness: 0.2 }), tire: M(0x141414, 0.85),
    alu: M(0xb9bec4, 0.3, 0.85), jersey: M(0x0e5a8a, 0.8, 0, { sheen: 1, sheenRoughness: 0.5, sheenColor: 0x6fa8d0 }), jersey2: M(0xf4d35e, 0.75, 0, { sheen: 0.8, sheenColor: 0xfff0b0 }), shorts: M(0x111214, 0.55, 0, { sheen: 1, sheenRoughness: 0.35, sheenColor: 0x555a60 }),
    skin: M(0xc98e68, 0.6, 0, { sheen: 0.4, sheenColor: 0xffc8a8 }), helmet: M(0xf4f4f4, 0.3, 0, { clearcoat: 1 }), visor: M(0x111111, 0.05, 0.8, { clearcoat: 1 }), shoe: M(0xf4f4f4, 0.5), sock: M(0xffffff, 0.9),
    glove: M(0x202226, 0.8), saddle: M(0x1a1a1a, 0.6), bottle: M(0x2b8fd6, 0.4),
  };
  const shadow = (o) => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; } }); return o; };
  // tube entre deux points
  const tube = (a, b, r, m, r2 = r) => {
    const d = new THREE.Vector3().subVectors(b, a), len = d.length();
    const t = new THREE.Mesh(new THREE.CylinderGeometry(r2, r, len, 10), m);
    t.position.copy(a).addScaledVector(d, 0.5); t.quaternion.setFromUnitVectors(UP, d.normalize());
    t.castShadow = true; return t;
  };
  // segment de membre de longueur fixe (capsule), repositionné à chaque image
  const limb = (r, len, m, sx = 1, sz = 1, r2) => {
    const g = new THREE.Group();
    const geo = r2 ? new THREE.CylinderGeometry(r2, r, len, 12) : new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 12);
    const mesh = new THREE.Mesh(geo, m); mesh.scale.set(sx, 1, sz); mesh.castShadow = true; g.add(mesh);
    g.userData.len = len; return g;
  };
  const placeLimb = (g, a, b) => {
    const d = new THREE.Vector3().subVectors(b, a);
    g.position.copy(a).addScaledVector(d, 0.5); g.quaternion.setFromUnitVectors(UP, d.normalize());
  };

  // ---------- vélo ----------
  const R = 0.336;
  const rearHub = V(0, R, -0.405), frontHub = V(0, R, 0.585), BB = V(0, 0.268, 0);
  const seatTop = V(0, 0.80, -0.155), headTop = V(0, 0.855, 0.405), headBot = V(0, 0.70, 0.455);
  const F = mat.frame;
  bike.add(tube(BB, seatTop, 0.017, F), tube(BB, headBot, 0.026, F, 0.022), tube(seatTop.clone().add(V(0, -0.02, 0.01)), headTop, 0.017, mat.frame2),
    tube(headBot, headTop, 0.022, F));
  for (const s of [-1, 1]) {
    bike.add(tube(BB.clone().add(V(s * 0.03, 0, -0.01)), rearHub.clone().add(V(s * 0.06, 0, 0)), 0.01, F));
    bike.add(tube(seatTop.clone().add(V(0, -0.03, -0.01)), rearHub.clone().add(V(s * 0.06, 0, 0)), 0.008, F));
    bike.add(tube(headBot, frontHub.clone().add(V(s * 0.05, 0, 0)), 0.012, mat.carbon, 0.016));
  }
  // tige de selle + selle
  const seatPost = seatTop.clone().add(V(0, 0.175, -0.055));
  bike.add(tube(seatTop, seatPost, 0.0135, mat.carbon));
  const saddle = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.2, 4, 10), mat.saddle);
  saddle.rotation.x = Math.PI / 2; saddle.scale.set(1.25, 1, 0.45); saddle.position.copy(seatPost).add(V(0, 0.015, 0.02)); bike.add(saddle);
  // potence + cintre (tubes courbés)
  const stemEnd = headTop.clone().add(V(0, 0.03, 0.11));
  bike.add(tube(headTop, stemEnd, 0.016, mat.carbon));
  const barTop = new THREE.Mesh(new THREE.CylinderGeometry(0.0125, 0.0125, 0.4, 10), mat.carbon);
  barTop.rotation.z = Math.PI / 2; barTop.position.copy(stemEnd); bike.add(barTop);
  const hoods = [];
  for (const s of [-1, 1]) {
    const x = s * 0.2;
    const path = new THREE.CatmullRomCurve3([V(x, stemEnd.y, stemEnd.z), V(x, stemEnd.y + 0.005, stemEnd.z + 0.07), V(x, stemEnd.y - 0.05, stemEnd.z + 0.11),
      V(x, stemEnd.y - 0.12, stemEnd.z + 0.08), V(x, stemEnd.y - 0.14, stemEnd.z + 0.01)]);
    const drop = new THREE.Mesh(new THREE.TubeGeometry(path, 16, 0.0125, 8), mat.carbon); drop.castShadow = true; bike.add(drop);
    const hood = new THREE.Mesh(new THREE.CapsuleGeometry(0.018, 0.05, 4, 8), mat.carbon);
    hood.position.set(x, stemEnd.y + 0.02, stemEnd.z + 0.075); hood.rotation.x = Math.PI / 2.4; bike.add(hood);
    hoods.push(V(x, stemEnd.y + 0.04, stemEnd.z + 0.075));
  }
  // bidon
  const bottle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.2, 12), mat.bottle);
  bottle.position.copy(BB).lerp(headBot, 0.45).add(V(0, 0.035, -0.02)); bottle.quaternion.setFromUnitVectors(UP, headBot.clone().sub(BB).normalize()); bike.add(bottle);
  // roues : jante haute carbone, pneu, rayons
  const wheels = [];
  for (const hub of [rearHub, frontHub]) {
    const w = new THREE.Group(); w.position.copy(hub);
    const tire = new THREE.Mesh(new THREE.TorusGeometry(R - 0.013, 0.013, 8, 48), mat.tire); tire.rotation.y = Math.PI / 2;
    const rimO = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.024, R - 0.024, 0.024, 48, 1, true), mat.carbon); rimO.rotation.z = Math.PI / 2;
    w.add(tire, rimO);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.RingGeometry(R - 0.07, R - 0.024, 48), mat.carbon);
      side.material = mat.carbon; side.position.x = s * 0.011; side.rotation.y = s * Math.PI / 2; w.add(side);
      const label = new THREE.Mesh(new THREE.RingGeometry(R - 0.055, R - 0.04, 24, 1, 0, 1.1), mat.frame2);
      label.position.x = s * 0.0125; label.rotation.y = s * Math.PI / 2; w.add(label);
    }
    const sp = [];
    for (let k = 0; k < 20; k++) {
      const a = k / 20 * Math.PI * 2, s = k % 2 ? 1 : -1;
      sp.push(s * 0.025, 0, 0, 0, Math.cos(a) * (R - 0.07), Math.sin(a) * (R - 0.07));
    }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    w.add(new THREE.LineSegments(sg, new THREE.LineBasicMaterial({ color: 0x9aa0a6 })));
    const hubM = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.1, 10), mat.alu); hubM.rotation.z = Math.PI / 2; w.add(hubM);
    bike.add(shadow(w)); wheels.push(w);
  }
  // transmission : plateau, cassette, chaîne, manivelles, pédales
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.006, 36), mat.alu); ring.rotation.z = Math.PI / 2; ring.position.copy(BB).add(V(-0.045, 0, 0)); bike.add(ring);
  const cas = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 20), mat.alu); cas.rotation.z = Math.PI / 2; cas.position.copy(rearHub).add(V(-0.04, 0, 0)); bike.add(cas);
  bike.add(tube(BB.clone().add(V(-0.045, 0.105, 0)), rearHub.clone().add(V(-0.04, 0.05, 0)), 0.004, mat.carbon));
  bike.add(tube(BB.clone().add(V(-0.045, -0.105, 0)), rearHub.clone().add(V(-0.04, -0.05, 0)), 0.004, mat.carbon));
  const crank = new THREE.Group(); crank.position.copy(BB); bike.add(crank);
  const CR = 0.1725, pedals = [];
  for (const s of [-1, 1]) {
    const arm = new THREE.Group(); arm.rotation.x = s < 0 ? 0 : Math.PI; crank.add(arm);
    const a = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.03, CR + 0.02), mat.carbon); a.position.set(s * 0.065, 0, CR / 2); arm.add(a);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.012, 0.07), mat.carbon); p.position.set(s * 0.11, 0, CR); arm.add(p);
    pedals.push(p);
  }

  // ---------- cycliste ----------
  const body = new THREE.Group(); root.add(body);
  const pelvis = new THREE.Group(); body.add(pelvis);
  const hipW = 0.085, sW = 0.19;
  const torso = limb(0.125, 0.56, mat.jersey, 1.35, 0.85);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.128, 0.128, 0.07, 14, 1, true), mat.jersey2); stripe.scale.set(1.35, 1, 0.86); stripe.position.y = 0.05; torso.add(stripe);
  const shortsM = new THREE.Mesh(new THREE.CapsuleGeometry(0.11, 0.08, 4, 12), mat.shorts); shortsM.scale.set(1.5, 1, 1.1);
  body.add(torso, shortsM);
  const neck = limb(0.045, 0.12, mat.skin);
  const head = new THREE.Group();
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mat.skin); skull.scale.set(0.9, 1.05, 1.05); head.add(skull);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.128, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mat.helmet);
  helm.scale.set(0.95, 0.85, 1.22); helm.position.set(0, 0.03, -0.015); helm.rotation.x = -0.15; head.add(helm);
  for (let k = -1; k <= 1; k++) { const vent = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.01, 0.18), mat.carbon); vent.position.set(k * 0.045, 0.135, -0.01); vent.rotation.x = -0.15; head.add(vent); }
  const glasses = new THREE.Mesh(new THREE.SphereGeometry(0.104, 16, 6, Math.PI / 2 - 0.9, 1.8, Math.PI * 0.42, Math.PI * 0.14), mat.visor);
  glasses.scale.set(1, 1, 1.07); glasses.rotation.y = 0; head.add(glasses);
  body.add(neck, head);
  const legs = [], arms = [];
  for (const s of [-1, 1]) {
    const thigh = limb(0.072, 0.44, mat.shorts, 1, 1, 0.055);
    const shin = limb(0.05, 0.43, mat.skin, 1, 1, 0.038);
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.058, 10, 8), mat.skin);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.042, 0.1, 10), mat.sock);
    const shoe = new THREE.Group();
    const sb = new THREE.Mesh(new THREE.CapsuleGeometry(0.042, 0.17, 4, 10), mat.shoe); sb.rotation.x = Math.PI / 2; sb.scale.set(1, 1, 0.75); sb.position.set(0, -0.02, 0.06); shoe.add(sb);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.012, 0.24), mat.carbon); sole.position.set(0, -0.05, 0.06); shoe.add(sole);
    body.add(thigh, shin, knee, sock, shoe);
    legs.push({ s, thigh, shin, knee, sock, shoe });
    const up = limb(0.048, 0.3, mat.jersey, 1, 1, 0.04), fore = limb(0.04, 0.28, mat.skin, 1, 1, 0.032);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), mat.skin);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 6), mat.glove); hand.scale.set(0.8, 0.8, 1.25);
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.05, 10), mat.jersey2);
    body.add(up, fore, elbow, hand, sleeve); arms.push({ s, up, fore, elbow, hand, sleeve });
  }
  shadow(body); shadow(bike);

  // IK deux segments : renvoie la position de l'articulation intermédiaire (côté « bend »)
  const ik = (A, C, l1, l2, bend) => {
    const d = new THREE.Vector3().subVectors(C, A), dist = Math.min(l1 + l2 - 1e-3, Math.max(Math.abs(l1 - l2) + 1e-3, d.length()));
    const a = Math.acos(Math.min(1, Math.max(-1, (l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist))));
    const dir = d.normalize(); const p = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
    return A.clone().addScaledVector(dir, Math.cos(a) * l1).addScaledVector(p, Math.sin(a) * l1);
  };

  let ang = 0, stand = 0, t = 0;
  const tmp = new THREE.Vector3();
  root.userData.animate = (dt, speed, cadence, grade = 0, power = 0) => {
    t += dt;
    const R0 = R;
    for (const w of wheels) w.rotation.x += speed / R0 * dt;
    const pedaling = cadence > 0 && speed > 0.4;
    ang += (pedaling ? cadence / 60 * 2 * Math.PI : 0) * dt;
    crank.rotation.x = ang;
    for (const p of pedals) p.rotation.x = -ang - p.parent.rotation.x;   // pédales à plat
    // danseuse : forte pente ET grosse puissance
    const wantStand = pedaling && grade > 0.075 && power > 300 ? 1 : 0;
    stand += (wantStand - stand) * Math.min(1, dt * 2.5);
    const roll = stand * 0.12 * Math.sin(ang);
    bike.rotation.z = roll;
    // bassin, épaules
    const sway = Math.sin(ang) * (0.008 + stand * 0.05);
    const hipC = V(sway * 0.5, 0.995 + stand * 0.14 + 0.005 * Math.abs(Math.cos(ang)), -0.17 + stand * 0.2);
    const shC = V(sway * 0.3, 1.36 + stand * 0.08, 0.27 + stand * 0.07);
    placeLimb(torso, hipC.clone().add(V(0, 0.02, 0.03)), shC);
    torso.rotateY(sway * 2);
    shortsM.position.copy(hipC).add(V(0, 0.02, 0.0)); shortsM.quaternion.copy(torso.quaternion);
    const headC = shC.clone().add(V(0, 0.14, 0.13));
    placeLimb(neck, shC.clone().add(V(0, 0.04, 0.02)), headC.clone().add(V(0, -0.06, -0.03)));
    head.position.copy(headC); head.rotation.set(-0.15 - stand * 0.1, 0, 0);
    // jambes
    legs.forEach((L) => {
      const a = ang + (L.s < 0 ? 0 : Math.PI);
      // position de la pédale dans le repère du vélo puis dans celui du corps (roulis)
      const ped = V(L.s * 0.11, BB.y - CR * Math.sin(a), BB.z + CR * Math.cos(a));
      tmp.copy(ped).applyAxisAngle(V(0, 0, 1), roll);
      const ankleTilt = -0.25 + 0.3 * Math.sin(a + 0.6);
      const ankle = tmp.clone().add(V(0, 0.065 * Math.cos(ankleTilt), -0.06 + 0.04 * Math.sin(ankleTilt)));
      const hip = hipC.clone().add(V(L.s * hipW, 0, 0));
      const knee = ik(hip, ankle, 0.44, 0.43, V(L.s * 0.08, 0.35, 1));
      placeLimb(L.thigh, hip, knee); placeLimb(L.shin, knee, ankle);
      L.knee.position.copy(knee);
      L.sock.position.copy(ankle).add(V(0, 0.045, 0)); L.sock.quaternion.copy(L.shin.quaternion);
      L.shoe.position.copy(ankle); L.shoe.rotation.set(ankleTilt * 0.6 + 0.12, 0, roll);
    });
    // bras vers les cocottes
    arms.forEach((A) => {
      const sh = shC.clone().add(V(A.s * sW, 0, 0));
      const hd = hoods[A.s < 0 ? 0 : 1].clone().applyAxisAngle(V(0, 0, 1), roll);
      const el = ik(sh, hd, 0.3, 0.28, V(A.s * 0.5, -0.6, -0.4));
      placeLimb(A.up, sh, el); placeLimb(A.fore, el, hd);
      A.elbow.position.copy(el); A.hand.position.copy(hd);
      A.sleeve.position.copy(sh).lerp(el, 0.82); A.sleeve.quaternion.copy(A.up.quaternion);
    });
  };
  root.userData.animate(0, 0, 0);
  return root;
}
