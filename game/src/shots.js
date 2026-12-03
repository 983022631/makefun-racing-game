// The screenshot scenes behind ?shot=race|title|drift|results. Each one runs the real race rules
// forward with the AI driving the player's car, so the frame is what a race really looks like and
// the same seed always gives the same frame: the cover mid-race with the field around, the title
// over the whole circuit, a handbrake drift with smoke and skid marks, and the result sheet.

import { STEP } from './config.js';
import { SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';

const IDLE = { steer: 0, throttle: 0, brake: 0, handbrake: false };

function runSeconds(world, seconds, autopilot) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) world.step(STEP, IDLE, autopilot);
}

/** Stage `world` for the named scene and return the screen to draw and the title metadata. */
export function stageShot(name, world, meta) {
  world.reset();
  if (name === 'title') {
    runSeconds(world, 3, true);
    return { screen: SCREEN_TITLE, meta };
  }
  if (name === 'drift') {
    // Down the main straight at speed, then one held handbrake turn: smoke, skid marks and the
    // DRIFT readout while the car is still on the road.
    let guard = 0;
    while (world.player.progress < 850 && guard < 60 * 120) {
      world.step(STEP, IDLE, true);
      guard += 1;
    }
    for (let i = 0; i < 19; i += 1) {
      world.step(STEP, { steer: 0.6, throttle: 1, brake: 0, handbrake: true }, false);
    }
    return { screen: SCREEN_RACE, meta };
  }
  if (name === 'results') {
    let guard = 0;
    while (world.state.phase !== 'finished' && guard < 60 * 420) {
      world.step(STEP, IDLE, true);
      guard += 1;
    }
    return { screen: SCREEN_RESULTS, meta };
  }
  // The cover: late in lap two, closing on the chequered line with the field in frame.
  let guard = 0;
  while (world.player.progress < world.track.length * 1.955 && guard < 60 * 180) {
    world.step(STEP, IDLE, true);
    guard += 1;
  }
  return { screen: SCREEN_RACE, meta };
}
