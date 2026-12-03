// Race state: the field, the countdown, lap and position bookkeeping, and
// the finish. Rendering and input live elsewhere; this file only runs rules.
import { aiDrive, createCar, placeOnGrid, stepCar } from './car.js';
import { SAMPLE_COUNT } from './track.js';

export const TOTAL_LAPS = 3;
export const PHASE_TITLE = 'title';
export const PHASE_COUNTDOWN = 'countdown';
export const PHASE_RACING = 'racing';
export const PHASE_FINISHED = 'finished';

const FIELD = [
  { name: 'YOU', color: '#ffb02e', accent: '#7a3c00', spoiler: true, isPlayer: true, skill: 1, lane: 0 },
  { name: 'VESK', color: '#2ec4b6', accent: '#0b4f49', spoiler: false, skill: 0.965, lane: -14 },
  { name: 'MIRA', color: '#ef476f', accent: '#6d1230', spoiler: true, skill: 0.985, lane: 12 },
  { name: 'TOLM', color: '#8ac926', accent: '#3c5a08', spoiler: false, skill: 0.945, lane: -6 },
];

export function createRace() {
  const cars = FIELD.map((spec) => createCar(spec));
  const state = {
    cars,
    player: cars[0],
    phase: PHASE_TITLE,
    countdown: 0,
    time: 0,
    message: '',
    messageUntil: 0,
    particles: [],
    skidMarks: [],
    results: [],
    playerPosition: 4,
  };

  function reset(toTitle = true) {
    cars.forEach((car, i) => placeOnGrid(car, i, i % 2 === 0 ? -15 : 15));
    state.phase = toTitle ? PHASE_TITLE : PHASE_COUNTDOWN;
    state.countdown = toTitle ? 0 : 3.6;
    state.time = 0;
    state.message = '';
    state.messageUntil = 0;
    state.particles.length = 0;
    state.skidMarks.length = 0;
    state.results = [];
    // The player takes pole position on the grid, so the opening position is 1st.
    state.playerPosition = 1;
  }

  function startCountdown() {
    reset(false);
  }

  function standings() {
    return [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function addDriftEffects(car, dt) {
    if (car.drifting || (car.offTrack && car.speed > 60)) {
      state.particles.push({
        x: car.x - Math.cos(car.angle) * 12, y: car.y - Math.sin(car.angle) * 12,
        vx: -car.vx * 0.08, vy: -car.vy * 0.08, life: 0.55, maxLife: 0.55,
        grass: car.offTrack,
      });
      if (car.drifting) {
        state.skidMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 4 });
      }
    }
    void dt;
  }

  function ageEffects(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.skidMarks.length - 1; i >= 0; i -= 1) {
      state.skidMarks[i].life -= dt;
      if (state.skidMarks[i].life <= 0) state.skidMarks.splice(i, 1);
    }
    if (state.particles.length > 220) state.particles.splice(0, state.particles.length - 220);
    if (state.skidMarks.length > 260) state.skidMarks.splice(0, state.skidMarks.length - 260);
  }

  function finishCar(car) {
    car.finished = true;
    car.finishTime = state.time;
    if (car.isPlayer) {
      state.phase = PHASE_FINISHED;
      state.results = standings().map((c) => ({
        name: c.name,
        time: c.finished ? c.finishTime : state.time + Math.max(0, (TOTAL_LAPS * SAMPLE_COUNT - c.progress)) * 0.045,
        bestLap: c.bestLap,
        isPlayer: c.isPlayer,
        projected: !c.finished,
      }));
      state.message = 'FINISH';
      state.messageUntil = state.time + 3;
    }
  }

  function step(dt, playerDrive) {
    if (state.phase === PHASE_TITLE) {
      ageEffects(dt);
      return;
    }
    if (state.phase === PHASE_COUNTDOWN) {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = PHASE_RACING;
        state.message = 'GO!';
        state.messageUntil = state.time + 1;
      }
      return;
    }
    state.time += dt;
    const player = state.player;
    for (const car of cars) {
      let drive;
      if (car.isPlayer && state.phase === PHASE_RACING) {
        drive = playerDrive;
      } else {
        // Gentle rubber-banding keeps the field close without deciding the race.
        const gap = (player.progress - car.progress) / SAMPLE_COUNT;
        const band = car.isPlayer ? 1 : Math.max(0.94, Math.min(1.05, 1 + gap * 0.03));
        drive = aiDrive(car, state.time, band);
        if (car.finished) drive = { ...drive, throttle: 0.35 };
      }
      const crossed = stepCar(car, drive, dt, state.time);
      addDriftEffects(car, dt);
      if (!car.finished && car.progress >= TOTAL_LAPS * SAMPLE_COUNT) finishCar(car);
      if (crossed && car.isPlayer && !car.finished) {
        const lapShown = Math.min(TOTAL_LAPS, car.lap);
        state.message = lapShown >= TOTAL_LAPS ? 'FINAL LAP' : `LAP ${lapShown}`;
        state.messageUntil = state.time + 1.6;
      }
    }
    state.playerPosition = standings().indexOf(player) + 1;
    ageEffects(dt);
  }

  reset(true);
  return { state, reset, startCountdown, step, standings };
}

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}
