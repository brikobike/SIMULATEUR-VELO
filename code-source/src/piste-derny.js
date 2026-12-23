// Derny du keirin : petit cyclomoteur noir et son pilote assis bien droit, en formes simples (origine au sol, avant = +z, comme le cycliste).
import * as THREE from 'three';
export function makeDerny() {
  const r = new THREE.Group(), M = (c, k = 0.5, m = 0.1) => new THREE.MeshStandardMaterial({ color: c, roughness: k, metalness: m }), noir = M(0x16181b, 0.4), gris = M(0x9aa2a8, 0.35, 0.7), pneu = M(0x101113, 0.9), tenue = M(0x20262c, 0.8), jaune = M(0xf4d35e, 0.6), peau = M(0xc68e63, 0.7);
  const met = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; r.add(o); return o; };
  const barre = (a, b, e, m, e2 = e) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), v = B.clone().sub(A), o = met(new THREE.CylinderGeometry(e2, e, v.length(), 12), m); o.position.copy(A).add(B).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); return o; };
  r.userData.roues = [-0.62, 0.62].map(z => { const g = new THREE.Group(); g.position.set(0, 0.31, z); const t = new THREE.Mesh(new THREE.TorusGeometry(0.275, 0.035, 10, 32).rotateY(Math.PI / 2), pneu), d = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.02, 24).rotateZ(Math.PI / 2), noir), l = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.44, 0.05), gris); t.castShadow = true; g.add(t, d, l); r.add(g); return g; });
  met(new THREE.BoxGeometry(0.2, 0.3, 0.42), gris, 0, 0.42, 0.02); met(new THREE.CapsuleGeometry(0.13, 0.36, 6, 14).rotateX(Math.PI / 2), noir, 0, 0.78, 0.12); met(new THREE.BoxGeometry(0.1, 0.05, 0.3), jaune, 0, 0.915, 0.12);
  for (const x of [-0.07, 0.07]) { barre([x, 0.31, 0.62], [x, 0.98, 0.4], 0.022, gris); barre([x, 0.31, -0.62], [x, 0.72, -0.2], 0.022, noir); } barre([-0.3, 1.06, 0.3], [0.3, 1.06, 0.3], 0.017, noir); barre([0, 0.95, 0.41], [0, 1.06, 0.3], 0.02, noir);
  met(new THREE.CapsuleGeometry(0.1, 0.18, 6, 12).rotateX(Math.PI / 2), noir, 0, 0.95, -0.22); met(new THREE.CylinderGeometry(0.05, 0.05, 0.5, 14).rotateZ(Math.PI / 2), pneu, 0, 0.42, -1.02); for (const x of [-0.18, 0.18]) barre([x, 0.42, -1.02], [x * 0.4, 0.5, -0.55], 0.012, gris);
  // pilote
  const t = barre([0, 0.98, -0.24], [0, 1.46, -0.14], 0.155, tenue, 0.19); t.scale.z = 0.72; met(new THREE.SphereGeometry(0.17, 16, 12), tenue, 0, 1.46, -0.14).scale.set(1.12, 0.6, 0.75);
  barre([0, 1.5, -0.13], [0, 1.62, -0.1], 0.055, peau); met(new THREE.SphereGeometry(0.115, 18, 14), peau, 0, 1.7, -0.07); const c = met(new THREE.SphereGeometry(0.145, 20, 14, 0, Math.PI * 2, 0, 1.75), noir, 0, 1.73, -0.09); c.rotation.x = -0.15; met(new THREE.BoxGeometry(0.03, 0.02, 0.2), jaune, 0, 1.875, -0.09);
  for (const x of [-1, 1]) { barre([x * 0.19, 1.45, -0.13], [x * 0.27, 1.2, 0.05], 0.055, tenue, 0.05); barre([x * 0.27, 1.2, 0.05], [x * 0.27, 1.08, 0.28], 0.045, tenue, 0.035); met(new THREE.SphereGeometry(0.045, 10, 8), noir, x * 0.27, 1.07, 0.3); barre([x * 0.1, 0.98, -0.22], [x * 0.17, 0.82, 0.2], 0.085, tenue, 0.07); barre([x * 0.17, 0.82, 0.2], [x * 0.15, 0.4, 0.08], 0.062, tenue, 0.045); met(new THREE.BoxGeometry(0.09, 0.08, 0.26), noir, x * 0.15, 0.34, 0.13); }
  r.visible = false; return r;
}
