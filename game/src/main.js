// SKYPOST — the game itself. A state machine (title, flying, splash,
// done) over a small honest flight model: throttle makes speed, bank
// makes turns, pitch makes climb, and slow flight makes sink. Fly the
// eight gates in order, then put the seaplane back on the Kirana Field
// strip, gently, to finish the mail run.

import { COURSE, PLANE } from './config.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { applyShot } from './shots.js';
import { buildWorld, groundHeightAt, overRunway } from './world.js';

const params = new URLSearchParams(window.location.search);
const seed = params.get('seed') ?? '1';
const shot = params.get('shot');

const canvas = document.getElementById('game');
const world = buildWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function freshPlane() {
  return {
    x: 0, y: world.home.height, z: -235,
    heading: 0, pitch: 0, bank: 0, speed: 0, throttle: 0,
  };
}

const state = {
  world,
  plane: freshPlane(),
  mode: 'title',
  ringsPassed: 0,
  timeSec: 0,
  score: 0,
  message: '',
  messageT: 0,
  splashT: 0,
  paused: false,
};

function resetRun() {
  world.rings.forEach((r) => (r.passed = false));
  state.plane = freshPlane();
  state.ringsPassed = 0;
  state.timeSec = 0;
  state.score = 0;
  state.message = '';
  state.messageT = 0;
}

function flash(text) {
  state.message = text;
  state.messageT = 2.4;
}

function respawn() {
  const plane = state.plane;
  const last = world.rings[state.ringsPassed - 1];
  if (last) {
    plane.x = last.x - last.nx * 80;
    plane.z = last.z - last.nz * 80;
    plane.y = last.y + 42;
    plane.heading = Math.atan2(last.nx, last.nz);
  } else {
    plane.x = 0;
    plane.z = 120;
    plane.y = 175;
    plane.heading = 0;
  }
  plane.pitch = 0;
  plane.bank = 0;
  plane.speed = 42;
  plane.throttle = 0.75;
  state.mode = 'flying';
}

function finish() {
  state.score =
    state.ringsPassed * COURSE.ringScore +
    COURSE.landingBonus +
    Math.max(0, 600 - Math.floor(state.timeSec) * 2);
  state.mode = 'done';
}

function update(dt) {
  const plane = state.plane;

  if (state.mode === 'title') {
    state.timeSec += dt; // the title scene stays alive: drifting clouds
    if (input.takeStart()) {
      resetRun();
      state.mode = 'flying';
      flash('DELIVER THE MAIL — FOLLOW THE GREEN GATE');
    }
    return;
  }
  if (state.mode === 'done') {
    if (input.takeStart()) {
      resetRun();
      state.mode = 'title';
    }
    return;
  }
  if (state.mode === 'splash') {
    state.splashT -= dt;
    if (state.splashT <= 0) respawn();
    return;
  }
  if (input.pause()) {
    if (!state.pauseHeld) {
      state.paused = !state.paused;
      state.pauseHeld = true;
    }
  } else {
    state.pauseHeld = false;
  }
  if (state.paused) {
    state.message = 'PAUSED';
    state.messageT = 0.2;
    return;
  }

  state.timeSec += dt;
  state.messageT = Math.max(0, state.messageT - dt);

  // Controls: throttle first, then the stick.
  if (input.throttleUp()) plane.throttle = Math.min(1, plane.throttle + 0.55 * dt);
  if (input.throttleDown()) plane.throttle = Math.max(0, plane.throttle - 0.55 * dt);
  const bankIn = Math.max(-1, Math.min(1, input.bank()));
  const pitchIn = Math.max(-1, Math.min(1, input.pitch()));
  const bankTarget = bankIn * PLANE.maxBank;
  const pitchTarget = pitchIn >= 0 ? pitchIn * PLANE.maxPitch : pitchIn * -PLANE.minPitch;
  plane.bank += (bankTarget - plane.bank) * Math.min(1, 3.4 * dt);
  plane.pitch += (pitchTarget - plane.pitch) * Math.min(1, 2.8 * dt);

  const ground = groundHeightAt(world, plane.x, plane.z);
  const onGround = plane.y <= ground + 0.6;

  // Speed chases the throttle; on the ground it can fall to a stop.
  const speedTarget = onGround
    ? plane.throttle * PLANE.maxSpeed
    : PLANE.idleSpeed + plane.throttle * (PLANE.maxSpeed - PLANE.idleSpeed);
  const rate = PLANE.accel * (speedTarget > plane.speed ? 0.8 : 1.5);
  plane.speed += Math.max(-rate * dt, Math.min(rate * dt, speedTarget - plane.speed));

  // Heading: taxi steering on the ground, banked turns in the air.
  if (onGround) {
    plane.heading += bankIn * 0.5 * dt * Math.min(1, plane.speed / 9);
  } else {
    const authority = Math.max(0.55, Math.min(1.5, 34 / Math.max(plane.speed, 1)));
    plane.heading += plane.bank * PLANE.turnPerBank * authority * dt;
  }

  // Travel.
  const horiz = plane.speed * Math.cos(plane.pitch);
  plane.x += Math.sin(plane.heading) * horiz * dt;
  plane.z += Math.cos(plane.heading) * horiz * dt;

  if (onGround) {
    plane.y = ground;
    if (plane.speed > 27 && plane.pitch > 0.06) plane.y = ground + 0.8; // liftoff
  } else {
    let vs = Math.sin(plane.pitch) * plane.speed;
    if (plane.speed < PLANE.minSpeed + 3) vs -= (PLANE.minSpeed + 3 - plane.speed) * 0.55;
    plane.y += vs * dt;
    const newGround = groundHeightAt(world, plane.x, plane.z);
    if (plane.y <= newGround + 0.6) {
      const gentle = vs > -4.5 && plane.speed < 38;
      if (overRunway(world, plane.x, plane.z) && state.ringsPassed === world.rings.length && gentle) {
        plane.y = newGround;
        finish();
        return;
      }
      if (newGround === 0 || !gentle) {
        state.mode = 'splash';
        state.splashT = 1.5;
        state.timeSec += COURSE.splashPenaltySec;
        return;
      }
      plane.y = newGround; // a firm but fair arrival on an island top: roll on
    }
  }
  plane.y = Math.min(plane.y, 620);

  // The next gate.
  const next = world.rings[state.ringsPassed];
  if (next) {
    const vx = plane.x - next.x;
    const vy = plane.y - next.y;
    const vz = plane.z - next.z;
    const along = vx * next.nx + vz * next.nz;
    const rx = vx - next.nx * along;
    const rz = vz - next.nz * along;
    const radial = Math.hypot(rx, vy, rz);
    if (Math.abs(along) < 16 && radial < next.r) {
      next.passed = true;
      state.ringsPassed += 1;
      flash(
        state.ringsPassed === world.rings.length
          ? 'ALL GATES FLOWN — LAND AT KIRANA FIELD'
          : `GATE ${state.ringsPassed} — MAIL AWAY!`,
      );
    }
  }

  // The edge of the chart.
  if (Math.abs(plane.x) > world.bounds || Math.abs(plane.z) > world.bounds) {
    if (state.messageT <= 0) flash('EDGE OF THE CHART — TURN BACK');
  }
}

if (shot) {
  applyShot(state, shot);
  renderer.draw(state);
  window.__shotReady = true;
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    update(dt);
    renderer.draw(state);
    window.__shotReady = true;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
