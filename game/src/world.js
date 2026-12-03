// The race itself: the grid, the countdown, laps, positions, contact between cars, and the
// result sheet. No drawing and no browser here: step() advances one fixed slice and returns what
// happened as flags, so the screens and the sound can react without the rules knowing about them.

import { COUNTDOWN, FIELD_SIZE, RACE_LAPS } from './config.js';
import { aiControls, createField, driveCar } from './cars.js';
import { gridSlot } from './track.js';

export const EVENT_GO = 1;
export const EVENT_LAP = 2;
export const EVENT_FINISH = 4;
export const EVENT_CONTACT = 8;

const CAR_RADIUS = 17;
const MAX_PARTICLES = 260;

function makeCar(driver, isPlayer) {
  return {
    name: isPlayer ? 'You' : driver.name,
    model: driver.model,
    colour: isPlayer ? '#e03a2f' : driver.colour,
    skill: isPlayer ? 1 : driver.skill,
    lineBias: isPlayer ? 0 : driver.lineBias,
    aggression: isPlayer ? 0.5 : driver.aggression,
    isPlayer,
    x: 0, y: 0, vx: 0, vy: 0, angle: 0, speed: 0, sideSpeed: 0,
    drifting: false, onGrass: false,
    segment: 0, s: 0, progress: 0, lap: 1, lapStart: 0,
    bestLap: 0, lastLap: 0, finishTime: 0, finished: false,
  };
}

export function createWorld(random, track, playerModel) {
  const field = createField(random);
  const cars = [makeCar({ model: playerModel }, true)];
  for (const driver of field) cars.push(makeCar(driver, false));
  const player = cars[0];

  const particles = [];
  for (let i = 0; i < MAX_PARTICLES; i += 1) {
    particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, kind: 'smoke' });
  }
  const skids = [];

  const state = {
    phase: 'countdown',
    countdown: COUNTDOWN.lights * COUNTDOWN.lightSeconds,
    goFlash: 0,
    time: 0,
    message: '',
    messageTime: 0,
    results: [],
  };

  function reset() {
    state.phase = 'countdown';
    state.countdown = COUNTDOWN.lights * COUNTDOWN.lightSeconds;
    state.goFlash = 0;
    state.time = 0;
    state.message = '';
    state.messageTime = 0;
    state.results = [];
    skids.length = 0;
    for (const particle of particles) particle.active = false;
    const order = [3, 0, 5, 1, 6, 2, 4, 7];
    cars.forEach((car, i) => {
      const slot = gridSlot(track, order[i]);
      car.x = slot.x;
      car.y = slot.y;
      car.angle = slot.angle;
      car.vx = 0;
      car.vy = 0;
      car.speed = 0;
      car.sideSpeed = 0;
      car.progress = -30 - Math.floor(order[i] / 2) * 64;
      car.s = car.progress;
      car.lap = 1;
      car.lapStart = 0;
      car.bestLap = 0;
      car.lastLap = 0;
      car.finishTime = 0;
      car.finished = false;
      car.segment = track.locate(car.x, car.y, 0).index;
    });
  }

  function spawnParticle(x, y, vx, vy, life, kind) {
    for (const particle of particles) {
      if (particle.active) continue;
      particle.active = true;
      particle.x = x;
      particle.y = y;
      particle.vx = vx;
      particle.vy = vy;
      particle.life = life;
      particle.maxLife = life;
      particle.kind = kind;
      return;
    }
  }

  function updateProgress(car) {
    const found = track.locate(car.x, car.y, car.segment);
    car.segment = found.index;
    let delta = found.s - car.s;
    if (delta > track.length / 2) delta -= track.length;
    if (delta < -track.length / 2) delta += track.length;
    car.s = found.s;
    car.progress += delta;
    car.onGrass = found.distance > track.halfWidth + 4;
    const lap = Math.min(RACE_LAPS, Math.floor(Math.max(0, car.progress) / track.length) + 1);
    if (lap > car.lap && !car.finished) {
      car.lastLap = state.time - car.lapStart;
      if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      car.lapStart = state.time;
      car.lap = lap;
      if (car.isPlayer) {
        state.message = lap === RACE_LAPS ? 'FINAL LAP' : `LAP ${lap}`;
        state.messageTime = 2.2;
        return EVENT_LAP;
      }
    }
    if (!car.finished && car.progress >= RACE_LAPS * track.length) {
      car.finished = true;
      car.finishTime = state.time;
      car.lastLap = state.time - car.lapStart;
      if (car.bestLap === 0 || car.lastLap < car.bestLap) car.bestLap = car.lastLap;
      if (car.isPlayer) {
        state.message = 'FINISH!';
        state.messageTime = 3;
      }
    }
    return 0;
  }

  function collide() {
    let events = 0;
    for (let i = 0; i < cars.length; i += 1) {
      for (let j = i + 1; j < cars.length; j += 1) {
        const a = cars[i];
        const b = cars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = CAR_RADIUS * 2;
        if (dist === 0 || dist >= min) continue;
        const push = (min - dist) / 2;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * push;
        a.y -= ny * push;
        b.x += nx * push;
        b.y += ny * push;
        const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
        if (closing > 0) {
          a.vx -= nx * closing * 0.55;
          a.vy -= ny * closing * 0.55;
          b.vx += nx * closing * 0.55;
          b.vy += ny * closing * 0.55;
        }
        if (a.isPlayer || b.isPlayer) events |= EVENT_CONTACT;
      }
    }
    return events;
  }

  function emitEffects(car) {
    const backX = car.x - Math.cos(car.angle) * 16;
    const backY = car.y - Math.sin(car.angle) * 16;
    if (car.drifting) {
      spawnParticle(backX, backY, -car.vx * 0.12 + (random() - 0.5) * 30, -car.vy * 0.12 + (random() - 0.5) * 30, 0.7, 'smoke');
      skids.push({ x: backX, y: backY, angle: car.angle });
      if (skids.length > 1400) skids.splice(0, 200);
    } else if (car.onGrass && Math.abs(car.speed) > 60) {
      spawnParticle(backX, backY, -car.vx * 0.2, -car.vy * 0.2 - 14, 0.5, 'dust');
    }
  }

  function stepParticles(dt) {
    for (const particle of particles) {
      if (!particle.active) continue;
      particle.life -= dt;
      if (particle.life <= 0) { particle.active = false; continue; }
      particle.x += particle.vx * dt;
      particle.y += particle.vy * dt;
      particle.vx *= 0.94;
      particle.vy *= 0.94;
    }
  }

  /** Cars in race order: finishers by time, the rest by how far they have come. */
  function standings() {
    return [...cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
  }

  function finishRace() {
    state.phase = 'finished';
    const ordered = standings();
    const winnerTime = ordered[0].finished ? ordered[0].finishTime : state.time;
    state.results = ordered.map((car, i) => ({
      place: i + 1,
      name: car.name,
      model: car.model.name,
      colour: car.colour,
      isPlayer: car.isPlayer,
      gap: car.finished ? car.finishTime - winnerTime : null,
      bestLap: car.bestLap,
    }));
  }

  /**
   * One fixed step. `playerControls` drives the player's car; with `autopilot` set the AI drives
   * it too, which is how the screenshot scenes and the title backdrop run a real race.
   */
  function step(dt, playerControls, autopilot) {
    let events = 0;
    if (state.messageTime > 0) state.messageTime -= dt;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'racing';
        state.goFlash = COUNTDOWN.goSeconds;
        state.message = 'GO!';
        state.messageTime = COUNTDOWN.goSeconds;
        events |= EVENT_GO;
      }
      stepParticles(dt);
      return events;
    }
    if (state.phase === 'finished') {
      stepParticles(dt);
      return events;
    }
    state.time += dt;
    if (state.goFlash > 0) state.goFlash -= dt;
    for (const car of cars) {
      const controls = car.isPlayer && !autopilot
        ? playerControls
        : aiControls(car, track, player.progress);
      driveCar(car, controls, dt, car.onGrass);
      events |= updateProgress(car);
      emitEffects(car);
    }
    events |= collide();
    stepParticles(dt);
    // The sheet is written once the whole field is home (or 40 s after the player), so the
    // results show real gaps instead of a column of unfinished cars.
    if (player.finished && (cars.every((car) => car.finished) || state.time > player.finishTime + 40)) {
      finishRace();
      events |= EVENT_FINISH;
    }
    return events;
  }

  reset();
  return {
    state, cars, player, particles, skids, track,
    reset, step, standings,
    positionOf(car) { return standings().indexOf(car) + 1; },
    get fieldSize() { return FIELD_SIZE; },
  };
}
