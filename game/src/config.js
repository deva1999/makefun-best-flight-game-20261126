// SKYPOST — shared tuning constants for the archipelago mail run.
// Everything is in metres, metres/second and radians unless a name says
// otherwise. Heading 0 faces +Z (north on the compass strip) and grows
// clockwise, so the forward vector is (sin h, cos h) in the x/z plane.

export const WORLD = {
  seaLevel: 0,
  bounds: 3400,          // soft edge of the chart; the sea fades out past it
  sunAzimuth: 4.62,      // where the low sun sits, radians of heading
  sunElevation: 0.16,    // radians above the horizon: golden hour, always
};

export const PLANE = {
  minSpeed: 17,          // m/s, below this the wing stops helping
  maxSpeed: 64,          // m/s at full throttle
  idleSpeed: 20,         // m/s the engine settles to with the throttle shut
  accel: 9,              // m/s^2 the speed chases its target with
  maxBank: 0.96,         // radians, about 55 degrees
  maxPitch: 0.33,        // radians, about 19 degrees nose up
  minPitch: -0.30,       // radians nose down
  turnPerBank: 0.85,     // heading radians per second at full bank, scaled by speed
  startAlt: 24,          // parked on the Kirana Field runway plateau
};

export const COURSE = {
  ringCount: 8,
  ringRadius: 26,        // metres; fly the seaplane through the glowing hoop
  ringScore: 100,
  landingBonus: 250,
  splashPenaltySec: 10,
};

export const RUNWAY = {
  length: 520,
  width: 36,
  // The strip runs north from the south end of the home island.
  zFrom: -300,
  zTo: 220,
};

export const COLOURS = {
  skyTop: '#2b6cb8',
  skyMid: '#79bfe6',
  skyLow: '#ffd9a1',
  sun: '#fff3c2',
  seaDeep: '#0f5d7d',
  seaNear: '#2b9db8',
  foam: '#dff6f2',
  sand: '#ecd28f',
  grass: '#5cab52',
  grassDark: '#3f8a3e',
  rock: '#8a7a63',
  trunk: '#6d4c2f',
  canopy: '#2e7d46',
  lighthouseRed: '#d84a3a',
  lighthouseWhite: '#f7f3e8',
  hutRoof: '#b4693a',
  hutWall: '#e8d9b0',
  ringNext: '#3ce88f',
  ringIdle: '#ffb52e',
  planeBody: '#ffc21f',
  planeTrim: '#d84a3a',
  planeGlass: '#bfe8f5',
  panel: 'rgba(10, 18, 28, 0.82)',
  panelEdge: 'rgba(140, 220, 255, 0.55)',
  inkLit: '#aef3ff',
  inkWarm: '#ffd98a',
};
