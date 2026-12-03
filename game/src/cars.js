// The cars and the drivers. Three shapes with different silhouettes and tempers: the balanced GT,
// the loose V8 that is quickest in a straight line, and the grippy lightweight that brakes latest.
// AI drivers follow a racing line, brake for the corner speed the track allows, and ease off or
// press on a little so the field stays in one race instead of stringing out.

import { AI, DRIVE } from './config.js';
import { range } from './random.js';

export const CAR_MODELS = [
  {
    id: 'kestrel', name: 'Kestrel GT', shape: 'gt',
    blurb: 'Balanced everywhere. The honest all-rounder.',
    topSpeed: 322, accel: 1.0, grip: 1.0, brake: 1.0,
  },
  {
    id: 'vandal', name: 'Vandal V8', shape: 'stock',
    blurb: 'Fastest in a straight line, slides if you ask twice.',
    topSpeed: 342, accel: 1.08, grip: 0.82, brake: 0.9,
  },
  {
    id: 'mirage', name: 'Mirage S', shape: 'f1',
    blurb: 'Brakes latest, turns hardest, runs out of top end.',
    topSpeed: 306, accel: 1.12, grip: 1.18, brake: 1.15,
  },
];

const DRIVER_NAMES = ['Voss', 'Marin', 'Okafor', 'Lind', 'Petrov', 'Sato', 'Reyes'];
const DRIVER_COLOURS = ['#3f8fe0', '#e07b39', '#9b59d0', '#e0c93f', '#4fc98a', '#e04f7a', '#7a8a99'];

/** The seven rivals, dealt fresh from the seed: a model, a colour, a skill and a racing-line bias. */
export function createField(random) {
  const drivers = [];
  for (let i = 0; i < DRIVER_NAMES.length; i += 1) {
    drivers.push({
      name: DRIVER_NAMES[i],
      model: CAR_MODELS[i % CAR_MODELS.length],
      colour: DRIVER_COLOURS[i],
      skill: range(random, 0.9, 1.0),
      lineBias: range(random, -16, 16),
      aggression: range(random, 0.3, 1),
    });
  }
  return drivers;
}

function clamp(value, low, high) {
  return Math.min(high, Math.max(low, value));
}

/**
 * One AI driver's controls for this step: steer at a point up the road, aim for the speed the
 * next corner allows, and keep a little in hand when a rival is right ahead.
 */
export function aiControls(car, track, playerProgress) {
  const lookahead = AI.lookaheadBase + Math.abs(car.speed) * AI.lookaheadPerSpeed;
  const ahead = track.pointAt(car.progress + lookahead, 0);
  const cornerPull = clamp(ahead.signedCurvature * 2600, -26, 26);
  const target = track.pointAt(car.progress + lookahead, car.lineBias + cornerPull);
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  let turn = wanted - car.angle;
  while (turn > Math.PI) turn -= Math.PI * 2;
  while (turn < -Math.PI) turn += Math.PI * 2;

  const gap = playerProgress - car.progress;
  const rubber = 1 + clamp(gap / AI.rubberRange, -1, 1) * AI.rubberBand;
  const cornerSpeed = Math.min(ahead.speedLimit, track.pointAt(car.progress + lookahead * 0.5, 0).speedLimit);
  const targetSpeed = Math.min(car.model.topSpeed, cornerSpeed * car.skill * rubber + 18);

  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 14 ? 1 : 0;
  return { steer: clamp(turn * 2.4, -1, 1), throttle, brake, handbrake: false };
}

/**
 * Advance one car by a fixed step under `controls` ({steer, throttle, brake, handbrake}).
 * Velocity is split into forward and sideways parts: grip kills the sideways part, and the
 * handbrake lets it live, which is the drift. Grass caps the speed and drags hard.
 */
export function driveCar(car, controls, dt, onGrass) {
  const model = car.model;
  const cos = Math.cos(car.angle);
  const sin = Math.sin(car.angle);
  let forward = car.vx * cos + car.vy * sin;
  let side = -car.vx * sin + car.vy * cos;

  const steerAuthority = clamp(forward / 130, -1, 1);
  const driftBoost = controls.handbrake ? DRIVE.driftSteerBoost : 1;
  car.angle += controls.steer * DRIVE.steerRate * steerAuthority * driftBoost * dt;

  const topSpeed = onGrass ? model.topSpeed * 0.38 : model.topSpeed;
  if (controls.throttle > 0) {
    forward += DRIVE.accel * model.accel * controls.throttle * dt * clamp(1 - forward / (topSpeed * 1.25), 0.12, 1);
  }
  if (controls.brake > 0) {
    if (forward > 4) forward -= DRIVE.brake * model.brake * controls.brake * dt;
    else forward = Math.max(-DRIVE.reverseMax, forward - DRIVE.accel * 0.55 * controls.brake * dt);
  }
  if (controls.throttle === 0 && controls.brake === 0) {
    forward -= Math.sign(forward) * Math.min(Math.abs(forward), DRIVE.coastDrag * dt);
  }
  if (forward > topSpeed) forward -= (forward - topSpeed) * Math.min(1, 3.2 * dt);
  if (onGrass) forward -= forward * 0.42 * dt;

  const grip = (controls.handbrake ? DRIVE.driftGrip : DRIVE.grip) * model.grip;
  side *= Math.exp(-grip * dt);

  const nextCos = Math.cos(car.angle);
  const nextSin = Math.sin(car.angle);
  car.vx = nextCos * forward - nextSin * side;
  car.vy = nextSin * forward + nextCos * side;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.speed = forward;
  car.sideSpeed = side;
  car.drifting = Math.abs(side) > 32 && Math.abs(forward) > 60;
}
