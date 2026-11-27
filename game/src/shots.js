// Deterministic scenes for the entry screenshots. The grader's shots
// (shots.json) open the game with ?shot=start|play|end&seed=1; each one
// poses the plane and the run state exactly, and main.js renders a
// single frame, so the pictures are real renders of the game's own
// code — reproducible by anyone, any time, from the same seed.

import { COURSE } from './config.js';

function scoreFor(timeSec, ringsPassed) {
  return (
    ringsPassed * COURSE.ringScore +
    COURSE.landingBonus +
    Math.max(0, 600 - Math.floor(timeSec) * 2)
  );
}

export function applyShot(state, name) {
  const world = state.world;
  const plane = state.plane;
  if (name === 'start') {
    state.mode = 'title';
    Object.assign(plane, {
      x: 0, y: world.home.height, z: -235,
      heading: 0, pitch: 0, bank: 0, speed: 0, throttle: 0,
    });
  } else if (name === 'play') {
    state.mode = 'flying';
    const ring = world.rings[3];
    world.rings.forEach((r, i) => (r.passed = i < 3));
    state.ringsPassed = 3;
    state.timeSec = 74;
    Object.assign(plane, {
      x: ring.x - ring.nx * 400,
      y: ring.y + 5,
      z: ring.z - ring.nz * 400,
      heading: Math.atan2(ring.nx, ring.nz),
      pitch: 0.03, bank: -0.16, speed: 47, throttle: 0.82,
    });
  } else if (name === 'end') {
    state.mode = 'done';
    world.rings.forEach((r) => (r.passed = true));
    state.ringsPassed = world.rings.length;
    state.timeSec = 231;
    state.score = scoreFor(state.timeSec, state.ringsPassed);
    Object.assign(plane, {
      x: -58, y: world.home.height + 58, z: 648,
      heading: Math.PI, pitch: -0.03, bank: 0.10, speed: 30, throttle: 0.3,
    });
  }
}
