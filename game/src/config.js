// Aurora Grand Prix tuning: every number the race rules and the renderer share lives here, so a
// lap, a corner and a screenshot all agree on what fast means. The playfield is a fixed 1280x720
// logical view; the world is larger and the camera moves over it.

export const VIEW = { width: 1280, height: 720 };
export const STEP = 1 / 60;
export const RACE_LAPS = 3;
export const FIELD_SIZE = 8;

/** World units per second at the speedometer's redline, and the km/h that reads as. */
export const SPEEDO = { maxUnits: 340, maxKmh: 268 };

export const ROAD = {
  halfWidth: 52,
  kerbWidth: 9,
  grassDrag: 0.42,
  grassTopShare: 0.38,
};

export const DRIVE = {
  accel: 150,
  brake: 260,
  reverseMax: 70,
  steerRate: 2.9,
  grip: 7.5,
  driftGrip: 2.1,
  driftSteerBoost: 1.45,
  coastDrag: 26,
};

export const AI = {
  lookaheadBase: 70,
  lookaheadPerSpeed: 0.55,
  latAccel: 1500,
  rubberBand: 0.05,
  rubberRange: 900,
};

export const COUNTDOWN = { lights: 3, lightSeconds: 0.75, goSeconds: 0.9 };

export const PALETTE = {
  skyTop: '#7db8e8',
  skyBottom: '#cfe8f7',
  grass: '#57a047',
  grassDark: '#4c8f3e',
  asphalt: '#3d434c',
  asphaltEdge: '#2e333b',
  kerbRed: '#d8443c',
  kerbWhite: '#f4f1e8',
  line: '#e8e4d8',
  water: '#3f8fc4',
  sand: '#e3cf9e',
  panel: 'rgba(10, 18, 28, 0.82)',
  panelEdge: 'rgba(255, 255, 255, 0.16)',
  text: '#f4f7fa',
  muted: '#b9c6d4',
  accent: '#ffd34d',
  green: '#57d977',
  red: '#ff5a4e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'aurora-grand-prix.best';
