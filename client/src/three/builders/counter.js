/** Display / cash counter builder. INTERIM - replace with the reference port. */
import * as THREE from 'three';
import { RB, mesh, getShared, contactShadowPlane } from '../materials.js';

/**
 * @param {object} o  w,h,d  glassTop: display case on top  cash: cash drawer
 */
export function makeCounter({ w = 1.6, h = 0.95, d = 0.6, glassTop = true, cash = true } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const p = 0.04;
  const legs = [
    [-w / 2 + p / 2, -d / 2 + p / 2],
    [w / 2 - p / 2, -d / 2 + p / 2],
    [-w / 2 + p / 2, d / 2 - p / 2],
    [w / 2 - p / 2, d / 2 - p / 2],
  ];
  const baseH = glassTop ? h * 0.62 : h;
  for (const [x, z] of legs) g.add(mesh(RB(p, baseH, p, 0.006), M.steel, x, baseH / 2, z));

  // front + side panels
  g.add(mesh(RB(w - 0.01, baseH - 0.1, 0.016, 0.004), M.steel, 0, baseH / 2 + 0.03, d / 2 - 0.01));
  g.add(mesh(RB(0.016, baseH - 0.1, d - 0.02, 0.004), M.steel, -w / 2 + 0.01, baseH / 2 + 0.03, 0));
  g.add(mesh(RB(0.016, baseH - 0.1, d - 0.02, 0.004), M.steel, w / 2 - 0.01, baseH / 2 + 0.03, 0));
  // accent strip + etched plate
  g.add(mesh(RB(w - 0.02, 0.03, 0.02, 0.006), M.orange, 0, baseH * 0.25, d / 2 + 0.002));
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.08), M.etched);
  plate.position.set(0, baseH * 0.6, d / 2 + 0.003);
  g.add(plate);
  // plinth
  g.add(mesh(RB(w - 0.04, 0.07, d - 0.06, 0.006), M.steelDark, 0, 0.035, -0.01));
  // work top
  g.add(mesh(RB(w + 0.03, 0.03, d + 0.03, 0.008), M.steel, 0, baseH + 0.015, 0));

  if (glassTop) {
    const gh = h - baseH - 0.03;
    const y0 = baseH + 0.03;
    const glass = (gw, gH, gd, x, y, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(gw, gH, gd), M.glass);
      m.position.set(x, y, z);
      m.renderOrder = 2;
      m.userData.glass = true;
      return m;
    };
    g.add(glass(w - 0.04, gh, 0.01, 0, y0 + gh / 2, d / 2 - 0.02));
    g.add(glass(w - 0.04, gh, 0.01, 0, y0 + gh / 2, -d / 2 + 0.02));
    g.add(glass(0.01, gh, d - 0.04, -w / 2 + 0.02, y0 + gh / 2, 0));
    g.add(glass(0.01, gh, d - 0.04, w / 2 - 0.02, y0 + gh / 2, 0));
    g.add(glass(w - 0.02, 0.012, d - 0.02, 0, y0 + gh, 0));
    g.add(glass(w - 0.1, 0.008, d - 0.12, 0, y0 + gh * 0.45, 0));
    // corner posts
    for (const [x, z] of legs) g.add(mesh(RB(0.02, gh, 0.02, 0.004), M.steel, x * 0.985, y0 + gh / 2, z * 0.95));
  }

  if (cash) {
    g.add(mesh(RB(0.42, 0.11, 0.02, 0.006), M.steelDark, w / 2 - 0.3, baseH - 0.09, -d / 2 - 0.004));
    g.add(mesh(RB(0.12, 0.018, 0.02, 0.006), M.chrome, w / 2 - 0.3, baseH - 0.09, -d / 2 - 0.02));
  }

  const cs = contactShadowPlane(w * 1.3, d * 1.8);
  cs.userData.noBlueprint = true;
  g.add(cs);
  g.userData.size = { w, h, d };
  return g;
}

export function buildCounter() {
  const g = new THREE.Group();
  g.add(makeCounter({ w: 1.6, h: 1.0, d: 0.6 }));
  return g;
}
