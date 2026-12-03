// Emberline Circuit geometry: a closed Catmull-Rom centreline sampled into
// evenly spaced points. Every other module asks this file where the road is,
// how far a car is from it, and how far around the lap a car has travelled.
export const FIELD = { width: 1280, height: 720 };
export const TRACK_WIDTH = 78;
export const SAMPLE_COUNT = 720;

const CONTROL_POINTS = [
  [330, 592], [560, 600], [790, 592], [985, 548], [1095, 452],
  [1090, 335], [985, 238], [852, 252], [742, 168], [600, 208],
  [478, 142], [342, 168], [222, 252], [196, 386], [238, 512],
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildSamples() {
  const raw = [];
  const n = CONTROL_POINTS.length;
  const perSegment = 80;
  for (let i = 0; i < n; i += 1) {
    const p0 = CONTROL_POINTS[(i + n - 1) % n];
    const p1 = CONTROL_POINTS[i];
    const p2 = CONTROL_POINTS[(i + 1) % n];
    const p3 = CONTROL_POINTS[(i + 2) % n];
    for (let j = 0; j < perSegment; j += 1) raw.push(catmullRom(p0, p1, p2, p3, j / perSegment));
  }
  // Resample by arc length so one sample index means the same distance everywhere.
  const cumulative = [0];
  for (let i = 1; i <= raw.length; i += 1) {
    const a = raw[i - 1];
    const b = raw[i % raw.length];
    cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const totalLength = cumulative[cumulative.length - 1];
  const samples = [];
  let cursor = 0;
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const target = (i / SAMPLE_COUNT) * totalLength;
    while (cursor < raw.length - 1 && cumulative[cursor + 1] < target) cursor += 1;
    const a = raw[cursor];
    const b = raw[(cursor + 1) % raw.length];
    const span = cumulative[cursor + 1] - cumulative[cursor] || 1;
    const f = (target - cumulative[cursor]) / span;
    samples.push({ x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f });
  }
  for (let i = 0; i < SAMPLE_COUNT; i += 1) {
    const prev = samples[(i + SAMPLE_COUNT - 1) % SAMPLE_COUNT];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / len;
    samples[i].ty = dy / len;
    samples[i].nx = -dy / len;
    samples[i].ny = dx / len;
    samples[i].angle = Math.atan2(dy, dx);
  }
  return { samples, totalLength };
}

const built = buildSamples();
export const SAMPLES = built.samples;
export const LAP_LENGTH = built.totalLength;
export const SAMPLE_SPACING = LAP_LENGTH / SAMPLE_COUNT;

/** The sample `index` steps around the lap (wrapping), at lateral `offset` pixels. */
export function pointAt(index, offset = 0) {
  const i = ((Math.round(index) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  const s = SAMPLES[i];
  return { x: s.x + s.nx * offset, y: s.y + s.ny * offset, angle: s.angle, index: i };
}

/** Nearest centreline sample to (x, y), searching a window around `hint` when given. */
export function nearestSample(x, y, hint = -1) {
  let best = 0;
  let bestDist = Infinity;
  const consider = (i) => {
    const s = SAMPLES[i];
    const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
    if (d < bestDist) { bestDist = d; best = i; }
  };
  if (hint >= 0) {
    for (let k = -60; k <= 60; k += 1) consider(((hint + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT);
  } else {
    for (let i = 0; i < SAMPLE_COUNT; i += 2) consider(i);
    const coarse = best;
    for (let k = -3; k <= 3; k += 1) consider(((coarse + k) % SAMPLE_COUNT + SAMPLE_COUNT) % SAMPLE_COUNT);
  }
  const s = SAMPLES[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, distance: Math.sqrt(bestDist), lateral };
}

/** Signed smallest step from sample `from` to sample `to` around the lap. */
export function sampleDelta(from, to) {
  let d = to - from;
  if (d > SAMPLE_COUNT / 2) d -= SAMPLE_COUNT;
  if (d < -SAMPLE_COUNT / 2) d += SAMPLE_COUNT;
  return d;
}

/** How sharply the road bends between two sample indices, in radians. */
export function bendBetween(from, to) {
  const a = SAMPLES[((from % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT].angle;
  const b = SAMPLES[((to % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT].angle;
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return Math.abs(d);
}

/** True when (x, y) is off the asphalt (used for the grass slowdown). */
export function isOffTrack(x, y, hint = -1) {
  return nearestSample(x, y, hint).distance > TRACK_WIDTH / 2 - 4;
}
