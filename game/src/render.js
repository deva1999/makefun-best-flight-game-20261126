// The renderer: a hand-rolled perspective painter over a 2D canvas.
// The camera rides behind the seaplane, so the world is projected
// relative to the plane every frame and painted far to near — sky, sea,
// islands, rings, clouds, the plane itself, then the lit instruments.
// No images, no fonts, no network: every pixel is drawn from the world
// data, which keeps the game fully offline and the screenshots honest.

import { COLOURS, WORLD } from './config.js';
import { groundHeightAt } from './world.js';

const TAU = Math.PI * 2;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0;
  let H = 0;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    W = Math.floor(canvas.clientWidth * dpr);
    H = Math.floor(canvas.clientHeight * dpr);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
  }
  window.addEventListener('resize', resize);
  resize();

  // Project a world point into screen space for the given camera.
  // Returns null when the point sits behind the camera.
  function projector(cam) {
    const sinH = Math.sin(cam.heading);
    const cosH = Math.cos(cam.heading);
    const sinP = Math.sin(cam.pitch);
    const cosP = Math.cos(cam.pitch);
    const sinB = Math.sin(cam.bank);
    const cosB = Math.cos(cam.bank);
    const focal = H * 0.92;
    const raw = (x, y, z) => {
      const dx = x - cam.x;
      const dy = y - cam.y;
      const dz = z - cam.z;
      const fwd = dx * sinH + dz * cosH;
      const right = dx * cosH - dz * sinH;
      const up = dy;
      const fwd2 = fwd * cosP + up * sinP;
      const up2 = -fwd * sinP + up * cosP;
      const right3 = right * cosB - up2 * sinB;
      const up3 = right * sinB + up2 * cosB;
      return { fwd2, right3, up3 };
    };
    const project = (x, y, z) => {
      const r = raw(x, y, z);
      if (r.fwd2 < 4) return null;
      const scale = focal / r.fwd2;
      return {
        sx: W / 2 + r.right3 * scale,
        sy: H / 2 + H * 0.03 - r.up3 * scale,
        scale,
        depth: r.fwd2,
      };
    };
    // For polygon corners only: a vertex behind the camera is pulled to
    // just in front of it and its screen position is fenced in, so a
    // landmass the camera stands on still paints instead of vanishing.
    project.clamped = (x, y, z) => {
      const r = raw(x, y, z);
      const fwd2 = Math.max(r.fwd2, 4);
      const scale = focal / fwd2;
      const fence = (v, m) => Math.max(-m, Math.min(m, v));
      return {
        sx: fence(W / 2 + r.right3 * scale, W * 3),
        sy: fence(H / 2 + H * 0.03 - r.up3 * scale, H * 3),
        scale,
        depth: fwd2,
      };
    };
    return project;
  }

  function poly(points, fill) {
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.sx, p.sy) : ctx.lineTo(p.sx, p.sy)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  function drawSkyAndSea(cam, project, world) {
    // The horizon line, from two level points far ahead left and right.
    const ahead = (side) => {
      const fx = cam.x + Math.sin(cam.heading) * 4200 + Math.cos(cam.heading) * side * 4200;
      const fz = cam.z + Math.cos(cam.heading) * 4200 - Math.sin(cam.heading) * side * 4200;
      return project(fx, cam.y, fz);
    };
    const hl = ahead(-1);
    const hr = ahead(1);
    const horizonY = hl && hr ? (hl.sy + hr.sy) / 2 : H * 0.52;
    const tilt = hl && hr ? hr.sy - hl.sy : 0;

    // Sea first, wall to wall; the sky is painted over the top of it.
    const seaGrad = ctx.createLinearGradient(0, horizonY - H * 0.1, 0, H);
    seaGrad.addColorStop(0, COLOURS.seaNear);
    seaGrad.addColorStop(1, COLOURS.seaDeep);
    ctx.fillStyle = seaGrad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(-W * 0.2, horizonY - tilt * 0.7 - H * 0.02);
    ctx.lineTo(W * 1.2, horizonY + tilt * 0.7 - H * 0.02);
    ctx.lineTo(W * 1.2, -H * 0.2);
    ctx.lineTo(-W * 0.2, -H * 0.2);
    ctx.closePath();
    ctx.clip();
    const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 1));
    skyGrad.addColorStop(0, COLOURS.skyTop);
    skyGrad.addColorStop(0.62, COLOURS.skyMid);
    skyGrad.addColorStop(1, COLOURS.skyLow);
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // The low sun, with a halo, wherever the chart says it hangs.
    const sunDir = {
      x: cam.x + Math.sin(WORLD.sunAzimuth) * 3900,
      y: cam.y + Math.sin(WORLD.sunElevation) * 3900,
      z: cam.z + Math.cos(WORLD.sunAzimuth) * 3900,
    };
    const sun = project(sunDir.x, sunDir.y, sunDir.z);
    if (sun) {
      const r = H * 0.16;
      const halo = ctx.createRadialGradient(sun.sx, sun.sy, 0, sun.sx, sun.sy, r);
      halo.addColorStop(0, 'rgba(255, 243, 194, 0.95)');
      halo.addColorStop(0.25, 'rgba(255, 214, 130, 0.55)');
      halo.addColorStop(1, 'rgba(255, 214, 130, 0)');
      ctx.fillStyle = halo;
      ctx.fillRect(sun.sx - r, sun.sy - r, r * 2, r * 2);
      ctx.beginPath();
      ctx.arc(sun.sx, sun.sy, H * 0.032, 0, TAU);
      ctx.fillStyle = COLOURS.sun;
      ctx.fill();
    }
    ctx.restore();

    // Foam-fleck sparkle on the water: a jittered grid riding the chart,
    // so the sea streams past as you fly. Dots on land are skipped.
    ctx.fillStyle = COLOURS.foam;
    const cell = 230;
    const gx0 = Math.floor((cam.x - 2600) / cell);
    const gx1 = Math.floor((cam.x + 2600) / cell);
    const gz0 = Math.floor((cam.z - 2600) / cell);
    const gz1 = Math.floor((cam.z + 2600) / cell);
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gz = gz0; gz <= gz1; gz++) {
        const jx = gx * cell + ((gx * 73856093 ^ gz * 19349663) % 97);
        const jz = gz * cell + ((gx * 83492791 ^ gz * 2971215073) % 89);
        if (groundHeightAt(world, jx, jz) > 0) continue;
        const p = project(jx, 0.4, jz);
        if (!p || p.depth > 2600) continue;
        const a = Math.max(0, 0.34 * (1 - p.depth / 2600));
        ctx.globalAlpha = a;
        const s = Math.max(1, p.scale * 7);
        ctx.fillRect(p.sx, p.sy, s, Math.max(1, s * 0.32));
      }
    }
    ctx.globalAlpha = 1;
    return horizonY;
  }

  function drawIsland(project, isle, cam) {
    const rimTop = isle.rim.map((v) => project.clamped(v.x, isle.height, v.z));
    const rimSea = isle.rim.map((v) => project.clamped(v.x, -2, v.z));
    // Skirt, then a sand rim a breath wider than the grass.
    for (let i = 0; i < isle.rim.length; i++) {
      const j = (i + 1) % isle.rim.length;
      poly([rimTop[i], rimTop[j], rimSea[j], rimSea[i]], COLOURS.rock);
    }
    const sand = isle.rim.map((v) =>
      project.clamped(
        isle.x + (v.x - isle.x) * 1.05,
        isle.height - 1.6,
        isle.z + (v.z - isle.z) * 1.05,
      ),
    );
    poly(sand, COLOURS.sand);
    poly(rimTop, COLOURS.grass);

    // Trees: a trunk tick and a two-tier canopy triangle.
    for (const tree of isle.trees) {
      const base = project(tree.x, isle.height, tree.z);
      if (!base || base.depth > 2400) continue;
      const h = Math.min(base.scale * 15 * tree.s, H * 0.14);
      const w = base.scale * 6.4 * tree.s;
      ctx.strokeStyle = COLOURS.trunk;
      ctx.lineWidth = Math.max(1, base.scale * 1.1);
      ctx.beginPath();
      ctx.moveTo(base.sx, base.sy);
      ctx.lineTo(base.sx, base.sy - h * 0.4);
      ctx.stroke();
      ctx.fillStyle = COLOURS.canopy;
      ctx.beginPath();
      ctx.moveTo(base.sx - w, base.sy - h * 0.3);
      ctx.lineTo(base.sx, base.sy - h);
      ctx.lineTo(base.sx + w, base.sy - h * 0.3);
      ctx.closePath();
      ctx.fill();
    }

    if (isle.feature === 'lighthouse') {
      const bx = isle.x + Math.cos(isle.featureA) * isle.radius * 0.55;
      const bz = isle.z + Math.sin(isle.featureA) * isle.radius * 0.55;
      const base = project(bx, isle.height, bz);
      if (base) {
        const th = base.scale * 34;
        const tw = base.scale * 5.2;
        ctx.fillStyle = COLOURS.lighthouseWhite;
        ctx.fillRect(base.sx - tw / 2, base.sy - th, tw, th);
        ctx.fillStyle = COLOURS.lighthouseRed;
        ctx.fillRect(base.sx - tw / 2, base.sy - th * 0.78, tw, th * 0.2);
        ctx.fillRect(base.sx - tw / 2, base.sy - th * 0.42, tw, th * 0.2);
        ctx.fillRect(base.sx - tw * 0.75, base.sy - th * 1.12, tw * 1.5, th * 0.14);
      }
    }
    if (isle.feature === 'huts') {
      for (let i = 0; i < 3; i++) {
        const a = isle.featureA + i * 2.1;
        const bx = isle.x + Math.cos(a) * isle.radius * 0.4;
        const bz = isle.z + Math.sin(a) * isle.radius * 0.4;
        const base = project(bx, isle.height, bz);
        if (!base) continue;
        const s = base.scale * 9;
        ctx.fillStyle = COLOURS.hutWall;
        ctx.fillRect(base.sx - s / 2, base.sy - s * 0.6, s, s * 0.6);
        ctx.fillStyle = COLOURS.hutRoof;
        ctx.beginPath();
        ctx.moveTo(base.sx - s * 0.65, base.sy - s * 0.6);
        ctx.lineTo(base.sx, base.sy - s * 1.05);
        ctx.lineTo(base.sx + s * 0.65, base.sy - s * 0.6);
        ctx.closePath();
        ctx.fill();
      }
    }
  }

  function drawRunway(project, world) {
    const r = world.runway;
    const hw = r.width / 2;
    // The strip is painted in short segments: a segment is drawn only
    // when all four corners sit in front of the camera, so the piece
    // under the plane is left out instead of ballooning across the
    // frame the way a clamped whole-strip quad does.
    const seg = 26;
    for (let z = r.zFrom; z < r.zTo; z += seg) {
      const z2 = Math.min(z + seg, r.zTo);
      const corners = [
        project(r.x - hw, r.alt + 0.4, z),
        project(r.x + hw, r.alt + 0.4, z),
        project(r.x + hw, r.alt + 0.4, z2),
        project(r.x - hw, r.alt + 0.4, z2),
      ];
      if (corners.some((p) => !p)) continue;
      poly(corners, '#5b6066');
    }
    // Centreline dashes.
    for (let z = r.zFrom + 26; z < r.zTo - 10; z += 44) {
      const a = project(r.x - 1.1, r.alt + 0.5, z);
      const b = project(r.x + 1.1, r.alt + 0.5, z);
      const c = project(r.x + 1.1, r.alt + 0.5, z + 20);
      const d = project(r.x - 1.1, r.alt + 0.5, z + 20);
      if (a && b && c && d) poly([a, b, c, d], '#f4f1e4');
    }
    // Edge lights: warm dots down both sides, never nearer than a
    // stone's throw, where they would swell into lanterns.
    ctx.fillStyle = COLOURS.inkWarm;
    for (let z = r.zFrom; z <= r.zTo; z += 40) {
      for (const side of [-1, 1]) {
        const p = project(r.x + side * (hw + 2.5), r.alt + 1, z);
        if (!p || p.depth < 30) continue;
        ctx.beginPath();
        ctx.arc(p.sx, p.sy, Math.min(6, Math.max(1.2, p.scale * 1.5)), 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawRing(project, ring, index, state) {
    const c = project(ring.x, ring.y, ring.z);
    if (!c || c.depth > 3400) return;
    const relLen = c.depth;
    const facing = Math.min(1, Math.abs((ring.nx * (ring.x - state.plane.x) + ring.nz * (ring.z - state.plane.z)) / relLen));
    const ry = ring.r * c.scale;
    const rx = ry * Math.max(0.16, facing);
    const isNext = index === state.ringsPassed && state.mode === 'flying';
    const pulse = isNext ? 1 + Math.sin(state.timeSec * 5) * 0.05 : 1;
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(c.sx, c.sy, rx * pulse, ry * pulse, 0, 0, TAU);
    if (ring.passed) {
      ctx.strokeStyle = 'rgba(160, 200, 205, 0.35)';
      ctx.lineWidth = Math.max(1.5, ry * 0.05);
      ctx.shadowBlur = 0;
    } else {
      ctx.strokeStyle = isNext ? COLOURS.ringNext : COLOURS.ringIdle;
      ctx.lineWidth = Math.max(2.5, ry * 0.1);
      ctx.shadowColor = isNext ? COLOURS.ringNext : COLOURS.ringIdle;
      ctx.shadowBlur = 18;
    }
    ctx.stroke();
    ctx.restore();
    if (!ring.passed && c.depth < 1500) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = `600 ${Math.max(11, ry * 0.34)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(String(index + 1), c.sx, c.sy + ry * 0.12);
    }
  }

  function drawClouds(project, world, cam) {
    const sorted = [...world.clouds].sort(
      (a, b) => Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z),
    );
    for (const cloud of sorted) {
      const driftX = cloud.x + state.timeSec * cloud.drift;
      const p = project(driftX, cloud.y, cloud.z);
      if (!p || p.depth > 3600) continue;
      const s = cloud.s * p.scale;
      ctx.fillStyle = 'rgba(255, 252, 246, 0.88)';
      for (const [ox, oy, os] of [[0, 0, 1], [-0.55, 0.1, 0.62], [0.55, 0.12, 0.66], [0.1, -0.16, 0.55]]) {
        ctx.beginPath();
        ctx.ellipse(p.sx + ox * s, p.sy + oy * s, s * os, s * os * 0.36, 0, 0, TAU);
        ctx.fill();
      }
    }
  }

  // The seaplane, drawn in screen space at frame centre: chase view.
  // Nose up-screen, tail toward the viewer, banking with the controls.
  function drawPlane(state) {
    const plane = state.plane;
    const u = Math.min(W, H) * 0.155;
    const cx = W / 2 + Math.sin(state.timeSec * 0.9) * u * 0.02;
    const cy = H * 0.615 + plane.pitch * u * 0.55 + Math.sin(state.timeSec * 2.1) * u * 0.015;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.bank * 0.88);

    // Pontoons and their struts.
    ctx.fillStyle = '#8c4a2d';
    for (const side of [-1, 1]) {
      ctx.fillRect(side * u * 0.30 - u * 0.035, u * 0.30, u * 0.07, u * 0.34);
      ctx.beginPath();
      ctx.ellipse(side * u * 0.30, u * 0.72, u * 0.075, u * 0.30, 0, 0, TAU);
      ctx.fillStyle = '#a85f36';
      ctx.fill();
      ctx.fillStyle = '#8c4a2d';
    }
    // Tail: horizontal stabiliser, then the fin with its red tip.
    ctx.fillStyle = COLOURS.planeBody;
    ctx.beginPath();
    ctx.moveTo(-u * 0.46, u * 0.52);
    ctx.lineTo(u * 0.46, u * 0.52);
    ctx.lineTo(u * 0.30, u * 0.66);
    ctx.lineTo(-u * 0.30, u * 0.66);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-u * 0.07, u * 0.62);
    ctx.lineTo(0, u * 0.30);
    ctx.lineTo(u * 0.07, u * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLOURS.planeTrim;
    ctx.beginPath();
    ctx.moveTo(-u * 0.045, u * 0.44);
    ctx.lineTo(0, u * 0.30);
    ctx.lineTo(u * 0.045, u * 0.44);
    ctx.closePath();
    ctx.fill();
    // Fuselage, tapering to the nose at the top of the frame.
    const bodyGrad = ctx.createLinearGradient(0, -u * 0.62, 0, u * 0.62);
    bodyGrad.addColorStop(0, '#ffd84d');
    bodyGrad.addColorStop(1, COLOURS.planeBody);
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -u * 0.66);
    ctx.bezierCurveTo(u * 0.20, -u * 0.4, u * 0.23, u * 0.1, u * 0.13, u * 0.60);
    ctx.lineTo(-u * 0.13, u * 0.60);
    ctx.bezierCurveTo(-u * 0.23, u * 0.1, -u * 0.20, -u * 0.4, 0, -u * 0.66);
    ctx.fill();
    // The main wing, straight across, with red tips.
    ctx.fillStyle = COLOURS.planeBody;
    ctx.beginPath();
    ctx.moveTo(-u * 1.08, -u * 0.16);
    ctx.lineTo(u * 1.08, -u * 0.16);
    ctx.lineTo(u * 0.94, u * 0.02);
    ctx.lineTo(-u * 0.94, u * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = COLOURS.planeTrim;
    ctx.fillRect(-u * 1.08, -u * 0.16, u * 0.16, u * 0.18);
    ctx.fillRect(u * 0.92, -u * 0.16, u * 0.16, u * 0.18);
    // Cockpit glass and the mail hatch stripe.
    ctx.fillStyle = COLOURS.planeGlass;
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.30, u * 0.115, u * 0.17, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = COLOURS.planeTrim;
    ctx.fillRect(-u * 0.05, -u * 0.05, u * 0.10, u * 0.34);
    // Propeller shimmer at the nose.
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = Math.max(1, u * 0.02);
    ctx.beginPath();
    ctx.ellipse(0, -u * 0.66, u * 0.30, u * 0.045, 0, 0, TAU);
    ctx.stroke();
    // Navigation lights: red port, green starboard.
    ctx.fillStyle = '#ff4444';
    ctx.beginPath(); ctx.arc(-u * 1.05, -u * 0.07, u * 0.028, 0, TAU); ctx.fill();
    ctx.fillStyle = '#39e75f';
    ctx.beginPath(); ctx.arc(u * 1.05, -u * 0.07, u * 0.028, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function tape(x, y, w, h, value, unit, label, ticks, fmt) {
    roundRect(x, y, w, h, 8);
    ctx.fillStyle = COLOURS.panel;
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    roundRect(x, y, w, h, 8);
    ctx.clip();
    ctx.fillStyle = COLOURS.inkLit;
    ctx.font = `600 ${Math.round(h * 0.075)}px Arial, sans-serif`;
    ctx.textAlign = 'right';
    const midY = y + h / 2;
    const pxPerTick = h * 0.16;
    const first = Math.ceil((value - (h / 2 / pxPerTick) * ticks.step) / ticks.step) * ticks.step;
    for (let v = first; v < value + (h / 2 / pxPerTick) * ticks.step + ticks.step; v += ticks.step) {
      if (v < 0) continue; // speed and altitude never read below zero
      const ty = midY + (value - v) * (pxPerTick / ticks.step);
      ctx.fillRect(x + w - 12, ty, 8, 1.5);
      ctx.fillText(String(Math.round(v)), x + w - 16, ty + 3);
    }
    ctx.restore();
    // Centre caret and the digital readout.
    ctx.fillStyle = COLOURS.inkWarm;
    ctx.beginPath();
    ctx.moveTo(x + w, midY - 6);
    ctx.lineTo(x + w + 7, midY);
    ctx.lineTo(x + w, midY + 6);
    ctx.closePath();
    ctx.fill();
    ctx.font = `700 ${Math.round(h * 0.11)}px Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText(fmt(value), x + w / 2, y + h + h * 0.14);
    ctx.font = `600 ${Math.round(h * 0.06)}px Arial, sans-serif`;
    ctx.fillStyle = 'rgba(174, 243, 255, 0.75)';
    ctx.fillText(`${label} · ${unit}`, x + w / 2, y - 6);
  }

  function drawHorizonGauge(x, y, r, plane) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    ctx.translate(x, y);
    ctx.rotate(-plane.bank);
    const pitchPx = plane.pitch * r * 2.4;
    ctx.fillStyle = '#3f8fd2';
    ctx.fillRect(-r * 1.5, -r * 1.5 + pitchPx, r * 3, r * 1.5);
    ctx.fillStyle = '#8a6a42';
    ctx.fillRect(-r * 1.5, pitchPx, r * 3, r * 1.5);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 1.4;
    for (const off of [-0.5, -0.25, 0.25, 0.5]) {
      const ly = pitchPx + off * r * 1.2;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, ly);
      ctx.lineTo(r * 0.3, ly);
      ctx.stroke();
    }
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-r * 1.5, pitchPx);
    ctx.lineTo(r * 1.5, pitchPx);
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // The fixed aircraft symbol.
    ctx.strokeStyle = COLOURS.inkWarm;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - r * 0.55, y);
    ctx.lineTo(x - r * 0.16, y);
    ctx.lineTo(x, y + r * 0.14);
    ctx.lineTo(x + r * 0.16, y);
    ctx.lineTo(x + r * 0.55, y);
    ctx.stroke();
  }

  function drawHud(state) {
    const plane = state.plane;
    const knots = plane.speed * 1.94384;
    const feet = Math.max(0, plane.y * 3.28084);
    // Compass strip across the top centre.
    const cw = Math.min(W * 0.42, 380);
    const cx0 = W / 2 - cw / 2;
    roundRect(cx0, 12, cw, 30, 8);
    ctx.fillStyle = COLOURS.panel;
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.stroke();
    ctx.save();
    roundRect(cx0, 12, cw, 30, 8);
    ctx.clip();
    const names = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    ctx.textAlign = 'center';
    for (let d = -60; d <= 420; d += 15) {
      const worldDeg = ((d % 360) + 360) % 360;
      const rel = ((worldDeg - (plane.heading * 180) / Math.PI + 540) % 360) - 180;
      if (Math.abs(rel) > 58) continue;
      const tx = W / 2 + (rel / 58) * (cw / 2);
      ctx.fillStyle = 'rgba(174,243,255,0.8)';
      ctx.fillRect(tx, 34, 1.5, 6);
      if (worldDeg % 45 === 0) {
        ctx.fillStyle = COLOURS.inkLit;
        ctx.font = '700 13px Arial, sans-serif';
        ctx.fillText(names[worldDeg / 45], tx, 28);
      }
    }
    ctx.restore();
    ctx.fillStyle = COLOURS.inkWarm;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 6, 44);
    ctx.lineTo(W / 2 + 6, 44);
    ctx.lineTo(W / 2, 50);
    ctx.closePath();
    ctx.fill();

    // Speed and altitude tapes at the screen edges.
    const tapeH = Math.min(H * 0.34, 210);
    const tapeY = H / 2 - tapeH / 2;
    tape(18, tapeY, 64, tapeH, knots, 'KT', 'SPEED', { step: 10 }, (v) => String(Math.round(v)));
    tape(W - 82, tapeY, 64, tapeH, feet, 'FT', 'ALTITUDE', { step: 100 }, (v) => String(Math.round(v)));

    // The console: horizon gauge, run status, throttle.
    const panelW = Math.min(W * 0.52, 470);
    const panelH = 108;
    const px = W / 2 - panelW / 2;
    const py = H - panelH - 14;
    roundRect(px, py, panelW, panelH, 12);
    ctx.fillStyle = COLOURS.panel;
    ctx.fill();
    ctx.strokeStyle = COLOURS.panelEdge;
    ctx.stroke();
    drawHorizonGauge(px + 62, py + panelH / 2, 42, plane);
    ctx.textAlign = 'left';
    ctx.fillStyle = COLOURS.inkLit;
    ctx.font = '700 19px Arial, sans-serif';
    const next = state.world.rings[state.ringsPassed];
    ctx.fillText(`RINGS  ${state.ringsPassed} / ${state.world.rings.length}`, px + 122, py + 40);
    ctx.font = '600 14px Arial, sans-serif';
    ctx.fillStyle = 'rgba(174,243,255,0.85)';
    if (state.mode === 'flying' && next) {
      const d = Math.hypot(next.x - plane.x, next.z - plane.z);
      ctx.fillText(`Next gate ${Math.round(d)} m — Pulau run`, px + 122, py + 64);
    } else if (state.mode === 'flying') {
      ctx.fillText('All gates flown — land at Kirana Field', px + 122, py + 64);
    }
    const mm = String(Math.floor(state.timeSec / 60)).padStart(2, '0');
    const ss = String(Math.floor(state.timeSec % 60)).padStart(2, '0');
    ctx.fillText(`TIME  ${mm}:${ss}`, px + 122, py + 88);
    // Throttle bar on the console's right edge.
    const tbX = px + panelW - 34;
    roundRect(tbX, py + 14, 14, panelH - 28, 6);
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.fill();
    const th = (panelH - 28) * plane.throttle;
    roundRect(tbX, py + 14 + (panelH - 28 - th), 14, th, 6);
    ctx.fillStyle = COLOURS.inkWarm;
    ctx.fill();
    ctx.font = '600 10px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('THR', tbX + 7, py + panelH - 2);

    // A flashed message (gate flown, splashdown, ...) fades at centre.
    if (state.message && state.messageT > 0) {
      ctx.globalAlpha = Math.min(1, state.messageT * 1.6);
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(H * 0.045)}px Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.shadowColor = 'rgba(0,0,0,0.45)';
      ctx.shadowBlur = 10;
      ctx.fillText(state.message, W / 2, H * 0.30);
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
    }
  }

  function drawOverlays(state) {
    if (state.mode === 'title') {
      const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, 'rgba(6, 20, 34, 0)');
      g.addColorStop(1, 'rgba(6, 20, 34, 0.78)');
      ctx.fillStyle = g;
      ctx.fillRect(0, H * 0.45, W, H * 0.55);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(H * 0.105)}px Arial, sans-serif`;
      ctx.fillText('S K Y P O S T', W / 2, H * 0.66);
      ctx.font = `600 ${Math.round(H * 0.026)}px Arial, sans-serif`;
      ctx.fillStyle = COLOURS.inkWarm;
      ctx.fillText('The archipelago mail run — eight gates, one seaplane, golden hour', W / 2, H * 0.715);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = `500 ${Math.round(H * 0.021)}px Arial, sans-serif`;
      ctx.fillText('Steer  ← → ↑ ↓  or  WASD  ·  Throttle  E / Q  ·  Drag the mouse to steer', W / 2, H * 0.762);
      ctx.fillText('Fly every glowing gate, then land back on the Kirana Field strip', W / 2, H * 0.795);
      ctx.font = `700 ${Math.round(H * 0.028)}px Arial, sans-serif`;
      ctx.fillStyle = '#ffffff';
      ctx.fillText('PRESS ENTER OR TAP TO FLY', W / 2, H * 0.848);
    }
    if (state.mode === 'done') {
      roundRect(W / 2 - 240, H * 0.24, 480, 218, 16);
      ctx.fillStyle = 'rgba(6, 20, 34, 0.88)';
      ctx.fill();
      ctx.strokeStyle = COLOURS.panelEdge;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.fillStyle = COLOURS.inkWarm;
      ctx.font = `800 ${Math.round(H * 0.04)}px Arial, sans-serif`;
      ctx.fillText('DELIVERY COMPLETE', W / 2, H * 0.24 + 52);
      ctx.fillStyle = '#ffffff';
      ctx.font = '600 19px Arial, sans-serif';
      const mm = String(Math.floor(state.timeSec / 60)).padStart(2, '0');
      const ss = String(Math.floor(state.timeSec % 60)).padStart(2, '0');
      ctx.fillText(`Time  ${mm}:${ss}      Gates  ${state.ringsPassed} / ${state.world.rings.length}`, W / 2, H * 0.24 + 96);
      ctx.fillText(`Score  ${state.score}`, W / 2, H * 0.24 + 130);
      ctx.font = '500 15px Arial, sans-serif';
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fillText('The mail sacks are on the Kirana Field dock. Same time tomorrow?', W / 2, H * 0.24 + 164);
      ctx.fillStyle = COLOURS.inkLit;
      ctx.font = '700 16px Arial, sans-serif';
      ctx.fillText('PRESS ENTER TO FLY AGAIN', W / 2, H * 0.24 + 196);
    }
    if (state.mode === 'splash') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.round(H * 0.05)}px Arial, sans-serif`;
      ctx.fillText('SPLASHDOWN!', W / 2, H * 0.4);
      ctx.font = '600 17px Arial, sans-serif';
      ctx.fillText('+10 seconds — the harbour launch tows you back to the last gate', W / 2, H * 0.4 + 34);
    }
  }

  let state = null; // drawClouds reads the clock through this frame state

  function draw(frameState) {
    state = frameState;
    resize();
    const plane = frameState.plane;
    const cam = {
      x: plane.x,
      y: plane.y + 2,
      z: plane.z,
      heading: plane.heading,
      pitch: plane.pitch * 0.55,
      bank: plane.bank * 0.8,
    };
    const project = projector(cam);
    drawSkyAndSea(cam, project, frameState.world);

    const sorted = [...frameState.world.islands].sort(
      (a, b) =>
        Math.hypot(b.x - cam.x, b.z - cam.z) - Math.hypot(a.x - cam.x, a.z - cam.z),
    );
    for (const isle of sorted) {
      drawIsland(project, isle, cam);
      if (isle === frameState.world.home) drawRunway(project, frameState.world);
    }
    frameState.world.rings.forEach((ring, i) => drawRing(project, ring, i, frameState));
    drawClouds(project, frameState.world, cam);

    // The plane's shadow on the water or the grass, for height sense.
    const groundY = groundHeightAt(frameState.world, plane.x, plane.z);
    const shadow = project(plane.x, groundY + 1.5, plane.z);
    if (shadow && plane.y - groundY < 320) {
      ctx.fillStyle = `rgba(8, 30, 40, ${0.30 * (1 - (plane.y - groundY) / 320)})`;
      ctx.beginPath();
      ctx.ellipse(shadow.sx, shadow.sy, shadow.scale * 16, shadow.scale * 5, 0, 0, TAU);
      ctx.fill();
    }

    drawPlane(frameState);
    drawHud(frameState);
    drawOverlays(frameState);

    // A gentle vignette to close the frame.
    const vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.42, W / 2, H / 2, Math.max(W, H) * 0.78);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(4, 16, 28, 0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  }

  return { draw };
}
