/**
 * Shopkeeper (fair-skinned adult, closed-mouth smile, relaxed pose, head follows camera, blinks)
 * and a store mannequin. INTERIM - replace with the reference port.
 */
import * as THREE from 'three';
import { RB, mesh, getShared, contactShadowPlane } from '../materials.js';

export function makeShopkeeper({ shirt = 0x3f6fb0 } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const shirtMat = M.shirt.clone();
  shirtMat.color.setHex(shirt);
  shirtMat.userData.shared = false;

  // legs (mostly hidden behind the counter)
  g.add(mesh(RB(0.13, 0.82, 0.15, 0.05), M.trouser, -0.08, 0.41, 0));
  g.add(mesh(RB(0.13, 0.82, 0.15, 0.05), M.trouser, 0.08, 0.41, 0));
  // torso
  const torso = mesh(RB(0.4, 0.58, 0.22, 0.09), shirtMat, 0, 1.12, 0);
  g.add(torso);
  // collar
  g.add(mesh(RB(0.16, 0.04, 0.12, 0.02), shirtMat, 0, 1.42, 0.03));
  // arms relaxed down, slightly forward
  const arm = (side) => {
    const a = new THREE.Group();
    a.position.set(side * 0.24, 1.36, 0);
    a.add(mesh(RB(0.1, 0.32, 0.11, 0.045), shirtMat, 0, -0.16, 0));
    a.add(mesh(RB(0.085, 0.28, 0.09, 0.04), M.skin, 0, -0.46, 0.02));
    a.add(mesh(new THREE.SphereGeometry(0.048, 12, 10), M.skin, 0, -0.62, 0.03));
    a.rotation.x = -0.12;
    a.rotation.z = side * 0.06;
    return a;
  };
  g.add(arm(-1), arm(1));
  // neck
  g.add(mesh(new THREE.CylinderGeometry(0.05, 0.055, 0.08, 12), M.skin, 0, 1.46, 0));

  // head group (turns toward camera)
  const head = new THREE.Group();
  head.position.set(0, 1.6, 0);
  const skull = mesh(new THREE.SphereGeometry(0.115, 24, 18), M.skin, 0, 0, 0);
  skull.scale.set(0.92, 1.06, 0.98);
  head.add(skull);
  const hair = mesh(new THREE.SphereGeometry(0.12, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), M.hair, 0, 0.02, -0.008);
  hair.scale.set(0.95, 1.02, 1.02);
  head.add(hair);
  // ears
  head.add(mesh(new THREE.SphereGeometry(0.025, 8, 8), M.skin, -0.105, -0.005, 0));
  head.add(mesh(new THREE.SphereGeometry(0.025, 8, 8), M.skin, 0.105, -0.005, 0));
  // eyes (blink by scaling Y)
  const eyes = [];
  for (const x of [-0.04, 0.04]) {
    const e = mesh(new THREE.SphereGeometry(0.014, 10, 8), M.eye, x, 0.02, 0.103, { cast: false });
    eyes.push(e);
    head.add(e);
    const brow = mesh(RB(0.04, 0.008, 0.01, 0.003), M.hair, x, 0.052, 0.104, { cast: false });
    head.add(brow);
  }
  // nose
  head.add(mesh(new THREE.SphereGeometry(0.016, 8, 8), M.skin, 0, -0.012, 0.115, { cast: false }));
  // closed-mouth smile
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0045, 6, 16, Math.PI * 0.8), M.lip);
  smile.position.set(0, -0.05, 0.1);
  smile.rotation.z = Math.PI + Math.PI * 0.1;
  head.add(smile);
  g.add(head);

  g.add(contactShadowPlane(0.7, 0.5));

  let blinkT = 2 + Math.random() * 3;
  let breathe = Math.random() * 6;
  const tmp = new THREE.Vector3();
  g.userData.update = (dt, camera) => {
    breathe += dt;
    torso.scale.y = 1 + Math.sin(breathe * 1.6) * 0.008;
    // blink
    blinkT -= dt;
    let s = 1;
    if (blinkT < 0.12) s = Math.max(0.1, Math.abs(blinkT - 0.06) / 0.06);
    if (blinkT < 0) blinkT = 2.5 + Math.random() * 3.5;
    eyes.forEach((e) => (e.scale.y = s));
    // head follows camera (clamped)
    if (camera) {
      g.updateWorldMatrix(true, false);
      tmp.copy(camera.position);
      g.worldToLocal(tmp);
      const yaw = Math.atan2(tmp.x - head.position.x, tmp.z - head.position.z);
      const pitch = Math.atan2(tmp.y - (head.position.y + 0.02), Math.hypot(tmp.x, tmp.z));
      const ty = THREE.MathUtils.clamp(yaw, -0.9, 0.9);
      const tx = THREE.MathUtils.clamp(-pitch, -0.3, 0.3);
      const k = 1 - Math.exp(-dt * 4);
      head.rotation.y += (ty - head.rotation.y) * k;
      head.rotation.x += (tx - head.rotation.x) * k;
    }
  };
  return g;
}

export function makeMannequin({ color = 0xc44536 } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color, roughness: 0.9 });
  g.add(mesh(new THREE.CylinderGeometry(0.18, 0.2, 0.03, 24), M.steel, 0, 0.015, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.9, 8), M.chrome, 0, 0.47, 0));
  g.add(mesh(RB(0.36, 0.5, 0.2, 0.09), cloth, 0, 1.15, 0));
  g.add(mesh(RB(0.3, 0.22, 0.18, 0.08), cloth, 0, 0.84, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.08, 10), M.mannequin, 0, 1.44, 0));
  const h = mesh(new THREE.SphereGeometry(0.1, 18, 14), M.mannequin, 0, 1.56, 0);
  h.scale.set(0.9, 1.1, 0.95);
  g.add(h);
  g.add(contactShadowPlane(0.6, 0.6));
  return g;
}
