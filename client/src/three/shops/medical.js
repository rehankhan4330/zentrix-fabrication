/** Sample medical store. INTERIM - replace with the reference port. */
import { rackUnit, stock } from '../builders/rack.js';
import { makeCounter } from '../builders/counter.js';
import { makeShopkeeper } from '../builders/people.js';
import { buildShell, place, solidBox, ceilingFan, tubeLight, acUnit, cctv, plant, poster, counterProps } from './common.js';

const PAL = ['#ffffff', '#cfe8ef', '#a8dadc', '#457b9d', '#e9f5db', '#f1faee', '#90be6d', '#f28482'];

export function buildMedical() {
  const shell = buildShell({ sign: 'Sample Medical', sub: 'Racks and counters by Zentrix', wallColor: 0xf3f6f7, accent: '#2a9d8f' });
  const g = shell.group;
  const colliders = [...shell.colliders];
  const animated = [];
  const solid = (o, pad = 0.02) => {
    g.add(o);
    colliders.push(solidBox(o, pad));
    return o;
  };

  // full-height racks behind the counter (back + both walls toward the back)
  for (const x of [-1.55, 0, 1.55]) {
    const r = place(rackUnit({ w: 1.5, h: 2.4, d: 0.35, shelves: 8 }), x, -6.82, 0);
    solid(r);
    r.add(stock(r, { kind: 'boxes', palette: PAL, seed: 11 + x, fill: 0.9 }));
  }
  for (const z of [-4.2, -5.85]) {
    for (const [x, rot] of [
      [-2.32, Math.PI / 2],
      [2.32, -Math.PI / 2],
    ]) {
      const r = place(rackUnit({ w: 1.6, h: 2.4, d: 0.35, shelves: 8 }), x, z, rot);
      solid(r);
      r.add(stock(r, { kind: z < -5 ? 'bottles' : 'boxes', palette: PAL, seed: z * x }));
    }
  }
  // long glass display counter along the right side (keeps the centre aisle and the back wall reachable)
  const c1 = place(makeCounter({ w: 2.6, h: 1.0, d: 0.6 }), 1.55, -2.5, -Math.PI / 2);
  solid(c1);
  const p = counterProps('medical');
  p.position.set(0.6, 1.0, 0);
  c1.add(p);
  // side counter on the left, facing the aisle
  const c2 = place(makeCounter({ w: 1.2, h: 1.0, d: 0.6 }), -1.7, -2.0, Math.PI / 2);
  solid(c2);

  const keeper = place(makeShopkeeper({ shirt: 0xffffff }), 2.12, -2.5, -Math.PI / 2);
  g.add(keeper);
  colliders.push({ minX: 1.85, maxX: 2.5, minZ: -3.8, maxZ: -1.2 }); // behind the counter
  animated.push(keeper);

  for (const z of [-1.6, -5]) {
    const f = ceilingFan(0, z);
    g.add(f);
    animated.push(f);
  }
  g.add(tubeLight(-1.2, -2, Math.PI / 2), tubeLight(1.2, -2, Math.PI / 2), tubeLight(0, -5.4));
  g.add(acUnit(-1.2, 2.75, -6.9));
  g.add(cctv(2.4, 2.95, -0.3, -Math.PI * 0.75));
  g.add(poster('+', -2.42, 1.7, -1.4, Math.PI / 2, { bg: '#2a9d8f', fg: '#ffffff', sub: 'Sample sign' }));
  solid(plant(-2.6, 0.8));
  solid(plant(-2.2, -0.6, 0.8));

  return {
    group: g,
    colliders,
    animated,
    shutter: shell.shutter,
    gate: shell.gate,
    hotspots: {
      outside: { x: 0, z: 3.4, yaw: 0, pitch: -0.04 },
      entrance: { x: 0, z: 0.5, yaw: 0, pitch: -0.06 },
      racks: { x: -0.9, z: -4.6, yaw: Math.PI / 2 - 0.15, pitch: -0.08 },
      counter: { x: 0.45, z: -2.5, yaw: -Math.PI / 2, pitch: -0.14 },
      back: { x: 0, z: -5.3, yaw: 0, pitch: -0.04 },
    },
  };
}
