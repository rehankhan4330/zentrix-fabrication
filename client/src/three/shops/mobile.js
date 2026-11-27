/**
 * Sample mobile & electronics shop. Built like the other shops (same shell, shutter, sign,
 * lights, colliders, hotspots, animated shopkeeper). Clear centre aisle from the shutter.
 * INTERIM - replace with the reference port.
 */
import * as THREE from 'three';
import { rackUnit, stock } from '../builders/rack.js';
import { makeCounter } from '../builders/counter.js';
import { makeShopkeeper } from '../builders/people.js';
import { getShared } from '../materials.js';
import { buildShell, place, solidBox, ceilingFan, tubeLight, acUnit, cctv, plant, poster, counterProps } from './common.js';

const BOXES = ['#1d2a33', '#2b2f34', '#f4f6f8', '#3a86ff', '#c9d1d9', '#ff6a1f', '#e9edf1'];

/** One InstancedMesh of boxes (frustumCulled = false). items: [x, y, z, sx, sy, sz, colour] */
function boxes(items, mat) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, items.length);
  im.frustumCulled = false;
  const m4 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const c = new THREE.Color();
  items.forEach(([x, y, z, sx, sy, sz, col], i) => {
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(sx, sy, sz));
    im.setMatrixAt(i, m4);
    im.setColorAt(i, c.set(col));
  });
  im.instanceMatrix.needsUpdate = true;
  if (im.instanceColor) im.instanceColor.needsUpdate = true;
  im.receiveShadow = true;
  im.userData.noBlueprint = true;
  return im;
}

/** Hanging pegs with small accessory packs on a rack's perforated back panel (above the shelves). */
function pegPacks(rack, y0, y1, seed) {
  const { M } = getShared();
  const { w, d } = rack.userData.size;
  const backZ = -d / 2 + 0.012;
  const pegs = [];
  const packs = [];
  let s = seed * 7919;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let y = y0; y <= y1; y += 0.3) {
    for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.2) {
      pegs.push([x, y, backZ + 0.06, 0.008, 0.008, 0.12, '#c9d1d9']);
      const n = 1 + Math.floor(rnd() * 3);
      for (let k = 0; k < n; k++) packs.push([x, y - 0.09, backZ + 0.04 + k * 0.025, 0.08, 0.13, 0.012, BOXES[Math.floor(rnd() * BOXES.length)]]);
    }
  }
  const g = new THREE.Group();
  const pegMat = M.chrome.clone();
  pegMat.userData.shared = false;
  g.add(boxes(pegs, pegMat));
  g.add(boxes(packs, new THREE.MeshStandardMaterial({ roughness: 0.6 })));
  return g;
}

/** Phone boxes laid out inside a glass display counter (counter-local coordinates). */
function phonesIn(counter) {
  const { w } = counter.userData.size;
  const baseH = 1.0 * 0.62; // makeCounter: glass case starts at 62 % of the height
  const items = [];
  for (const y of [baseH + 0.04, baseH + 0.03 + (1.0 - baseH - 0.03) * 0.45 + 0.01]) {
    for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.16) {
      items.push([x, y, -0.06, 0.08, 0.012, 0.16, BOXES[items.length % BOXES.length]]);
    }
  }
  return boxes(items, new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.2 }));
}

export function buildMobile() {
  const { M } = getShared();
  const shell = buildShell({ sign: 'Mobile & Electronics', sub: 'Racks and counters by Zentrix', wallColor: 0xf2f4f7, accent: '#3a86ff' });
  const g = shell.group;
  const colliders = [...shell.colliders];
  const animated = [];
  const solid = (o, pad = 0.02) => {
    g.add(o);
    colliders.push(solidBox(o, pad));
    return o;
  };

  // left wall: accessory racks with perforated backs, boxes on the shelves, pegs with packs above
  for (const z of [-2.6, -4.3]) {
    const r = place(rackUnit({ w: 1.6, h: 2.2, d: 0.45, shelves: 3 }), -2.27, z, Math.PI / 2);
    solid(r);
    r.add(stock(r, { kind: 'boxes', palette: BOXES, seed: 60 - z }));
    r.add(pegPacks(r, 1.45, 1.95, 3 - z));
  }
  // back wall: tall rack of electronics boxes
  const back = place(rackUnit({ w: 3.0, h: 2.3, d: 0.45, shelves: 6 }), 0, -6.77, 0);
  solid(back);
  back.add(stock(back, { kind: 'boxes', palette: BOXES, seed: 81 }));

  // charger / accessories rack near the entrance, one side only
  const chg = place(rackUnit({ w: 0.9, h: 1.6, d: 0.4, shelves: 2 }), -1.9, -0.75, Math.PI / 2);
  solid(chg);
  chg.add(pegPacks(chg, 0.45, 1.35, 11));

  // long glass display counter for phones along the right side, with LED strip
  const disp = place(makeCounter({ w: 3.0, h: 1.0, d: 0.6 }), 1.55, -3.75, -Math.PI / 2);
  solid(disp);
  disp.add(phonesIn(disp));
  const led = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.012, 0.02), M.tube);
  led.position.set(0, 0.97, 0.2);
  disp.add(led);

  // cash counter with the shopkeeper and a small screen (front right)
  const cash = place(makeCounter({ w: 1.2, h: 1.0, d: 0.6, glassTop: false }), 1.55, -1.0, -Math.PI / 2);
  solid(cash);
  const props = counterProps('mobile');
  props.position.set(0, 1.0, 0);
  cash.add(props);
  const keeper = place(makeShopkeeper({ shirt: 0x1d2a33 }), 2.12, -1.0, -Math.PI / 2);
  g.add(keeper);
  colliders.push({ minX: 1.85, maxX: 2.5, minZ: -1.6, maxZ: -0.4 });
  animated.push(keeper);

  // decor
  for (const z of [-2.2, -4.8]) {
    const f = ceilingFan(0, z);
    g.add(f);
    animated.push(f);
  }
  g.add(tubeLight(-1.4, -3.5, Math.PI / 2), tubeLight(1.4, -3.5, Math.PI / 2), tubeLight(0, -6.3));
  g.add(acUnit(-1.2, 2.75, -6.88));
  g.add(cctv(2.4, 2.95, -0.3, -Math.PI * 0.75));
  g.add(poster('Accessories', 2.42, 1.7, -5.9, -Math.PI / 2, { bg: '#3a86ff', fg: '#ffffff', sub: 'Sample poster' }));
  solid(plant(-2.6, 0.8));
  solid(plant(2.6, 0.8));

  return {
    group: g,
    colliders,
    animated,
    shutter: shell.shutter,
    gate: shell.gate,
    hotspots: {
      outside: { x: 0, z: 3.4, yaw: 0, pitch: -0.04 },
      entrance: { x: 0, z: 0.5, yaw: 0, pitch: -0.06 },
      racks: { x: -0.6, z: -3.4, yaw: Math.PI / 2 - 0.1, pitch: -0.08 },
      counter: { x: 0.5, z: -1.0, yaw: -Math.PI / 2, pitch: -0.15 },
      back: { x: 0, z: -5.4, yaw: 0, pitch: -0.04 },
    },
  };
}
