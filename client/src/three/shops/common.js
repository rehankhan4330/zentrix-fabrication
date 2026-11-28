/**
 * Shared shop shell (walls, floor, ceiling, shutter, sign board) and decor
 * (fans, tube lights, AC, CCTV, plants, crates, sacks, posters).
 * Shop interior: x in [-2.5, 2.5], z in [-7, 0]; the front opening is at z = 0.
 * INTERIM - replace with the reference port.
 */
import * as THREE from 'three';
import { RB, mesh, getShared, signTexture } from '../materials.js';

export const SHOP = { W: 5, D: 7, H: 3.2, openW: 4, openH: 2.6, wall: 0.15 };

/** XZ AABB of an object's meshes, ignoring flat helper planes (contact shadows). */
export function solidBox(obj, pad = 0) {
  const box = new THREE.Box3();
  const tmp = new THREE.Box3();
  obj.updateMatrixWorld(true);
  obj.traverse((o) => {
    if (!(o.isMesh || o.isInstancedMesh) || o.userData.noCollide || o.material?.map === getShared().T.contact) return;
    if (o.isInstancedMesh) return;
    if (!o.geometry.boundingBox) o.geometry.computeBoundingBox();
    tmp.copy(o.geometry.boundingBox).applyMatrix4(o.matrixWorld);
    box.union(tmp);
  });
  return { minX: box.min.x - pad, maxX: box.max.x + pad, minZ: box.min.z - pad, maxZ: box.max.z + pad };
}

export function place(obj, x, z, rotY = 0, y = 0) {
  obj.position.set(x, y, z);
  obj.rotation.y = rotY;
  return obj;
}

const noCast = (m) => {
  m.castShadow = false;
  m.receiveShadow = true;
  return m;
};

export function buildShell({ sign = 'Sample shop', sub = '', wallColor = 0xf1ede6, accent = '#ff6a1f' } = {}) {
  const { M } = getShared();
  const { W, D, H, openW, openH, wall } = SHOP;
  const g = new THREE.Group();
  const colliders = [];
  const own = []; // per-shop materials / textures for disposal handled by disposeTree

  const wallMat = M.wall.clone();
  wallMat.color.setHex(wallColor);
  wallMat.userData.shared = false;

  // floor
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0.001, -D / 2);
  floor.receiveShadow = true;
  g.add(floor);
  // walls
  g.add(noCast(mesh(RB(wall, H, D + wall, 0.01), wallMat, -W / 2 - wall / 2, H / 2, -D / 2)));
  g.add(noCast(mesh(RB(wall, H, D + wall, 0.01), wallMat, W / 2 + wall / 2, H / 2, -D / 2)));
  g.add(noCast(mesh(RB(W + wall * 2, H, wall, 0.01), wallMat, 0, H / 2, -D - wall / 2)));
  // dado / skirting stripe
  g.add(noCast(mesh(RB(0.02, 0.12, D, 0.004), M.wallAccent, -W / 2 + 0.01, 0.06, -D / 2)));
  g.add(noCast(mesh(RB(0.02, 0.12, D, 0.004), M.wallAccent, W / 2 - 0.01, 0.06, -D / 2)));
  // ceiling
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W + wall * 2, D + wall), M.ceiling);
  ceil.rotation.x = Math.PI / 2;
  ceil.position.set(0, H, -D / 2);
  g.add(ceil);
  // front pillars + lintel
  const side = (W - openW) / 2;
  g.add(noCast(mesh(RB(side + wall, H, wall * 1.4, 0.01), wallMat, -W / 2 + side / 2 - wall / 2, H / 2, 0)));
  g.add(noCast(mesh(RB(side + wall, H, wall * 1.4, 0.01), wallMat, W / 2 - side / 2 + wall / 2, H / 2, 0)));
  g.add(noCast(mesh(RB(openW, H - openH, wall * 1.4, 0.01), wallMat, 0, openH + (H - openH) / 2, 0)));

  // sign board
  const tex = signTexture(sign, { sub, accent });
  own.push(tex);
  const signMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6 });
  const board = mesh(RB(W + 0.2, 0.62, 0.08, 0.02), M.steelDark, 0, H + 0.36, 0.08);
  g.add(board);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.1, 0.54), signMat);
  face.position.set(0, H + 0.36, 0.125);
  g.add(face);

  // pavement + step
  const pave = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), M.pavement);
  pave.rotation.x = -Math.PI / 2;
  pave.position.set(0, -0.001, 4);
  pave.receiveShadow = true;
  g.add(pave);
  g.add(noCast(mesh(RB(openW + 0.2, 0.06, 0.3, 0.01), M.wallAccent, 0, 0.0, 0.2)));

  // shutter (rolls up): geometry top-anchored, scaled in Y
  const shGeo = new THREE.PlaneGeometry(openW, openH);
  shGeo.translate(0, -openH / 2, 0);
  const shutter = new THREE.Mesh(shGeo, M.shutter);
  shutter.position.set(0, openH, 0.11);
  shutter.castShadow = true;
  g.add(shutter);
  const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, openW + 0.1, 20), M.steel);
  housing.rotation.z = Math.PI / 2;
  housing.position.set(0, openH + 0.1, 0.16);
  g.add(housing);
  // guide channels
  g.add(mesh(RB(0.05, openH, 0.06, 0.006), M.steel, -openW / 2 - 0.02, openH / 2, 0.12));
  g.add(mesh(RB(0.05, openH, 0.06, 0.006), M.steel, openW / 2 + 0.02, openH / 2, 0.12));

  // colliders: walls + front pillars
  colliders.push(
    { minX: -W / 2 - wall, maxX: -W / 2, minZ: -D - wall, maxZ: 0.2 },
    { minX: W / 2, maxX: W / 2 + wall, minZ: -D - wall, maxZ: 0.2 },
    { minX: -W / 2 - wall, maxX: W / 2 + wall, minZ: -D - wall, maxZ: -D },
    { minX: -W / 2 - wall, maxX: -openW / 2, minZ: -0.2, maxZ: 0.2 },
    { minX: openW / 2, maxX: W / 2 + wall, minZ: -0.2, maxZ: 0.2 }
  );

  return { group: g, colliders, shutter, gate: { minX: -openW / 2, maxX: openW / 2, minZ: -0.12, maxZ: 0.18 } };
}

/* ---------------- decor ---------------- */
export function ceilingFan(x, z) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, SHOP.H, z);
  g.add(mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.35, 8), M.steelDark, 0, -0.175, 0, { cast: false }));
  const hub = new THREE.Group();
  hub.position.y = -0.37;
  hub.add(mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.07, 18), M.white, 0, 0, 0, { cast: false }));
  for (let i = 0; i < 3; i++) {
    const b = mesh(RB(0.55, 0.012, 0.11, 0.004), M.white, 0.33, 0, 0, { cast: false });
    const arm = new THREE.Group();
    arm.rotation.y = (i / 3) * Math.PI * 2;
    b.rotation.x = 0.08;
    arm.add(b);
    hub.add(arm);
  }
  g.add(hub);
  g.userData.update = (dt) => (hub.rotation.y += dt * 4.2);
  return g;
}

export function tubeLight(x, z, rotY = 0) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, SHOP.H - 0.04, z);
  g.rotation.y = rotY;
  g.add(mesh(RB(1.2, 0.04, 0.08, 0.01), M.white, 0, 0, 0, { cast: false }));
  g.add(mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.12, 10), M.tube, 0, -0.035, 0, { cast: false }).rotateZ(Math.PI / 2));
  return g;
}

export function acUnit(x, y, z, rotY = 0) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(mesh(RB(0.95, 0.3, 0.22, 0.05), M.white, 0, 0, 0, { cast: false }));
  g.add(mesh(RB(0.8, 0.03, 0.02, 0.008), M.wallAccent, 0, -0.1, 0.11, { cast: false }));
  return g;
}

export function cctv(x, y, z, rotY = 0) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;
  g.add(mesh(RB(0.06, 0.06, 0.06, 0.01), M.white, 0, 0, 0, { cast: false }));
  const cam = mesh(RB(0.08, 0.08, 0.18, 0.03), M.white, 0, -0.06, 0.1, { cast: false });
  cam.rotation.x = 0.4;
  g.add(cam);
  g.add(mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.01, 14), M.eye, 0, -0.1, 0.19, { cast: false }).rotateX(Math.PI / 2 + 0.4));
  return g;
}

export function plant(x, z, s = 1) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.scale.setScalar(s);
  g.add(mesh(new THREE.CylinderGeometry(0.18, 0.13, 0.32, 16), M.pot, 0, 0.16, 0));
  const leafGeo = new THREE.SphereGeometry(0.13, 10, 8); // one geometry shared by all leaves
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const leaf = mesh(leafGeo, M.green, Math.cos(a) * 0.1, 0.48 + (i % 3) * 0.1, Math.sin(a) * 0.1);
    leaf.scale.set(1, 1.3, 0.6);
    g.add(leaf);
  }
  return g;
}

export function crate(x, z, rotY = 0, color = 0xd08a3c) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85 });
  g.add(mesh(RB(0.5, 0.28, 0.34, 0.02), mat, 0, 0.14, 0));
  const { M } = getShared();
  const fruitGeo = new THREE.SphereGeometry(0.06, 10, 8); // shared by the 6 fruits
  for (let i = 0; i < 6; i++) {
    const f = mesh(fruitGeo, i % 2 ? M.orange : M.green, -0.18 + (i % 3) * 0.17, 0.31, -0.07 + Math.floor(i / 3) * 0.14);
    g.add(f);
  }
  return g;
}

export function sack(x, z, rotY = 0) {
  const { M } = getShared();
  const s = mesh(new THREE.SphereGeometry(0.24, 16, 12), M.sack, x, 0.26, z);
  s.scale.set(1, 1.15, 0.8);
  s.rotation.y = rotY;
  return s;
}

export function poster(text, x, y, z, rotY, { bg = '#ff6a1f', fg = '#1b1208', w = 0.7, h = 0.95, sub = '' } = {}) {
  const tex = signTexture(text, { bg, fg, accent: '#1b2430', w: 512, h: 700, sub });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.7 }));
  m.position.set(x, y, z);
  m.rotation.y = rotY;
  m.userData.noCollide = true;
  return m;
}

/** Simple counter props: cash register, small scale / bell, paper bag stack. */
export function counterProps(kind = 'grocery') {
  const { M } = getShared();
  const g = new THREE.Group();
  g.add(mesh(RB(0.32, 0.12, 0.26, 0.02), M.steelDark, 0.35, 0.06, -0.05));
  g.add(mesh(RB(0.26, 0.14, 0.02, 0.008), M.eye, 0.35, 0.18, -0.1).rotateX(-0.3));
  if (kind === 'grocery') {
    g.add(mesh(RB(0.28, 0.05, 0.24, 0.01), M.white, -0.35, 0.025, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.012, 16), M.chrome, -0.35, 0.06, 0));
  } else if (kind === 'medical') {
    for (let i = 0; i < 3; i++) g.add(mesh(RB(0.08, 0.12, 0.05, 0.01), M.white, -0.3 + i * 0.1, 0.06, 0.05));
  } else if (kind === 'mobile') {
    // small upright screen + a phone on a stand
    g.add(mesh(RB(0.05, 0.16, 0.05, 0.01), M.steelDark, -0.3, 0.08, -0.05));
    g.add(mesh(RB(0.3, 0.19, 0.02, 0.008), M.eye, -0.3, 0.25, -0.05));
    g.add(mesh(RB(0.07, 0.14, 0.01, 0.006), M.eye, 0.0, 0.08, 0.08).rotateX(-0.25));
  } else {
    g.add(mesh(RB(0.32, 0.05, 0.25, 0.01), new THREE.MeshStandardMaterial({ color: 0x81b29a, roughness: 0.9 }), -0.3, 0.025, 0));
    g.add(mesh(RB(0.32, 0.05, 0.25, 0.01), new THREE.MeshStandardMaterial({ color: 0xf2cc8f, roughness: 0.9 }), -0.3, 0.075, 0));
  }
  return g;
}
