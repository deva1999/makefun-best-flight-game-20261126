// The archipelago itself: one home island with the Kirana Field runway,
// seven outer islands scattered on a seeded chart, a course of eight
// glowing rings that visits them, and a sky full of slow clouds.
// Pure data in, pure data out — the renderer and the physics both read
// the same world, so what you see is exactly what you can hit.

import { COURSE, RUNWAY, WORLD } from './config.js';
import { makeRandom } from './random.js';

const ISLAND_NAMES = [
  'Pulau Bara', 'Pulau Ombak', 'Pulau Pasir', 'Pulau Karang',
  'Pulau Lumba', 'Pulau Tanjung', 'Pulau Senja',
];

// One island: a soft polygon plateau. `points` are the rim at plateau
// height; the renderer skirts them down to the sea.
function makeIsland(rand, x, z, radius, height, name) {
  const rim = [];
  const corners = rand.int(9, 12);
  for (let i = 0; i < corners; i++) {
    const a = (i / corners) * Math.PI * 2;
    const r = radius * rand.range(0.78, 1.12);
    rim.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r });
  }
  const trees = [];
  const treeCount = rand.int(4, 8);
  for (let i = 0; i < treeCount; i++) {
    const a = rand.range(0, Math.PI * 2);
    const r = radius * rand.range(0.15, 0.62);
    trees.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, s: rand.range(0.8, 1.5) });
  }
  return { x, z, radius, height, name, rim, trees, feature: 'none', featureA: rand.range(0, Math.PI * 2) };
}

export function buildWorld(seedText) {
  const rand = makeRandom(seedText ?? '1');

  // Home island: a broad plateau at the chart's centre, runway on top.
  const home = makeIsland(rand, 0, 0, 430, 24, 'Pulau Kirana');
  home.feature = 'field';

  const islands = [home];
  const bearings = [0.5, 1.25, 2.05, 2.8, 3.6, 4.4, 5.35];
  for (let i = 0; i < 7; i++) {
    const b = bearings[i] + rand.range(-0.18, 0.18);
    const dist = rand.range(1450, 2500);
    const isle = makeIsland(
      rand,
      Math.sin(b) * dist,
      Math.cos(b) * dist,
      rand.range(190, 360),
      rand.range(12, 40),
      ISLAND_NAMES[i],
    );
    isle.feature = i % 3 === 0 ? 'lighthouse' : i % 3 === 1 ? 'huts' : 'none';
    islands.push(isle);
  }

  // The mail course: a departure gate north of the field, one gate off
  // each of six islands, and a final gate lined up with the runway, so
  // passing the last ring puts the strip right under the nose.
  const rings = [];
  const gate = (x, y, z, fromX, fromZ) => {
    const dx = x - fromX;
    const dz = z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    rings.push({ x, y, z, nx: dx / len, nz: dz / len, r: COURSE.ringRadius, passed: false });
  };
  gate(0, 110, 640, 0, RUNWAY.zTo);
  let px = 0;
  let pz = 640;
  const visitOrder = [1, 2, 3, 4, 5, 6];
  for (const idx of visitOrder) {
    const isle = islands[idx];
    const toCx = isle.x - px;
    const toCz = isle.z - pz;
    const len = Math.hypot(toCx, toCz) || 1;
    const gx = isle.x - (toCx / len) * (isle.radius + 130);
    const gz = isle.z - (toCz / len) * (isle.radius + 130);
    gate(gx, isle.height + rand.range(95, 150), gz, px, pz);
    px = gx;
    pz = gz;
  }
  gate(0, 84, 760, px, pz);

  const clouds = [];
  for (let i = 0; i < 26; i++) {
    const a = rand.range(0, Math.PI * 2);
    const d = rand.range(500, 3100);
    clouds.push({
      x: Math.sin(a) * d,
      y: rand.range(270, 430),
      z: Math.cos(a) * d,
      s: rand.range(60, 150),
      drift: rand.range(1.5, 4),
    });
  }

  return {
    islands,
    home,
    rings,
    clouds,
    runway: {
      x: 0,
      zFrom: RUNWAY.zFrom,
      zTo: RUNWAY.zTo,
      width: RUNWAY.width,
      alt: home.height,
    },
    bounds: WORLD.bounds,
  };
}

// Plateau height of the ground at a chart point: the island's height
// inside its rim (shrunk a touch, so the beach reads as beach), else 0.
export function groundHeightAt(world, x, z) {
  let best = 0;
  for (const isle of world.islands) {
    const d = Math.hypot(x - isle.x, z - isle.z);
    if (d < isle.radius * 0.92 && isle.height > best) best = isle.height;
  }
  return best;
}

// Is the point over the runway strip itself?
export function overRunway(world, x, z) {
  const r = world.runway;
  return Math.abs(x - r.x) <= r.width / 2 && z >= r.zFrom && z <= r.zTo;
}
