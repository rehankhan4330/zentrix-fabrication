/**
 * Window grill builder with design variants (incl. Indian sunrise and jaali patterns).
 * INTERIM - replace with the reference port.
 */
import * as THREE from 'three';
import { RB, mesh, getShared, bar, sqBar } from '../materials.js';

const W = 1.2;
const H = 1.4;
const Y0 = 0.5; // sill height in the hero scene

/** Clips segment p(t)=a+t(b-a) to the inner rectangle. */
function clip(a, b, minX, maxX, minY, maxY) {
  let t0 = 0;
  let t1 = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const tests = [
    [-dx, a.x - minX],
    [dx, maxX - a.x],
    [-dy, a.y - minY],
    [dy, maxY - a.y],
  ];
  for (const [p, q] of tests) {
    if (p === 0) {
      if (q < 0) return null;
    } else {
      const r = q / p;
      if (p < 0) t0 = Math.max(t0, r);
      else t1 = Math.min(t1, r);
    }
  }
  if (t0 > t1) return null;
  return [new THREE.Vector3(a.x + t0 * dx, a.y + t0 * dy, 0), new THREE.Vector3(a.x + t1 * dx, a.y + t1 * dy, 0)];
}

export function buildGrill(design = 'straight') {
  const { M } = getShared();
  const g = new THREE.Group();
  const f = 0.04;
  const minX = -W / 2 + f;
  const maxX = W / 2 - f;
  const minY = Y0 + f;
  const maxY = Y0 + H - f;

  // window opening context: wall pieces + sill + glass
  const wall = new THREE.Group();
  wall.add(mesh(RB(0.35, H + 0.5, 0.2, 0.01), M.wall, -W / 2 - 0.175, Y0 + H / 2 - 0.05, -0.12));
  wall.add(mesh(RB(0.35, H + 0.5, 0.2, 0.01), M.wall, W / 2 + 0.175, Y0 + H / 2 - 0.05, -0.12));
  wall.add(mesh(RB(W + 0.7, 0.2, 0.2, 0.01), M.wall, 0, Y0 + H + 0.1, -0.12));
  wall.add(mesh(RB(W + 0.7, 0.06, 0.3, 0.01), M.wallAccent, 0, Y0 - 0.03, -0.08));
  wall.add(mesh(RB(W + 0.7, Y0 - 0.06, 0.2, 0.01), M.wall, 0, (Y0 - 0.06) / 2, -0.12));
  const pane = new THREE.Mesh(new THREE.PlaneGeometry(W, H), M.glass);
  pane.position.set(0, Y0 + H / 2, -0.16);
  pane.userData.glass = true;
  wall.add(pane);
  wall.userData.noBlueprint = true;
  g.add(wall);

  // frame
  g.add(mesh(RB(W, f, f, 0.006), M.steel, 0, Y0 + f / 2, 0));
  g.add(mesh(RB(W, f, f, 0.006), M.steel, 0, Y0 + H - f / 2, 0));
  g.add(mesh(RB(f, H, f, 0.006), M.steel, -W / 2 + f / 2, Y0 + H / 2, 0));
  g.add(mesh(RB(f, H, f, 0.006), M.steel, W / 2 - f / 2, Y0 + H / 2, 0));

  const s = 0.016;
  const v = (x0, y0, x1, y1) => {
    const c = clip(new THREE.Vector3(x0, y0, 0), new THREE.Vector3(x1, y1, 0), minX, maxX, minY, maxY);
    if (c) g.add(sqBar(c[0], c[1], s, M.steel));
  };

  if (design === 'straight' || design === 'grid') {
    for (let x = minX + 0.11; x < maxX - 0.02; x += 0.11) v(x, minY, x, maxY);
    if (design === 'grid') for (let y = minY + 0.17; y < maxY - 0.02; y += 0.17) v(minX, y, maxX, y);
  } else if (design === 'diamond') {
    const step = 0.2;
    for (let k = -H * 2; k < W * 2; k += step) {
      v(minX + k, minY, minX + k + H, maxY);
      v(minX + k, maxY, minX + k + H, minY);
    }
    v(minX, (minY + maxY) / 2, maxX, (minY + maxY) / 2);
  } else if (design === 'sunrise') {
    // rays from the bottom centre + arcs: a classic Indian window pattern
    const cx = 0;
    const cy = minY;
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      v(cx, cy, cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
    }
    for (const r of [0.22, 0.42]) {
      const arc = new THREE.Mesh(new THREE.TorusGeometry(r, s / 2, 8, 40, Math.PI), M.steel);
      arc.position.set(cx, cy, 0);
      arc.castShadow = true;
      g.add(arc);
    }
    v(minX, minY + 0.75, maxX, minY + 0.75);
    for (let x = minX + 0.11; x < maxX; x += 0.11) v(x, minY + 0.75, x, maxY);
  } else if (design === 'jaali') {
    // jaali: rings and diamonds in a lattice
    const cols = 4;
    const rows = 5;
    const cw = (maxX - minX) / cols;
    const rh = (maxY - minY) / rows;
    for (let i = 1; i < cols; i++) v(minX + i * cw, minY, minX + i * cw, maxY);
    for (let j = 1; j < rows; j++) v(minX, minY + j * rh, maxX, minY + j * rh);
    const ring = new THREE.TorusGeometry(Math.min(cw, rh) * 0.36, s / 2, 8, 28);
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        const x = minX + (i + 0.5) * cw;
        const y = minY + (j + 0.5) * rh;
        const m = new THREE.Mesh(ring, M.steel);
        m.position.set(x, y, 0);
        m.castShadow = true;
        g.add(m);
        const dd = Math.min(cw, rh) * 0.5;
        v(x - dd, y, x, y + dd);
        v(x, y + dd, x + dd, y);
        v(x + dd, y, x, y - dd);
        v(x, y - dd, x - dd, y);
      }
    }
  }

  // fixing lugs
  for (const y of [Y0 + 0.2, Y0 + H - 0.2]) {
    g.add(bar(new THREE.Vector3(-W / 2 - 0.06, y, 0), new THREE.Vector3(-W / 2, y, 0), 0.008, M.steelDark));
    g.add(bar(new THREE.Vector3(W / 2, y, 0), new THREE.Vector3(W / 2 + 0.06, y, 0), 0.008, M.steelDark));
  }
  return g;
}
