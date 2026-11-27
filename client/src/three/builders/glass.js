/** Glass work: framed toughened-glass partition with a door. INTERIM - replace with the reference port. */
import * as THREE from 'three';
import { RB, mesh, getShared, contactShadowPlane } from '../materials.js';

export function buildGlass() {
  const { M } = getShared();
  const g = new THREE.Group();
  const W = 2.2;
  const H = 2.1;
  const ch = 0.05;
  // floor + head channels
  g.add(mesh(RB(W, ch, 0.07, 0.006), M.steel, 0, ch / 2, 0));
  g.add(mesh(RB(W, ch, 0.07, 0.006), M.steel, 0, H - ch / 2, 0));
  // side posts + mullions
  const posts = [-W / 2, -W / 2 + 0.75, 0.35, W / 2];
  for (const x of posts) g.add(mesh(RB(0.05, H, 0.07, 0.006), M.steel, x, H / 2, 0));

  const pane = (x0, x1, y0, y1, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, 0.012), M.glass);
    m.position.set((x0 + x1) / 2, (y0 + y1) / 2, z);
    m.renderOrder = 2;
    m.userData.glass = true;
    return m;
  };
  g.add(pane(-W / 2 + 0.025, -W / 2 + 0.725, ch, H - ch));
  g.add(pane(0.375, W / 2 - 0.025, ch, H - ch));
  // door leaf (slightly open)
  const door = new THREE.Group();
  door.position.set(-W / 2 + 0.775, 0, 0.03);
  const leafW = 0.35 - (-W / 2 + 0.775) - 0.03;
  door.add(pane(0, leafW, ch + 0.01, H - ch - 0.01));
  // patch fittings
  door.add(mesh(RB(0.14, 0.06, 0.03, 0.008), M.steel, 0.07, ch + 0.05, 0));
  door.add(mesh(RB(0.14, 0.06, 0.03, 0.008), M.steel, 0.07, H - ch - 0.05, 0));
  // handle
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.6, 12), M.chrome);
  handle.position.set(leafW - 0.08, 1.05, 0.05);
  handle.castShadow = true;
  door.add(handle);
  for (const y of [0.8, 1.3]) door.add(mesh(RB(0.02, 0.02, 0.05, 0.004), M.chrome, leafW - 0.08, y, 0.025));
  door.rotation.y = -0.35;
  g.add(door);

  // frosted manifestation band (safety strip)
  const band = new THREE.Mesh(
    new THREE.PlaneGeometry(W - 0.1, 0.08),
    new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, roughness: 0.6 })
  );
  band.position.set(0, 1.1, 0.008);
  band.userData.noBlueprint = true;
  g.add(band);

  const cs = contactShadowPlane(W * 1.2, 0.7);
  cs.userData.noBlueprint = true;
  g.add(cs);
  return g;
}
