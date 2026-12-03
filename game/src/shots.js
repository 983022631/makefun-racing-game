// Screenshot scenes behind ?shot=cover|start|drift|finish. Each scene places
// the field through the real race rules and steps the simulation with the
// autopilot, so every frame is a genuine moment of the game, reproducible
// from the seed.
import { autopilotDrive, placeOnGrid } from './car.js';
import { PHASE_FINISHED, PHASE_RACING } from './race.js';
import { SAMPLE_COUNT, pointAt } from './track.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const STEP = 1 / 60;

function placeAt(car, sample, lane, speed, progress) {
  const p = pointAt(sample, lane);
  car.x = p.x;
  car.y = p.y;
  car.angle = p.angle;
  car.vx = Math.cos(p.angle) * speed;
  car.vy = Math.sin(p.angle) * speed;
  car.sample = p.index;
  car.progress = progress;
  car.lap = Math.floor(Math.max(0, progress) / SAMPLE_COUNT) + 1;
  car.finished = false;
}

function runSteps(race, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    race.step(STEP, autopilotDrive(race.state.player, race.state.time));
  }
}

export function stageShot(name, race) {
  const state = race.state;
  race.reset(false);
  state.phase = PHASE_RACING;

  if (name === 'start') {
    race.reset(true);
    state.cars.forEach((car, i) => placeOnGrid(car, i, i % 2 === 0 ? -15 : 15));
    return SCREEN_TITLE;
  }

  if (name === 'drift') {
    // Player sliding through the top hairpin, rivals close behind.
    placeAt(state.cars[0], 470, 6, 235, SAMPLE_COUNT + 470);
    state.cars[0].angle += 0.5;
    placeAt(state.cars[1], 452, -12, 225, SAMPLE_COUNT + 452);
    placeAt(state.cars[2], 438, 10, 218, SAMPLE_COUNT + 438);
    placeAt(state.cars[3], 420, -4, 205, SAMPLE_COUNT + 420);
    state.time = 23.3;
    const driftBest = [12.1, 12.5, 12.9, 13.4];
    state.cars.forEach((car, i) => { car.lapStart = 11.2; car.bestLap = driftBest[i]; });
    runSteps(race, 0.9);
    return SCREEN_PLAY;
  }

  if (name === 'finish') {
    placeAt(state.cars[0], 30, 0, 250, 3 * SAMPLE_COUNT - 8);
    placeAt(state.cars[1], 690, -10, 230, 3 * SAMPLE_COUNT - 30);
    placeAt(state.cars[2], 672, 12, 222, 3 * SAMPLE_COUNT - 48);
    placeAt(state.cars[3], 650, -6, 210, 3 * SAMPLE_COUNT - 70);
    state.time = 36.4;
    const bestLaps = [12.1, 12.5, 12.9, 13.4];
    state.cars.forEach((car, i) => { car.lapStart = 24.3; car.bestLap = bestLaps[i]; });
    runSteps(race, 1.4);
    if (state.phase !== PHASE_FINISHED) {
      // Guarantee the results panel: drive the player over the line.
      runSteps(race, 2.5);
    }
    return SCREEN_OVER;
  }

  // Cover: lap two on the start straight, the field bunched and the finish
  // line in frame, at full speed.
  placeAt(state.cars[0], 640, 4, 300, SAMPLE_COUNT + 640);
  placeAt(state.cars[1], 622, -13, 292, SAMPLE_COUNT + 622);
  placeAt(state.cars[2], 656, 13, 298, SAMPLE_COUNT + 656);
  placeAt(state.cars[3], 604, -5, 280, SAMPLE_COUNT + 604);
  state.time = 17.8;
  const coverBest = [12.1, 12.5, 12.9, 13.4];
  state.cars.forEach((car, i) => { car.lapStart = 5.7; car.bestLap = coverBest[i]; });
  runSteps(race, 1.1);
  return SCREEN_PLAY;
}
