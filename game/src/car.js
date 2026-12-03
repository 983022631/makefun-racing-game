// Car physics and the computer drivers. A car is a point with a heading and a
// velocity; grip pulls the velocity toward the heading, so steering hard at
// speed (or holding the handbrake) breaks the tail loose into a drift.
import { TRACK_WIDTH, bendBetween, isOffTrack, nearestSample, pointAt, sampleDelta } from './track.js';

export const CAR_LENGTH = 30;
export const CAR_WIDTH = 16;
const MAX_SPEED = 330;
const GRASS_MAX_SPEED = 150;
const ENGINE = 240;
const BRAKE = 420;
const REVERSE_MAX = 90;

export function createCar({ name, color, accent, spoiler, isPlayer = false, skill = 1, lane = 0 }) {
  return {
    name, color, accent, spoiler, isPlayer, skill, lane,
    x: 0, y: 0, angle: 0, vx: 0, vy: 0,
    sample: 0, progress: 0, lap: 1, finished: false, finishTime: 0,
    speed: 0, offTrack: false, drifting: false, steerVisual: 0,
    lapStart: 0, bestLap: 0, lastLap: 0,
    // Deterministic per-driver wobble, so staged screenshots repeat exactly.
    wobbleSeed: [...name].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) * 1.37,
  };
}

/** Put a car on the grid: `gridSlot` samples behind the finish line, in a lane. */
export function placeOnGrid(car, gridSlot, laneOffset) {
  const back = 14 + gridSlot * 16;
  const p = pointAt(-back, laneOffset);
  car.x = p.x; car.y = p.y; car.angle = p.angle;
  car.vx = 0; car.vy = 0; car.speed = 0;
  car.sample = p.index;
  car.progress = -back;
  car.lap = 1; car.finished = false; car.finishTime = 0;
  car.lapStart = 0; car.bestLap = 0; car.lastLap = 0;
  car.offTrack = false; car.drifting = false;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

/**
 * Advance one car by dt seconds. `drive` is {throttle, brake, steer, handbrake}
 * with steer in [-1, 1]. Returns true on the step the car crosses the finish
 * line into a new lap.
 */
export function stepCar(car, drive, dt, raceTime) {
  const forwardX = Math.cos(car.angle);
  const forwardY = Math.sin(car.angle);
  let forwardSpeed = car.vx * forwardX + car.vy * forwardY;
  const lateralX = -forwardY;
  const lateralY = forwardX;
  let lateralSpeed = car.vx * lateralX + car.vy * lateralY;

  const near = nearestSample(car.x, car.y, car.sample);
  car.offTrack = near.distance > TRACK_WIDTH / 2 - 4;
  const topSpeed = car.offTrack ? GRASS_MAX_SPEED : MAX_SPEED;

  if (drive.throttle > 0) forwardSpeed += ENGINE * drive.throttle * dt * (forwardSpeed < topSpeed ? 1 : 0);
  if (drive.brake > 0) {
    forwardSpeed -= (forwardSpeed > 5 ? BRAKE : ENGINE * 0.6) * drive.brake * dt;
    if (forwardSpeed < -REVERSE_MAX) forwardSpeed = -REVERSE_MAX;
  }
  // Drag and rolling resistance; grass drags much harder.
  const drag = car.offTrack ? 1.6 : 0.35;
  forwardSpeed -= forwardSpeed * drag * dt;
  if (!drive.throttle && !drive.brake) forwardSpeed -= forwardSpeed * 0.5 * dt;

  // Steering bites harder as speed builds, then fades a little at the top end.
  const speedFactor = Math.min(1, Math.abs(forwardSpeed) / 90) * (1 - Math.min(0.35, Math.abs(forwardSpeed) / 1400));
  const steerRate = 2.9 * speedFactor * (forwardSpeed < 0 ? -1 : 1);
  car.angle += drive.steer * steerRate * dt;
  car.steerVisual = drive.steer;

  // Grip: bleed sideways velocity away. The handbrake keeps it, which is the drift.
  const grip = drive.handbrake ? 1.4 : (car.offTrack ? 4.5 : 8.5);
  lateralSpeed *= Math.exp(-grip * dt);
  car.drifting = Math.abs(lateralSpeed) > 55 && Math.abs(forwardSpeed) > 80;

  const nfX = Math.cos(car.angle);
  const nfY = Math.sin(car.angle);
  car.vx = nfX * forwardSpeed + (-nfY) * lateralSpeed;
  car.vy = nfY * forwardSpeed + nfX * lateralSpeed;
  car.x += car.vx * dt;
  car.y += car.vy * dt;
  car.x = Math.max(14, Math.min(1266, car.x));
  car.y = Math.max(14, Math.min(706, car.y));
  car.speed = Math.hypot(car.vx, car.vy);

  const after = nearestSample(car.x, car.y, car.sample);
  const delta = sampleDelta(car.sample, after.index);
  car.sample = after.index;
  const before = car.progress;
  car.progress += delta;
  let crossedLap = false;
  if (before < 0 && car.progress >= 0) car.lapStart = raceTime;
  const lapBefore = Math.floor(Math.max(0, before) / 720);
  const lapAfter = Math.floor(Math.max(0, car.progress) / 720);
  if (lapAfter > lapBefore && car.progress >= 0) {
    crossedLap = true;
    car.lastLap = raceTime - car.lapStart;
    if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
    car.lapStart = raceTime;
    car.lap = lapAfter + 1;
  }
  return crossedLap;
}

/** Speed in km/h for the HUD, scaled so the top end reads like a real car. */
export function speedKmh(car) {
  return Math.round(car.speed * 0.62);
}

/**
 * A computer driver: aim at a point up the road, brake when the road bends
 * sharply ahead, and keep a personal lane so the field does not stack up.
 * `rubberBand` nudges pace toward the player's so races stay close.
 */
export function aiDrive(car, raceTime, rubberBand = 1) {
  const lookahead = 26 + car.speed * 0.16;
  const laneDrift = Math.sin(raceTime * 0.35 + car.wobbleSeed) * 7;
  const target = pointAt(car.sample + lookahead, car.lane + laneDrift);
  const wanted = Math.atan2(target.y - car.y, target.x - car.x);
  const error = wrapAngle(wanted - car.angle);
  const steer = Math.max(-1, Math.min(1, error * 2.4));

  const bendNear = bendBetween(car.sample + 10, car.sample + 46);
  const bendFar = bendBetween(car.sample + 46, car.sample + 95);
  let targetSpeed = MAX_SPEED * car.skill * rubberBand;
  if (bendFar > 0.55) targetSpeed = Math.min(targetSpeed, 215 * car.skill);
  if (bendNear > 0.5) targetSpeed = Math.min(targetSpeed, 165 * car.skill);
  if (bendNear > 0.95) targetSpeed = Math.min(targetSpeed, 128 * car.skill);
  if (car.offTrack) targetSpeed = Math.min(targetSpeed, 130);

  const forwardSpeed = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  return {
    throttle: forwardSpeed < targetSpeed ? 1 : 0,
    brake: forwardSpeed > targetSpeed + 28 ? 1 : 0,
    steer,
    handbrake: Math.abs(error) > 1.15 && forwardSpeed > 170,
  };
}

/** The same driver, used to stage screenshots through the real rules. */
export function autopilotDrive(car, raceTime) {
  return aiDrive(car, raceTime, 1);
}

export { isOffTrack };
