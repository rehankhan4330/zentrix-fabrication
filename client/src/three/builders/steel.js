/**
 * Steel works builders: staircase railing, glass balcony railing, gas cylinder trolley, SS table and
 * SS food cart. Same helpers, shared materials (finish switcher) and glass as the shop builders.
 * Loaded on demand (dynamic import) the first time a steel object or the Steel scene is opened.
 *
 *   makeStairRailing()  makeGlassRailing()  makeCylinderTrolley()  makeSSTable()  makeFoodCart()
 *   buildSteelItem(id)  + STEEL_FRAMING[id] for the hero viewer
 */
import * as THREE from 'three';
import { RB, mesh, bar, sqBar, getShared, contactShadowPlane } from '../materials.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** Flat helper planes (contact shadows) stay out of the blueprint and the colliders. */
function shadow(g, w, d) {
  const cs = contactShadowPlane(w, d);
  cs.userData.noBlueprint = true;
  cs.userData.noCollide = true;
  g.add(cs);
}

/** Glass pane with the same material and render order as the shop glass, plus thin visible edges. */
function glassPane(w, h, t, x, y, z, { frosted = null } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, t), frosted || M.glass);
  pane.renderOrder = 2;
  pane.userData.glass = true;
  g.add(pane);
  // polished edges: what makes toughened glass read clearly in the scene
  for (const sx of [-1, 1]) {
    const e = new THREE.Mesh(RB(0.006, h, t + 0.002, 0.001), M.glassEdge);
    e.position.x = (sx * w) / 2;
    e.renderOrder = 2;
    g.add(e);
  }
  const top = new THREE.Mesh(RB(w, 0.006, t + 0.002, 0.001), M.glassEdge);
  top.position.y = h / 2;
  top.renderOrder = 2;
  g.add(top);
  g.position.set(x, y, z);
  return g;
}

/** Round base plate with four bolts (railing posts, spigots). */
function basePlate(x, y, z, r = 0.055) {
  const { M } = getShared();
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(mesh(new THREE.CylinderGeometry(r, r, 0.01, 20), M.steel, 0, 0.005, 0));
  const bolt = new THREE.CylinderGeometry(0.008, 0.008, 0.012, 6);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    g.add(mesh(bolt, M.chrome, Math.cos(a) * r * 0.68, 0.014, Math.sin(a) * r * 0.68, { cast: false }));
  }
  return g;
}

/* ------------------------------------------------------------------ 1. staircase railing */
/**
 * Short flight of steps (rising along +x) with an SS handrail, round posts on base plates,
 * three rods through the posts parallel to the handrail, and end caps.
 */
export function makeStairRailing({ steps = 6, rise = 0.17, run = 0.28, width = 1.1, railH = 0.92 } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const L = steps * run;
  const x0 = -L / 2;
  const zRail = width / 2 - 0.07;

  for (let i = 0; i < steps; i++) {
    const h = (i + 1) * rise;
    g.add(mesh(RB(run, h, width, 0.006), M.pavement, x0 + i * run + run / 2, h / 2, 0));
    // tread nosing strip
    g.add(mesh(RB(0.03, 0.012, width - 0.02, 0.003), M.steelDark, x0 + (i + 1) * run - 0.02, h + 0.006, 0, { cast: false }));
  }

  // posts on steps 0, 2, 4 ... and the last step
  const postSteps = [];
  for (let i = 0; i < steps; i += 2) postSteps.push(i);
  if (postSteps[postSteps.length - 1] !== steps - 1) postSteps.push(steps - 1);
  const slope = rise / run;
  const xAt = (i) => x0 + i * run + run / 2;
  const tread = (i) => (i + 1) * rise;
  // handrail height above the line of the nosings
  const railY = (x) => (x - x0) * slope + railH;

  for (const i of postSteps) {
    const x = xAt(i);
    const y0 = tread(i);
    g.add(basePlate(x, y0, zRail));
    g.add(bar(V(x, y0, zRail), V(x, railY(x), zRail), 0.022, M.steel, 14));
  }
  const xa = xAt(postSteps[0]);
  const xb = xAt(postSteps[postSteps.length - 1]);
  // handrail (round tube) slightly past the end posts, with end caps
  const ext = 0.12;
  const a = V(xa - ext, railY(xa - ext) + 0.03, zRail);
  const b = V(xb + ext, railY(xb + ext) + 0.03, zRail);
  g.add(bar(a, b, 0.025, M.steel, 16));
  const cap = new THREE.SphereGeometry(0.027, 14, 10);
  g.add(mesh(cap, M.steel, a.x, a.y, a.z), mesh(cap, M.steel, b.x, b.y, b.z));
  // three rods through the posts
  for (const k of [0.24, 0.48, 0.72]) {
    const dy = railH * k;
    g.add(bar(V(xa - 0.05, railY(xa - 0.05) - railH + dy + 0.03, zRail), V(xb + 0.05, railY(xb + 0.05) - railH + dy + 0.03, zRail), 0.009, M.steel, 10));
  }

  shadow(g, L * 1.4, width * 1.6);
  g.userData.size = { w: L, h: steps * rise + railH, d: width };
  return g;
}

/* ------------------------------------------------------------------ 2. glass balcony railing */
/**
 * Toughened glass panels on SS spigots, an SS top rail and end posts. `slab` adds a balcony slab
 * under it (hero viewer); `etched` gives every panel a frosted band, `frosted` the middle panel fully.
 */
export function makeGlassRailing({ panels = 3, panelW = 0.78, h = 1.0, slab = true, etched = true, frosted = true } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const gap = 0.05;
  const W = panels * panelW + (panels - 1) * gap;
  const base = slab ? 0.16 : 0;

  if (slab) {
    g.add(mesh(RB(W + 0.3, 0.16, 1.1, 0.01), M.pavement, 0, 0.08, -0.45));
    g.add(mesh(RB(W + 0.3, 0.02, 1.1, 0.004), M.wallAccent, 0, 0.17, -0.45, { cast: false }));
  }

  // frosted glass: own material (disposed with the model), same transparency trick as the shop glass
  const frost = new THREE.MeshStandardMaterial({
    color: 0xf4f8fa,
    metalness: 0,
    roughness: 0.55,
    transparent: true,
    opacity: 0.62,
    envMap: M.glass.envMap,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const band = new THREE.MeshStandardMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, roughness: 0.6, depthWrite: false });

  const paneH = h - 0.08;
  const y0 = base + 0.07;
  for (let i = 0; i < panels; i++) {
    const x = -W / 2 + panelW / 2 + i * (panelW + gap);
    const isFrost = frosted && panels > 2 && i === Math.floor(panels / 2);
    g.add(glassPane(panelW, paneH, 0.012, x, y0 + paneH / 2, 0, { frosted: isFrost ? frost : null }));
    if (etched && !isFrost) {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(panelW - 0.06, 0.07), band);
      m.position.set(x, y0 + paneH * 0.55, 0.008);
      m.userData.noBlueprint = true;
      m.userData.noCollide = true;
      g.add(m);
    }
    // two spigots per panel: base plate, round post and a clamp on the glass
    for (const dx of [-panelW * 0.3, panelW * 0.3]) {
      g.add(basePlate(x + dx, base, 0, 0.045));
      g.add(mesh(new THREE.CylinderGeometry(0.024, 0.026, 0.2, 16), M.steel, x + dx, base + 0.1, 0));
      g.add(mesh(RB(0.05, 0.08, 0.034, 0.006), M.steel, x + dx, base + 0.15, 0));
    }
  }
  // top rail (slotted round tube over the glass)
  g.add(bar(V(-W / 2 - 0.05, y0 + paneH + 0.02, 0), V(W / 2 + 0.05, y0 + paneH + 0.02, 0), 0.025, M.steel, 16));
  // end posts
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 + 0.05);
    g.add(basePlate(x, base, 0));
    g.add(bar(V(x, base, 0), V(x, y0 + paneH + 0.02, 0), 0.026, M.steel, 14));
    g.add(mesh(new THREE.SphereGeometry(0.029, 14, 10), M.steel, x, y0 + paneH + 0.02, 0));
  }

  shadow(g, W * 1.2, slab ? 1.6 : 0.6);
  g.userData.size = { w: W, h: base + h, d: slab ? 1.1 : 0.1 };
  return g;
}

/* ------------------------------------------------------------------ 3. gas cylinder trolley */
/** Orange LPG cylinder (no brand text) in a round SS ring frame on four black castors. */
export function makeCylinderTrolley() {
  const { M } = getShared();
  const g = new THREE.Group();
  const lpg = new THREE.MeshStandardMaterial({ color: 0xc8360a, metalness: 0.1, roughness: 0.42, envMap: M.steel.envMap, envMapIntensity: 0.35 });
  const castH = 0.09;
  const deck = castH + 0.03;

  // cylinder body + dome + foot ring + collar with valve
  const R = 0.155;
  const bodyH = 0.5;
  g.add(mesh(new THREE.CylinderGeometry(R, R, bodyH, 28), lpg, 0, deck + 0.05 + bodyH / 2, 0));
  const dome = mesh(new THREE.SphereGeometry(R, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), lpg, 0, deck + 0.05 + bodyH, 0);
  dome.scale.y = 0.62;
  g.add(dome);
  g.add(mesh(new THREE.CylinderGeometry(R * 0.92, R * 0.95, 0.06, 24, 1, true), lpg, 0, deck + 0.03, 0));
  const collarY = deck + 0.05 + bodyH + R * 0.62;
  g.add(mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.1, 20, 1, true), lpg, 0, collarY + 0.02, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.06, 12), M.chrome, 0, collarY + 0.01, 0));
  g.add(mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 12), M.rubber, 0, collarY + 0.05, 0));

  // frame: square deck plate, two rings, four uprights, push handle ring on top
  const ringR = R + 0.04;
  g.add(mesh(RB(0.42, 0.02, 0.42, 0.006), M.steel, 0, deck, 0));
  const ringGeo = new THREE.TorusGeometry(ringR, 0.011, 8, 40);
  for (const y of [deck + 0.14, deck + 0.42]) {
    const ring = mesh(ringGeo, M.steel, 0, y, 0);
    ring.rotation.x = Math.PI / 2;
    g.add(ring);
  }
  const topY = deck + 0.62;
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    const x = Math.cos(a) * ringR;
    const z = Math.sin(a) * ringR;
    g.add(bar(V(x, deck, z), V(x, topY, z), 0.011, M.steel, 10));
  }
  const top = mesh(new THREE.TorusGeometry(ringR, 0.014, 8, 40), M.steel, 0, topY, 0);
  top.rotation.x = Math.PI / 2;
  g.add(top);

  // castors: bracket + black wheel
  const wheel = new THREE.CylinderGeometry(0.04, 0.04, 0.028, 18);
  for (const [x, z] of [
    [-0.16, -0.16],
    [0.16, -0.16],
    [-0.16, 0.16],
    [0.16, 0.16],
  ]) {
    g.add(mesh(RB(0.05, 0.012, 0.05, 0.003), M.steel, x, deck - 0.016, z));
    g.add(mesh(RB(0.036, 0.05, 0.008, 0.002), M.steelDark, x, castH - 0.005, z - 0.017));
    g.add(mesh(RB(0.036, 0.05, 0.008, 0.002), M.steelDark, x, castH - 0.005, z + 0.017));
    const w = mesh(wheel, M.rubber, x, 0.04, z);
    w.rotation.x = Math.PI / 2;
    g.add(w);
  }

  shadow(g, 0.8, 0.8);
  g.userData.size = { w: 0.42, h: topY, d: 0.42 };
  return g;
}

/* ------------------------------------------------------------------ 4. SS table */
/** Brushed SS top with a rolled edge, square-tube legs with feet, undershelf and cross bracing. */
export function makeSSTable({ w = 1.5, d = 0.75, h = 0.86 } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const leg = 0.04;
  const topT = 0.035;
  const legH = h - topT;
  const lx = w / 2 - 0.06;
  const lz = d / 2 - 0.06;

  // top + rolled edge (round bar all round)
  g.add(mesh(RB(w, topT, d, 0.004), M.steel, 0, h - topT / 2, 0));
  const ey = h - topT / 2;
  g.add(bar(V(-w / 2, ey, d / 2), V(w / 2, ey, d / 2), 0.018, M.steel, 12));
  g.add(bar(V(-w / 2, ey, -d / 2), V(w / 2, ey, -d / 2), 0.018, M.steel, 12));
  g.add(bar(V(-w / 2, ey, -d / 2), V(-w / 2, ey, d / 2), 0.018, M.steel, 12));
  g.add(bar(V(w / 2, ey, -d / 2), V(w / 2, ey, d / 2), 0.018, M.steel, 12));

  const foot = new THREE.CylinderGeometry(0.022, 0.026, 0.03, 14);
  for (const x of [-lx, lx]) {
    for (const z of [-lz, lz]) {
      g.add(mesh(RB(leg, legH - 0.03, leg, 0.006), M.steel, x, 0.03 + (legH - 0.03) / 2, z));
      g.add(mesh(foot, M.rubber, x, 0.015, z));
    }
    // side apron under the top
    g.add(mesh(RB(leg * 0.8, 0.06, d - 0.12, 0.004), M.steel, x, h - topT - 0.03, 0));
  }
  // front / back aprons
  for (const z of [-lz, lz]) g.add(mesh(RB(w - 0.12, 0.06, leg * 0.8, 0.004), M.steel, 0, h - topT - 0.03, z));
  // undershelf
  g.add(mesh(RB(w - 0.1, 0.02, d - 0.1, 0.004), M.steel, 0, 0.2, 0));
  // cross bracing on the back
  const by0 = 0.24;
  const by1 = h - topT - 0.08;
  g.add(sqBar(V(-lx, by0, -lz), V(lx, by1, -lz), 0.022, M.steel));
  g.add(sqBar(V(lx, by0, -lz), V(-lx, by1, -lz), 0.022, M.steel));

  shadow(g, w * 1.3, d * 1.6);
  g.userData.size = { w, h, d };
  return g;
}

/* ------------------------------------------------------------------ 5. SS food cart */
/**
 * Wheeled SS food cart: cabinet with doors and handles, glass display on top under a canopy with an
 * orange LED strip (emissive), etched Zentrix nameplate, side shelf, push handle and two big wheels.
 */
export function makeFoodCart({ w = 1.7, d = 0.8 } = {}) {
  const { M } = getShared();
  const g = new THREE.Group();
  const bodyY = 0.28;
  const bodyH = 0.62;
  const topY = bodyY + bodyH;

  // cabinet
  g.add(mesh(RB(w, bodyH, d, 0.012), M.steel, 0, bodyY + bodyH / 2, 0));
  g.add(mesh(RB(w + 0.04, 0.035, d + 0.04, 0.008), M.steel, 0, topY + 0.017, 0));
  // doors with handles (front = +z)
  const doorW = (w - 0.3) / 2;
  for (const sx of [-1, 1]) {
    const x = sx * (doorW / 2 + 0.04);
    g.add(mesh(RB(doorW, bodyH - 0.14, 0.012, 0.004), M.steel, x, bodyY + bodyH / 2 - 0.02, d / 2 + 0.006));
    g.add(bar(V(x - sx * (doorW / 2 - 0.08), bodyY + 0.3, d / 2 + 0.035), V(x - sx * (doorW / 2 - 0.08), bodyY + 0.46, d / 2 + 0.035), 0.008, M.chrome, 8));
  }
  // etched nameplate between the doors (existing Zentrix plate texture)
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.06), M.etched);
  plate.position.set(0, bodyY + bodyH - 0.07, d / 2 + 0.002);
  plate.userData.noBlueprint = true;
  g.add(plate);
  // orange accent strip at the base of the cabinet
  g.add(mesh(RB(w - 0.02, 0.025, 0.012, 0.004), M.orange, 0, bodyY + 0.05, d / 2 + 0.004, { cast: false }));

  // glass display on the back half of the top, with SS corner posts
  const gx = w * 0.7;
  const gd = d * 0.55;
  const gh = 0.36;
  const gz = -d / 2 + gd / 2 + 0.03;
  const gy = topY + 0.035;
  const glass = (gw, gH, gD, x, y, z) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(gw, gH, gD), M.glass);
    m.position.set(x, y, z);
    m.renderOrder = 2;
    m.userData.glass = true;
    return m;
  };
  g.add(glass(gx, gh, 0.01, 0, gy + gh / 2, gz + gd / 2));
  g.add(glass(gx, gh, 0.01, 0, gy + gh / 2, gz - gd / 2));
  g.add(glass(0.01, gh, gd, -gx / 2, gy + gh / 2, gz));
  g.add(glass(0.01, gh, gd, gx / 2, gy + gh / 2, gz));
  g.add(glass(gx, 0.01, gd, 0, gy + gh, gz));
  for (const x of [-gx / 2, gx / 2]) for (const z of [gz - gd / 2, gz + gd / 2]) g.add(mesh(RB(0.02, gh, 0.02, 0.004), M.steel, x, gy + gh / 2, z));

  // canopy on four posts + LED sign strip (emissive, no text)
  const canopyY = topY + 1.05;
  for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) {
    for (const z of [-d / 2 + 0.04, d / 2 - 0.04]) g.add(bar(V(x, topY + 0.035, z), V(x, canopyY, z), 0.014, M.steel, 10));
  }
  g.add(mesh(RB(w + 0.16, 0.04, d + 0.2, 0.01), M.steel, 0, canopyY + 0.02, 0));
  g.add(mesh(RB(w + 0.16, 0.16, 0.03, 0.008), M.steelDark, 0, canopyY - 0.07, d / 2 + 0.1));
  // emissive but not over-driven: ACES tone mapping washes a strong orange out to cream
  const led = new THREE.MeshStandardMaterial({ color: 0xff5a10, emissive: 0xff4f00, emissiveIntensity: 0.75, roughness: 0.5 });
  const strip = mesh(RB(w + 0.08, 0.045, 0.012, 0.006), led, 0, canopyY - 0.07, d / 2 + 0.118, { cast: false, receive: false });
  g.add(strip);

  // side shelf (right) on two brackets
  g.add(mesh(RB(0.3, 0.025, d * 0.8, 0.005), M.steel, w / 2 + 0.16, topY - 0.02, 0));
  for (const z of [-d * 0.3, d * 0.3]) g.add(sqBar(V(w / 2, topY - 0.24, z), V(w / 2 + 0.28, topY - 0.035, z), 0.018, M.steel));
  // push handle (left)
  g.add(bar(V(-w / 2, topY - 0.08, -d * 0.35), V(-w / 2 - 0.22, topY - 0.08, -d * 0.35), 0.014, M.steel, 10));
  g.add(bar(V(-w / 2, topY - 0.08, d * 0.35), V(-w / 2 - 0.22, topY - 0.08, d * 0.35), 0.014, M.steel, 10));
  g.add(bar(V(-w / 2 - 0.22, topY - 0.08, -d * 0.35), V(-w / 2 - 0.22, topY - 0.08, d * 0.35), 0.016, M.steel, 10));

  // two big wheels on an axle (right of centre) + two short legs on the left
  const R = 0.28;
  const wx = w * 0.18;
  const tyre = new THREE.TorusGeometry(R - 0.03, 0.03, 10, 36);
  const spokeGeo = new THREE.CylinderGeometry(0.006, 0.006, (R - 0.05) * 2, 6);
  for (const sz of [-1, 1]) {
    const z = sz * (d / 2 + 0.05);
    const wheel = new THREE.Group();
    wheel.position.set(wx, R, z);
    wheel.add(mesh(tyre, M.rubber, 0, 0, 0));
    for (let i = 0; i < 4; i++) {
      const s = mesh(spokeGeo, M.steel, 0, 0, 0, { cast: false });
      s.rotation.z = (i * Math.PI) / 4;
      wheel.add(s);
    }
    const hub = mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.05, 16), M.chrome, 0, 0, 0);
    hub.rotation.x = Math.PI / 2;
    wheel.add(hub);
    g.add(wheel);
  }
  g.add(bar(V(wx, R, -d / 2 - 0.06), V(wx, R, d / 2 + 0.06), 0.016, M.steelDark, 10));
  for (const z of [-d / 2 + 0.06, d / 2 - 0.06]) {
    g.add(mesh(RB(0.04, bodyY, 0.04, 0.006), M.steel, -w / 2 + 0.1, bodyY / 2, z));
    g.add(mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.02, 12), M.rubber, -w / 2 + 0.1, 0.01, z));
  }

  shadow(g, w * 1.35, d * 2);
  g.userData.size = { w, h: canopyY, d };
  return g;
}

/* ------------------------------------------------------------------ hero viewer */
const BUILD = {
  railing: () => makeStairRailing(),
  glassRailing: () => makeGlassRailing(),
  trolley: () => makeCylinderTrolley(),
  table: () => makeSSTable(),
  cart: () => makeFoodCart(),
};

export const STEEL_FRAMING = {
  railing: { target: [0, 0.85, 0], dist: 4.6, swing: true },
  glassRailing: { target: [0, 0.65, 0], dist: 4.4, swing: true },
  trolley: { target: [0, 0.45, 0], dist: 2.6, swing: false },
  table: { target: [0, 0.5, 0], dist: 3.6, swing: false },
  cart: { target: [0, 0.85, 0], dist: 4.6, swing: false },
};

/** One steel object for the hero viewer (wrapped like the other hero models). */
export function buildSteelItem(id) {
  const g = new THREE.Group();
  g.add((BUILD[id] || BUILD.railing)());
  return g;
}
