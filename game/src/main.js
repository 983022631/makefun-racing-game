// Boot and the one loop: keyboard input is read every frame, the race
// advances in fixed 1/60 s steps, and the renderer paints the result.
// ?shot=cover|start|drift|finish stages a deterministic scene for screenshots.
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_RESTART, createInput } from './input.js';
import { PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, createRace } from './race.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer } from './render.js';
import { stageShot } from './shots.js';

const STEP = 1 / 60;
const MAX_FRAME = 0.25;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace();
const renderer = createRenderer(canvas);
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

function screenForPhase() {
  if (race.state.phase === PHASE_TITLE) return SCREEN_TITLE;
  if (race.state.phase === PHASE_FINISHED) return SCREEN_OVER;
  return SCREEN_PLAY;
}

function runShot(name) {
  const screen = stageShot(name, race);
  let painted = 0;
  function paint() {
    renderer.draw(race.state, screen);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput();
  let paused = false;
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function handleActions() {
    const actions = input.takeActions();
    const phase = race.state.phase;
    if (actions & ACTION_PAUSE && (phase === PHASE_RACING || paused)) {
      paused = !paused;
      announce(paused ? 'Paused.' : 'Racing.');
    }
    if (actions & ACTION_CONFIRM && phase === PHASE_TITLE) {
      race.startCountdown();
      paused = false;
      announce('Countdown started.');
    } else if ((actions & (ACTION_CONFIRM | ACTION_RESTART)) && phase === PHASE_FINISHED) {
      race.startCountdown();
      paused = false;
      announce('New race. Countdown started.');
    } else if (actions & ACTION_RESTART && phase === PHASE_RACING) {
      race.startCountdown();
      paused = false;
      announce('Race restarted.');
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (!paused) {
      const drive = input.drive();
      while (accumulator >= STEP) {
        race.step(STEP, drive);
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(race.state, paused ? SCREEN_PAUSED : screenForPhase());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && race.state.phase === PHASE_RACING) paused = true;
  });

  announce('Emberline GP. Press Enter to race.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
