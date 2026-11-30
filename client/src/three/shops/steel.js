/**
 * "Steel works" walk scene: a workshop frontage (same shell, shutter and gate as the shops) with a
 * staircase + SS railing up to a landing with a glass railing on the left, and a street stall area
 * (food cart, SS table, gas cylinder trolley) on the right. Inside: an SS work table, a trolley and a
 * glass railing sample. Loaded on demand the first time the Steel tab is opened.
 */
import { makeStairRailing, makeGlassRailing, makeCylinderTrolley, makeSSTable, makeFoodCart } from '../builders/steel.js';
import { RB, mesh, getShared } from '../materials.js';
import { buildShell, place, solidBox, ceilingFan, tubeLight, cctv, plant } from './common.js';

export function buildSteel() {
  const { M } = getShared();
  const shell = buildShell({ sign: 'Sample Steel Works', sub: 'Railings, carts and tables by Zentrix', wallColor: 0xeef0f2, accent: '#ff6a1f' });
  const g = shell.group;
  const colliders = [...shell.colliders];
  const animated = [];
  const solid = (o, pad = 0.02) => {
    g.add(o);
    colliders.push(solidBox(o, pad));
    return o;
  };

  /* ---- left, outside: staircase with SS railing up to a landing with a glass railing ---- */
  const steps = 6;
  const rise = 0.17;
  const run = 0.28;
  const width = 1.1;
  const stairX = -3.75;
  const stairZ = 2.9; // centre of the flight; it climbs toward the shop (-z)
  // rotation +90deg: the flight's +x (up) points to -z, its railing side (+z) faces the plaza (+x)
  solid(place(makeStairRailing({ steps, rise, run, width }), stairX, stairZ, Math.PI / 2));
  const landH = steps * rise;
  const landD = 1.4;
  const landZ = stairZ - (steps * run) / 2 - landD / 2;
  solid(place(mesh(RB(width, landH, landD, 0.01), M.pavement), stairX, landZ, 0, landH / 2));
  // glass railing along the landing's open side (facing the plaza)
  const glassRail = makeGlassRailing({ panels: 2, panelW: 0.62, h: 1.0, slab: false });
  g.add(place(glassRail, stairX + width / 2 - 0.06, landZ, Math.PI / 2, landH));

  /* ---- right, outside: street stall area ---- */
  solid(place(makeFoodCart(), 3.35, 2.45, -Math.PI / 2));
  solid(place(makeSSTable({ w: 1.3, d: 0.7 }), 3.6, 4.55, -Math.PI / 2));
  solid(place(makeCylinderTrolley(), 3.95, 0.85, 0.4));
  solid(plant(-2.2, 1.0, 0.8));

  /* ---- inside the workshop ---- */
  solid(place(makeSSTable({ w: 1.8, d: 0.8 }), 0, -6.45, 0));
  solid(place(makeCylinderTrolley(), 1.75, -6.4, 0));
  solid(place(makeGlassRailing({ panels: 3, panelW: 0.7, h: 1.0, slab: false }), -2.25, -3.6, Math.PI / 2));
  solid(place(makeSSTable({ w: 1.2, d: 0.6 }), 2.1, -3.2, -Math.PI / 2));

  const fan = ceilingFan(0, -3.2);
  g.add(fan);
  animated.push(fan);
  g.add(tubeLight(-1.2, -2.2, Math.PI / 2), tubeLight(1.2, -2.2, Math.PI / 2), tubeLight(0, -5.4));
  g.add(cctv(2.4, 2.95, -0.3, -Math.PI * 0.75));

  return {
    group: g,
    colliders,
    animated,
    shutter: shell.shutter,
    gate: shell.gate,
    hotspots: {
      outside: { x: 0, z: 4.6, yaw: 0, pitch: -0.02 },
      entrance: { x: 0, z: 0.5, yaw: 0, pitch: -0.06 },
      racks: { x: -1.5, z: 4.6, yaw: 0.72, pitch: 0.04 }, // "Railings": stairs + glass landing
      counter: { x: 1.2, z: 2.9, yaw: -Math.PI / 2 + 0.12, pitch: -0.12 }, // "Food cart"
      back: { x: 0, z: -4.4, yaw: 0, pitch: -0.1 }, // "Workshop"
    },
  };
}
