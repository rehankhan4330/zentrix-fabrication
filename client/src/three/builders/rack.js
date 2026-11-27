/**
 * Rack builders: rackUnit (wall / island / double-sided), railUnit (garment rail),
 * stock() (InstancedMesh product packs). INTERIM - replace with the reference port.
 */
import * as THREE from 'three';
import { RB, mesh, getShared, contactShadowPlane } from '../materials.js';

/**
 * @param {object} o
 * @param {number} o.w width  @param {number} o.h height  @param {number} o.d depth
 * @param {number} o.shelves number of shelves
 * @param {boolean} o.double double-sided (island)
 * @param {boolean} o.back perforated back panel
 * @param {boolean} o.glassShelves toughened-glass shelf boards (default steel)
 */
export function rackUnit({ w = 1.2, h = 2.0, d = 0.4, shelves = 5, double = false, back = true, glassShelves = false } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const post = 0.04;
  const xs = [-w / 2 + post / 2, w / 2 - post / 2];
  // long racks (configurator, > 2.2 m) get intermediate uprights about every 1.2 m
  if (w > 2.2) {
    const spans = Math.ceil(w / 1.2);
    for (let i = 1; i < spans; i++) xs.push(-w / 2 + (i * w) / spans);
  }
  const zs = [-d / 2 + post / 2, d / 2 - post / 2];
  for (const x of xs) for (const z of zs) g.add(mesh(RB(post, h, post, 0.006), M.steel, x, h / 2, z));

  // kick plate
  g.add(mesh(RB(w - post * 2, 0.09, 0.012, 0.003), M.steel, 0, 0.055, d / 2 - 0.01));
  if (double) g.add(mesh(RB(w - post * 2, 0.09, 0.012, 0.003), M.steel, 0, 0.055, -d / 2 + 0.01));

  const shelfYs = [];
  const bottom = 0.12;
  const top = h - 0.12;
  for (let i = 0; i < shelves; i++) {
    const y = bottom + ((top - bottom) * i) / Math.max(1, shelves - 1);
    shelfYs.push(y);
    g.add(mesh(RB(w - 0.004, 0.022, d - 0.004, 0.005), glassShelves ? M.glass : M.steel, 0, y, 0));
    // front lip
    g.add(mesh(RB(w - 0.01, 0.035, 0.01, 0.003), M.steel, 0, y + 0.02, d / 2 - 0.006));
    if (double) g.add(mesh(RB(w - 0.01, 0.035, 0.01, 0.003), M.steel, 0, y + 0.02, -d / 2 + 0.006));
  }

  if (back) {
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(w - post * 2, h - 0.16), M.perf);
    panel.position.set(0, h / 2 + 0.02, double ? 0 : -d / 2 + 0.012);
    if (double) panel.material = M.perf;
    panel.receiveShadow = true;
    const panelBack = panel.clone();
    panelBack.rotation.y = Math.PI;
    panelBack.position.z -= 0.002;
    g.add(panel, panelBack);
  }

  // top cap
  g.add(mesh(RB(w, 0.03, d, 0.008), M.steel, 0, h + 0.015, 0));

  const cs = contactShadowPlane(w * 1.35, d * 2.2);
  cs.userData.noBlueprint = true;
  g.add(cs);

  g.userData.shelfYs = shelfYs;
  g.userData.size = { w, h, d, double };
  return g;
}

/**
 * Product stock as one InstancedMesh per rack (frustumCulled = false, as required).
 * @param {THREE.Group} rack rackUnit
 * @param {object} o  kind: 'packs' | 'boxes' | 'folded' | 'bottles' (or an array: one kind per shelf, alternating);
 *                    palette: colours; only: (shelfIndex) => boolean
 */
export function stock(rack, { kind = 'packs', palette, seed = 1, fill = 0.85, skipTop = true, only } = {}) {
  if (Array.isArray(kind)) {
    const grp = new THREE.Group();
    kind.forEach((k, j) => {
      grp.add(stock(rack, { kind: k, palette, seed: seed + j, fill, skipTop, only: (i) => i % kind.length === j }));
    });
    return grp;
  }
  const { M } = getShared();
  const { w, d, double } = rack.userData.size;
  const ys = rack.userData.shelfYs.slice(0, skipTop ? -1 : undefined).filter((_, i) => !only || only(i));
  const dims =
    kind === 'boxes' ? [0.07, 0.1, 0.05] : kind === 'folded' ? [0.26, 0.05, 0.22] : kind === 'bottles' ? [0.06, 0.18, 0.06] : [0.1, 0.16, 0.06];
  const cols = palette || ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#8ab17d', '#ffffff'];
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);

  const items = [];
  const sides = double ? [1, -1] : [1];
  for (const side of sides) {
    for (const y of ys) {
      const step = dims[0] + 0.015;
      const n = Math.floor((w - 0.1) / step);
      const rows = kind === 'folded' ? 1 : Math.max(1, Math.floor((d / (double ? 2 : 1) - 0.04) / (dims[2] + 0.02)));
      for (let r = 0; r < rows; r++) {
        for (let i = 0; i < n; i++) {
          if (rnd() > fill) continue;
          const stack = kind === 'folded' ? 1 + Math.floor(rnd() * 3) : 1;
          for (let k = 0; k < stack; k++) {
            items.push({
              x: -w / 2 + 0.06 + i * step + dims[0] / 2,
              y: y + 0.012 + dims[1] / 2 + k * dims[1],
              z: side * (d / (double ? 4 : 2) - 0.03 - r * (dims[2] + 0.02)) + (double ? 0 : 0),
              c: cols[Math.floor(rnd() * cols.length)],
              s: 0.85 + rnd() * 0.3,
            });
          }
        }
      }
    }
  }
  const geo = kind === 'bottles' ? new THREE.CylinderGeometry(dims[0] / 2, dims[0] / 2, dims[1], 10) : new THREE.BoxGeometry(...dims);
  const mat = kind === 'packs' ? M.packs.clone() : new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0 });
  mat.userData.shared = false;
  const im = new THREE.InstancedMesh(geo, mat, Math.max(1, items.length));
  im.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const col = new THREE.Color();
  items.forEach((it, i) => {
    m4.compose(new THREE.Vector3(it.x, it.y, it.z), q, new THREE.Vector3(1, it.s, 1));
    im.setMatrixAt(i, m4);
    im.setColorAt(i, col.set(it.c));
  });
  im.count = items.length;
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.receiveShadow = true;
  im.userData.noBlueprint = true;
  return im;
}

/** Garment rail with hanging clothes. */
export function railUnit({ w = 1.4, h = 1.6, palette } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const cols = palette || ['#2f5d8a', '#c44536', '#f2cc8f', '#3d405b', '#81b29a', '#e07a5f', '#f4f1de'];
  g.add(mesh(RB(0.04, h, 0.04, 0.006), M.steel, -w / 2, h / 2, 0));
  g.add(mesh(RB(0.04, h, 0.04, 0.006), M.steel, w / 2, h / 2, 0));
  const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, w + 0.06, 12), M.steel);
  rail.rotation.z = Math.PI / 2;
  rail.position.y = h - 0.03;
  rail.castShadow = true;
  g.add(rail);
  g.add(mesh(RB(0.5, 0.03, 0.4, 0.006), M.steel, -w / 2, 0.015, 0));
  g.add(mesh(RB(0.5, 0.03, 0.4, 0.006), M.steel, w / 2, 0.015, 0));
  const n = Math.floor(w / 0.09);
  const geo = RB(0.42, 0.78, 0.035, 0.012);
  for (let i = 0; i < n; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.9 });
    const c = mesh(geo, mat, -w / 2 + 0.08 + i * 0.09, h - 0.46, 0);
    c.rotation.y = Math.PI / 2 + (i % 2 ? 0.08 : -0.06);
    g.add(c);
    const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.004, 6, 12, Math.PI), M.chrome);
    hanger.position.set(-w / 2 + 0.08 + i * 0.09, h - 0.05, 0);
    hanger.rotation.y = Math.PI / 2;
    g.add(hanger);
  }
  g.add(contactShadowPlane(w * 1.2, 0.8));
  return g;
}

/** Shop-type presets for the configurator (stock on the shelves + default depth). */
export const RACK_PRESETS = {
  medical: { kind: ['boxes', 'bottles'], d: 0.4, palette: ['#ffffff', '#cfe8ef', '#a8dadc', '#457b9d', '#e9f5db', '#f1faee', '#90be6d', '#f28482'] },
  kirana: { kind: 'packs', d: 0.45 },
  mobile: { kind: 'boxes', d: 0.4, glassShelves: true, palette: ['#1d2a33', '#2b2f34', '#f4f6f8', '#3a86ff', '#c9d1d9', '#ff6a1f'] },
  garments: { kind: 'folded', d: 0.5, palette: ['#2f5d8a', '#c44536', '#f2cc8f', '#3d405b', '#81b29a', '#e07a5f', '#f4f1de', '#264653'] },
};

/**
 * Configurator rack: the same rackUnit + stock builders, parameterised.
 * @param {{shop: keyof RACK_PRESETS, lengthM: number, shelves: number}} o  shelves = shelves holding stock
 */
export function buildConfiguredRack({ shop = 'kirana', lengthM = 2.4, shelves = 5 } = {}) {
  const p = RACK_PRESETS[shop] || RACK_PRESETS.kirana;
  const g = new THREE.Group();
  // +1 board: the top shelf stays empty like the other racks
  const r = rackUnit({ w: lengthM, h: 2.1, d: p.d, shelves: shelves + 1, glassShelves: Boolean(p.glassShelves) });
  g.add(r);
  g.add(stock(r, { kind: p.kind, palette: p.palette, seed: 7, fill: 0.78 }));
  return g;
}

/** Hero viewer rack: wall rack with a few packs. */
export function buildRack() {
  const g = new THREE.Group();
  const r = rackUnit({ w: 1.3, h: 2.0, d: 0.42, shelves: 5 });
  g.add(r);
  const s = stock(r, { kind: 'packs', seed: 3, fill: 0.7 });
  g.add(s);
  return g;
}
