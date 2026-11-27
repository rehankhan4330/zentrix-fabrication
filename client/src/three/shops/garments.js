/** Sample garments shop. INTERIM - replace with the reference port. */
import { rackUnit, stock, railUnit } from '../builders/rack.js';
import { makeCounter } from '../builders/counter.js';
import { makeShopkeeper, makeMannequin } from '../builders/people.js';
import { getShared, mesh, RB } from '../materials.js';
import { buildShell, place, solidBox, ceilingFan, tubeLight, acUnit, cctv, plant, poster, counterProps } from './common.js';

const PAL = ['#2f5d8a', '#c44536', '#f2cc8f', '#3d405b', '#81b29a', '#e07a5f', '#f4f1de', '#264653'];

export function buildGarments() {
  const shell = buildShell({ sign: 'Sample Garments', sub: 'Racks and counters by Zentrix', wallColor: 0xf4efe9, accent: '#c44536' });
  const g = shell.group;
  const colliders = [...shell.colliders];
  const animated = [];
  const solid = (o, pad = 0.02) => {
    g.add(o);
    colliders.push(solidBox(o, pad));
    return o;
  };

  // left wall: folded-clothes racks
  for (const z of [-1.7, -3.35, -5.0]) {
    const r = place(rackUnit({ w: 1.6, h: 2.3, d: 0.5, shelves: 6, back: true }), -2.25, z, Math.PI / 2);
    solid(r);
    r.add(stock(r, { kind: 'folded', palette: PAL, seed: 5 - z, fill: 0.8 }));
  }
  // garment rails either side of the centre aisle (clear walk-in from the shutter)
  solid(place(railUnit({ w: 1.5, palette: PAL }), -1.0, -2.6, Math.PI / 2));
  solid(place(railUnit({ w: 1.5, palette: PAL.slice().reverse() }), 1.0, -3.2, Math.PI / 2));
  // back wall rack
  for (const x of [-1.2, 0.4]) {
    const r = place(rackUnit({ w: 1.5, h: 2.3, d: 0.5, shelves: 6 }), x, -6.75, 0);
    solid(r);
    r.add(stock(r, { kind: 'folded', palette: PAL, seed: 30 + x }));
  }
  // counter at back right
  const c = place(makeCounter({ w: 1.5, h: 1.0, d: 0.6, glassTop: false }), 1.7, -5.3, -Math.PI / 2);
  solid(c);
  const p = counterProps('garments');
  p.position.set(0, 1.0, 0);
  c.add(p);
  const keeper = place(makeShopkeeper({ shirt: 0x3d405b }), 2.17, -5.3, -Math.PI / 2);
  g.add(keeper);
  colliders.push({ minX: 1.95, maxX: 2.5, minZ: -6.3, maxZ: -4.3 });
  animated.push(keeper);

  // mirror on right wall
  const { M } = getShared();
  const mirror = mesh(RB(0.04, 1.6, 0.7, 0.01), M.chrome, 2.47, 1.2, -2.6);
  g.add(mirror);
  g.add(mesh(RB(0.05, 1.7, 0.8, 0.01), M.steel, 2.49, 1.2, -2.6));

  // mannequins near the entrance
  solid(place(makeMannequin({ color: 0xc44536 }), -1.4, -0.8, 0.4));
  solid(place(makeMannequin({ color: 0x2f5d8a }), 1.5, -0.8, -0.4));

  for (const z of [-2, -4.6]) {
    const f = ceilingFan(-0.9, z);
    g.add(f);
    animated.push(f);
  }
  g.add(tubeLight(-1.4, -3.4, Math.PI / 2), tubeLight(1.4, -3.4, Math.PI / 2));
  g.add(acUnit(1.4, 2.75, -6.9));
  g.add(cctv(-2.4, 2.95, -0.3, Math.PI * 0.75));
  g.add(poster('New arrivals', 2.42, 1.6, -1.2, -Math.PI / 2, { bg: '#c44536', fg: '#ffffff', sub: 'Sample poster' }));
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
      racks: { x: -0.35, z: -2.4, yaw: Math.PI / 2 - 0.2, pitch: -0.08 },
      counter: { x: 0.55, z: -4.7, yaw: -1.2, pitch: -0.1 },
      back: { x: 0, z: -5.3, yaw: 0, pitch: -0.04 },
    },
  };
}
