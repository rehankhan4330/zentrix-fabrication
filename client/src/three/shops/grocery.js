/** Sample grocery / kirana shop. INTERIM - replace with the reference port. */
import { rackUnit, stock } from '../builders/rack.js';
import { makeCounter } from '../builders/counter.js';
import { makeShopkeeper } from '../builders/people.js';
import { buildShell, place, solidBox, ceilingFan, tubeLight, acUnit, cctv, plant, crate, sack, poster, counterProps } from './common.js';

const PAL = ['#e63946', '#f4a261', '#2a9d8f', '#457b9d', '#e9c46a', '#8ab17d', '#ffffff', '#d62828'];

export function buildGrocery() {
  const shell = buildShell({ sign: 'Sample Grocery', sub: 'Racks and counters by Zentrix' });
  const g = shell.group;
  const colliders = [...shell.colliders];
  const animated = [];
  const solid = (o, pad = 0.02) => {
    g.add(o);
    colliders.push(solidBox(o, pad));
    return o;
  };

  // left wall racks
  for (const z of [-1.6, -3.25, -4.9]) {
    const r = place(rackUnit({ w: 1.6, h: 2.2, d: 0.45, shelves: 6 }), -2.27, z, Math.PI / 2);
    solid(r);
    r.add(stock(r, { kind: 'packs', palette: PAL, seed: Math.abs(z * 10) }));
  }
  // back wall racks
  for (const x of [-1.55, 0, 1.55]) {
    const r = place(rackUnit({ w: 1.5, h: 2.2, d: 0.45, shelves: 6 }), x, -6.77, 0);
    solid(r);
    r.add(stock(r, { kind: x === 0 ? 'bottles' : 'packs', palette: PAL, seed: 7 + x }));
  }
  // right wall racks behind the counter zone
  for (const z of [-3.6, -5.25]) {
    const r = place(rackUnit({ w: 1.6, h: 2.2, d: 0.45, shelves: 6 }), 2.27, z, -Math.PI / 2);
    solid(r);
    r.add(stock(r, { kind: 'packs', palette: PAL, seed: 20 + z }));
  }
  // island double-sided rack: right of the centre aisle, so the walk-in from the shutter stays clear
  const island = place(rackUnit({ w: 2.0, h: 1.5, d: 0.6, shelves: 4, double: true }), 1.0, -4.0, Math.PI / 2);
  solid(island);
  island.add(stock(island, { kind: 'packs', palette: PAL, seed: 42 }));

  // counter + shopkeeper
  const counter = place(makeCounter({ w: 1.7, h: 1.0, d: 0.6 }), 1.55, -1.55, -Math.PI / 2);
  solid(counter);
  const props = counterProps('grocery');
  props.position.set(0, 1.0, 0);
  counter.add(props);
  const keeper = place(makeShopkeeper({ shirt: 0x3f6fb0 }), 2.12, -1.55, -Math.PI / 2);
  g.add(keeper);
  colliders.push({ minX: 1.85, maxX: 2.5, minZ: -2.5, maxZ: -0.6 });
  animated.push(keeper);

  // decor
  for (const z of [-2.2, -4.8]) {
    const f = ceilingFan(0, z);
    g.add(f);
    animated.push(f);
  }
  g.add(tubeLight(-1.4, -3.5, Math.PI / 2), tubeLight(1.4, -3.5, Math.PI / 2), tubeLight(0, -6.3));
  g.add(acUnit(1.2, 2.75, -6.88));
  g.add(cctv(-2.4, 2.95, -0.3, Math.PI * 0.75));
  g.add(poster('Fresh stock', 2.42, 1.6, -0.9, -Math.PI / 2, { sub: 'Sample poster' }));
  solid(plant(-2.6, 0.8));
  solid(plant(2.6, 0.8));
  solid(crate(-1.6, -0.55, 0.2));
  solid(sack(-0.95, -0.45));
  solid(sack(-1.05, -1.05, 0.6));

  return {
    group: g,
    colliders,
    animated,
    shutter: shell.shutter,
    gate: shell.gate,
    hotspots: {
      outside: { x: 0, z: 3.4, yaw: 0, pitch: -0.04 },
      entrance: { x: 0, z: 0.5, yaw: 0, pitch: -0.06 },
      racks: { x: -1.3, z: -2.6, yaw: Math.PI / 2 - 0.25, pitch: -0.12 },
      counter: { x: -0.3, z: -1.55, yaw: -Math.PI / 2, pitch: -0.2 },
      back: { x: 0, z: -5.4, yaw: 0, pitch: -0.06 },
    },
  };
}
