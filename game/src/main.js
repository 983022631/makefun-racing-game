// Boot and the one loop. The game moves between title, race, paused and results; the world
// advances in fixed 1/60 s steps whatever the display rate. ?seed=N deals the same field every
// time, and ?shot=race|title|drift|results stages a screenshot scene and sets window.__shotReady.

import { BEST_KEY, STEP } from './config.js';
import { CAR_MODELS } from './cars.js';
import { createRandom } from './random.js';
import { TRACKS, buildTrack } from './track.js';
import { EVENT_CONTACT, EVENT_FINISH, EVENT_GO, EVENT_LAP, createWorld } from './world.js';
import {
  ACTION_CAR, ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_TRACK,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import { SCREEN_PAUSED, SCREEN_RACE, SCREEN_RESULTS, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

let trackIndex = 0;
let modelIndex = 0;

function buildWorld() {
  return createWorld(createRandom(seed), buildTrack(TRACKS[trackIndex]), CAR_MODELS[modelIndex]);
}

function readBest() {
  try {
    return Number.parseFloat(window.localStorage.getItem(BEST_KEY) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best lap then lasts this visit only.
  }
}

function runShot(name) {
  const world = buildWorld();
  const scene = stageShot(name, world, { modelIndex, best: 0 });
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, scene.meta);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const audio = createAudio();
  let world = buildWorld();
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastCountdownLight = -1;

  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    world = buildWorld();
    accumulator = 0;
    lastCountdownLight = -1;
    screen = SCREEN_RACE;
    audio.unlock();
    announce(`Race on ${TRACKS[trackIndex].name}. Watch the lights.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) announce(audio.toggleMute() ? 'Sound off.' : 'Sound on.');
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_TRACK) {
        trackIndex = (trackIndex + 1) % TRACKS.length;
        world = buildWorld();
        announce(`Track: ${TRACKS[trackIndex].name}.`);
      }
      if (actions & ACTION_CAR) {
        modelIndex = (modelIndex + 1) % CAR_MODELS.length;
        world = buildWorld();
        announce(`Car: ${CAR_MODELS[modelIndex].name}.`);
      }
      if (actions & ACTION_CONFIRM) startRace();
      return;
    }
    if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_RESTART) startRace();
      else if (actions & ACTION_CONFIRM) screen = SCREEN_TITLE;
      return;
    }
    if (actions & ACTION_RESTART) {
      startRace();
      return;
    }
    if (actions & ACTION_PAUSE) {
      screen = screen === SCREEN_PAUSED ? SCREEN_RACE : SCREEN_PAUSED;
      announce(screen === SCREEN_PAUSED ? 'Paused.' : 'Racing.');
    }
  }

  function react(events) {
    if (events & EVENT_GO) {
      audio.go();
      announce('Go!');
    }
    if (events & EVENT_LAP) {
      audio.lap();
      announce(world.state.message || 'Lap complete.');
    }
    if (events & EVENT_CONTACT) audio.contact();
    if (events & EVENT_FINISH) {
      audio.finish();
      screen = SCREEN_RESULTS;
      const place = world.state.results.find((row) => row.isPlayer);
      if (world.player.bestLap > 0 && (best === 0 || world.player.bestLap < best)) {
        best = world.player.bestLap;
        saveBest(best);
      }
      announce(place && place.place === 1 ? 'You win the race!' : `Finished ${place ? place.place : ''} of 8.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_RACE) {
      while (accumulator >= STEP && screen === SCREEN_RACE) {
        react(world.step(STEP, input.controls(), false));
        accumulator -= STEP;
      }
      if (world.state.phase === 'countdown') {
        const lit = Math.ceil(world.state.countdown / 0.75);
        if (lit !== lastCountdownLight && lit < 3) {
          lastCountdownLight = lit;
          audio.countdownLight();
        }
      }
      audio.engineNote(Math.abs(world.player.speed) / 340, world.state.phase === 'racing');
    } else {
      accumulator = 0;
      audio.engineNote(0, false);
    }
    renderer.draw(world, screen, { modelIndex, best });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_RACE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Aurora Grand Prix. Press Enter to race, T for track, C for car.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
