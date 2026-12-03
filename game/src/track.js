// The two circuits. Each is a closed loop of control points smoothed with a Catmull-Rom spline
// and sampled into short segments; every segment knows its place along the lap, its heading and
// the speed a corner there allows, which is what the AI brakes for and the minimap draws.

import { AI, ROAD } from './config.js';

const SAMPLE_STEP = 14;

export const TRACKS = [
  {
    id: 'aurora',
    name: 'Aurora Ring',
    tagline: 'Fast sweepers around the lake, one late-braking hairpin.',
    world: { width: 2500, height: 1700 },
    lake: { x: 1250, y: 860, rx: 430, ry: 250 },
    points: [
      [420, 1330], [760, 1420], [1180, 1400], [1560, 1330], [1900, 1180],
      [2080, 940], [2030, 680], [1820, 470], [1500, 380], [1180, 420],
      [1010, 300], [880, 380], [700, 300], [560, 420], [430, 600], [370, 830], [390, 1080],
    ],
  },
  {
    id: 'harbor',
    name: 'Harbor Hairpin',
    tagline: 'Dockside chicanes and a hairpin that punishes the greedy.',
    world: { width: 2500, height: 1700 },
    lake: { x: 2050, y: 300, rx: 520, ry: 260 },
    points: [
      [380, 1420], [820, 1460], [1240, 1380], [1500, 1180], [1420, 920],
      [1560, 760], [1460, 640], [1700, 560], [2020, 600], [2180, 420],
      [2020, 240], [1680, 280], [1400, 200], [1100, 300], [820, 240],
      [600, 380], [660, 580], [520, 760], [620, 940], [430, 1080], [360, 1260],
    ],
  },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function sampleLoop(points) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i + n - 1) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    const span = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(span / SAMPLE_STEP));
    for (let s = 0; s < steps; s += 1) {
      const [x, y] = catmullRom(p0, p1, p2, p3, s / steps);
      samples.push({ x, y });
    }
  }
  return samples;
}

function buildSegments(samples) {
  const n = samples.length;
  const segments = [];
  let length = 0;
  for (let i = 0; i < n; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % n];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const segLen = Math.hypot(dx, dy) || 1;
    segments.push({
      x: a.x, y: a.y, dx: dx / segLen, dy: dy / segLen,
      s: length, len: segLen, speedLimit: 0, curvature: 0, signedCurvature: 0,
    });
    length += segLen;
  }
  for (let i = 0; i < n; i += 1) {
    const prev = segments[(i + n - 3) % n];
    const next = segments[(i + 3) % n];
    const turn = Math.atan2(
      prev.dx * next.dy - prev.dy * next.dx,
      prev.dx * next.dx + prev.dy * next.dy,
    );
    let arc = 0;
    for (let k = -3; k < 3; k += 1) arc += segments[(((i + k) % n) + n) % n].len;
    segments[i].signedCurvature = turn / arc;
    segments[i].curvature = Math.abs(segments[i].signedCurvature);
    // The speed a corner allows follows the steering: v = turn-rate / curvature, so a tight
    // hairpin is a braking zone and a fast sweeper is not.
    const limit = 2.05 / Math.max(segments[i].curvature, 0.0004);
    segments[i].speedLimit = Math.min(345, Math.max(78, limit));
  }
  // Braking zones: a slow corner lowers the limit of the road before it, so braking early pays.
  for (let pass = 0; pass < 3; pass += 1) {
    for (let i = n - 1; i >= 0; i -= 1) {
      const ahead = segments[(i + 1) % n];
      const reachable = Math.sqrt(ahead.speedLimit * ahead.speedLimit + 2 * 240 * segments[i].len);
      if (reachable < segments[i].speedLimit) segments[i].speedLimit = reachable;
    }
  }
  return { segments, length };
}

/** A built circuit: sampled centreline, lap length, and the helpers the race rules call. */
export function buildTrack(definition) {
  const samples = sampleLoop(definition.points);
  const { segments, length } = buildSegments(samples);
  const count = segments.length;

  function segmentAt(distance) {
    const wrapped = ((distance % length) + length) % length;
    let lo = 0;
    let hi = count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (segments[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    return segments[lo];
  }

  /** Centreline point and heading at a distance along the lap, shifted sideways by `offset`. */
  function pointAt(distance, offset) {
    const seg = segmentAt(distance);
    const along = ((distance % length) + length) % length - seg.s;
    return {
      x: seg.x + seg.dx * along - seg.dy * offset,
      y: seg.y + seg.dy * along + seg.dx * offset,
      angle: Math.atan2(seg.dy, seg.dx),
      speedLimit: seg.speedLimit,
      curvature: seg.curvature,
      signedCurvature: seg.signedCurvature,
    };
  }

  /** Nearest centreline distance for a world point, searching outward from a hint segment. */
  function locate(x, y, hint) {
    let best = hint;
    let bestDist = Infinity;
    for (let k = -30; k <= 30; k += 1) {
      const i = (((hint + k) % count) + count) % count;
      const seg = segments[i];
      const d = (x - seg.x) * (x - seg.x) + (y - seg.y) * (y - seg.y);
      if (d < bestDist) { bestDist = d; best = i; }
    }
    if (bestDist > 400 * 400) {
      for (let i = 0; i < count; i += 1) {
        const seg = segments[i];
        const d = (x - seg.x) * (x - seg.x) + (y - seg.y) * (y - seg.y);
        if (d < bestDist) { bestDist = d; best = i; }
      }
    }
    const seg = segments[best];
    const along = (x - seg.x) * seg.dx + (y - seg.y) * seg.dy;
    const lateral = (x - seg.x) * -seg.dy + (y - seg.y) * seg.dx;
    return { index: best, s: seg.s + along, lateral, distance: Math.abs(lateral) };
  }

  return {
    definition, segments, length, pointAt, locate,
    halfWidth: ROAD.halfWidth,
    world: definition.world,
  };
}

/** The starting grid: two staggered columns behind the line, pole on the racing side. */
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -24 : 24;
  return track.pointAt(-30 - row * 64, side);
}
