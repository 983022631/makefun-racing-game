// Drawing only: the race state in, pixels out. The whole Emberline Circuit
// fits the 1280x720 field, so one frame always shows the track's shape, the
// finish line, every car and the HUD that reports lap, time and speed.
import { CAR_LENGTH, CAR_WIDTH, speedKmh } from './car.js';
import { PHASE_COUNTDOWN, PHASE_FINISHED, PHASE_RACING, PHASE_TITLE, TOTAL_LAPS, formatTime } from './race.js';
import { FIELD, SAMPLES, TRACK_WIDTH, nearestSample } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = 'Verdana, Geneva, sans-serif';

// Deterministic scenery: trees and tyre stacks placed off the asphalt.
function buildScenery() {
  const items = [];
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return seed / 2147483648;
  };
  for (let i = 0; i < 260 && items.length < 46; i += 1) {
    const x = 30 + rand() * (FIELD.width - 60);
    const y = 90 + rand() * (FIELD.height - 130);
    if (nearestSample(x, y).distance < TRACK_WIDTH / 2 + 34) continue;
    items.push({ x, y, r: 9 + rand() * 10, kind: rand() > 0.82 ? 'tyres' : 'tree' });
  }
  return items;
}
const SCENERY = buildScenery();

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / FIELD.width, canvas.height / FIELD.height);
    view.x = (canvas.width - FIELD.width * view.scale) / 2;
    view.y = (canvas.height - FIELD.height * view.scale) / 2;
  }
  window.addEventListener('resize', resize);
  resize();

  function text(value, x, y, size, color, align = 'left', weight = 'bold') {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'top';
    ctx.fillText(value, x, y);
  }

  function traceCentreline() {
    ctx.beginPath();
    ctx.moveTo(SAMPLES[0].x, SAMPLES[0].y);
    for (let i = 1; i < SAMPLES.length; i += 1) ctx.lineTo(SAMPLES[i].x, SAMPLES[i].y);
    ctx.closePath();
  }

  function drawGrass() {
    ctx.fillStyle = '#2e7d32';
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
    ctx.fillStyle = '#2a7030';
    for (let x = 0; x < FIELD.width; x += 160) ctx.fillRect(x, 0, 80, FIELD.height);
    ctx.fillStyle = '#356f3a';
    ctx.fillRect(0, FIELD.height - 46, FIELD.width, 46);
  }

  function drawKerbs() {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < SAMPLES.length; i += 6) {
      const a = SAMPLES[i];
      const b = SAMPLES[(i + 6) % SAMPLES.length];
      ctx.strokeStyle = (i / 6) % 2 === 0 ? '#d64545' : '#f2f2f2';
      ctx.lineWidth = TRACK_WIDTH + 13;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
  }

  function drawAsphalt() {
    traceCentreline();
    ctx.strokeStyle = '#3c4148';
    ctx.lineWidth = TRACK_WIDTH;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.setLineDash([16, 14]);
    traceCentreline();
    ctx.strokeStyle = 'rgba(255,255,255,0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawFinishLine() {
    const s = SAMPLES[0];
    const cellsAcross = 8;
    const cell = TRACK_WIDTH / cellsAcross;
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.angle);
    for (let row = 0; row < 2; row += 1) {
      for (let col = 0; col < cellsAcross; col += 1) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
        ctx.fillRect(row * cell * 0.7 - cell * 0.7, -TRACK_WIDTH / 2 + col * cell, cell * 0.7, cell);
      }
    }
    ctx.restore();
    text('FINISH', s.x, s.y + TRACK_WIDTH / 2 + 10, 15, '#ffffff', 'center');
  }

  function drawGrid() {
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 2;
    for (let slot = 0; slot < 4; slot += 1) {
      const back = 14 + slot * 16;
      const s = SAMPLES[(SAMPLES.length - back) % SAMPLES.length];
      const lane = slot % 2 === 0 ? -15 : 15;
      ctx.save();
      ctx.translate(s.x + s.nx * lane, s.y + s.ny * lane);
      ctx.rotate(s.angle);
      ctx.strokeRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 3, CAR_LENGTH + 6, CAR_WIDTH + 6);
      ctx.restore();
    }
  }

  function drawScenery() {
    for (const item of SCENERY) {
      if (item.kind === 'tree') {
        ctx.fillStyle = '#1d5c26';
        ctx.beginPath();
        ctx.arc(item.x, item.y, item.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2f8f3e';
        ctx.beginPath();
        ctx.arc(item.x - item.r * 0.25, item.y - item.r * 0.25, item.r * 0.62, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#22252a';
        ctx.beginPath();
        ctx.arc(item.x, item.y, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#e8e8e8';
        ctx.beginPath();
        ctx.arc(item.x, item.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Grandstand beside the start straight.
    ctx.fillStyle = '#5b4a8a';
    ctx.fillRect(430, 638, 190, 30);
    ctx.fillStyle = '#cfc4f5';
    for (let x = 438; x < 612; x += 14) ctx.fillRect(x, 646, 8, 12);
    text('EMBERLINE', 525, 618, 13, '#ffffff', 'center');
  }

  function drawSkidsAndSmoke(state) {
    for (const mark of state.skidMarks) {
      ctx.save();
      ctx.translate(mark.x, mark.y);
      ctx.rotate(mark.angle);
      ctx.fillStyle = `rgba(20,20,20,${Math.min(0.5, mark.life * 0.18)})`;
      ctx.fillRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2 + 1, CAR_LENGTH, 3);
      ctx.fillRect(-CAR_LENGTH / 2, CAR_WIDTH / 2 - 4, CAR_LENGTH, 3);
      ctx.restore();
    }
    for (const p of state.particles) {
      const f = p.life / p.maxLife;
      ctx.fillStyle = p.grass ? `rgba(120,90,40,${0.5 * f})` : `rgba(235,235,235,${0.55 * f})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4 + (1 - f) * 8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.fillRect(-CAR_LENGTH / 2 + 2, -CAR_WIDTH / 2 + 3, CAR_LENGTH, CAR_WIDTH);
    ctx.fillStyle = '#15171c';
    ctx.fillRect(-CAR_LENGTH / 2 + 3, -CAR_WIDTH / 2 - 2, 8, 4);
    ctx.fillRect(-CAR_LENGTH / 2 + 3, CAR_WIDTH / 2 - 2, 8, 4);
    ctx.fillRect(CAR_LENGTH / 2 - 11, -CAR_WIDTH / 2 - 2, 8, 4);
    ctx.fillRect(CAR_LENGTH / 2 - 11, CAR_WIDTH / 2 - 2, 8, 4);
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 5);
    ctx.fill();
    ctx.fillStyle = car.accent;
    ctx.fillRect(-4, -CAR_WIDTH / 2 + 2, 10, CAR_WIDTH - 4);
    ctx.fillStyle = '#cfe8ff';
    ctx.fillRect(3, -CAR_WIDTH / 2 + 3, 6, CAR_WIDTH - 6);
    if (car.spoiler) {
      ctx.fillStyle = '#15171c';
      ctx.fillRect(-CAR_LENGTH / 2 - 3, -CAR_WIDTH / 2 - 2, 4, CAR_WIDTH + 4);
    }
    ctx.fillStyle = '#fff6c9';
    ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 2, 3);
    ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 5, 2, 3);
    ctx.restore();
    if (car.isPlayer) {
      ctx.fillStyle = '#ffb02e';
      ctx.beginPath();
      ctx.moveTo(car.x, car.y - 20);
      ctx.lineTo(car.x - 6, car.y - 30);
      ctx.lineTo(car.x + 6, car.y - 30);
      ctx.closePath();
      ctx.fill();
    }
  }

  function drawHud(state) {
    const player = state.player;
    ctx.fillStyle = 'rgba(10,14,20,0.82)';
    ctx.fillRect(0, 0, FIELD.width, 62);
    const lapShown = Math.min(TOTAL_LAPS, Math.max(1, player.lap));
    text(`LAP ${lapShown}/${TOTAL_LAPS}`, 24, 12, 30, '#ffffff');
    text(`TIME ${formatTime(state.time)}`, 300, 16, 24, '#dbeafe');
    text(`POS ${state.playerPosition}/4`, 560, 12, 30, '#ffd166');
    text(`BEST ${formatTime(player.bestLap)}`, 760, 16, 24, '#dbeafe');
    text('EMBERLINE GP', FIELD.width - 24, 16, 22, '#ffb02e', 'right');

    // Speedometer, bottom right, clear of the road.
    const cx = FIELD.width - 105;
    const cy = FIELD.height - 92;
    ctx.fillStyle = 'rgba(10,14,20,0.85)';
    ctx.beginPath();
    ctx.arc(cx, cy, 74, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3b82f6';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(cx, cy, 60, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * Math.min(1, speedKmh(player) / 205));
    ctx.stroke();
    text(String(speedKmh(player)), cx, cy - 26, 40, '#ffffff', 'center');
    text('km/h', cx, cy + 18, 16, '#cbd5e1', 'center');
    if (player.offTrack) text('GRASS!', cx, cy - 66, 18, '#ffd166', 'center');
    if (player.drifting) text('DRIFT!', cx, cy + 42, 18, '#7dd3fc', 'center');

    // Standings strip, bottom left.
    const order = [...state.cars].sort((a, b) => b.progress - a.progress);
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    ctx.fillRect(14, FIELD.height - 126, 176, 104);
    text('STANDINGS', 26, FIELD.height - 118, 14, '#cbd5e1');
    order.forEach((car, i) => {
      text(`${i + 1} ${car.name}`, 26, FIELD.height - 96 + i * 20, 15, car.isPlayer ? '#ffb02e' : '#ffffff');
    });

    if (state.phase === PHASE_COUNTDOWN) {
      const n = Math.ceil(state.countdown - 0.6);
      text(n > 0 ? String(n) : 'GO!', FIELD.width / 2, 250, 110, '#ffd166', 'center');
    } else if (state.message && state.time < state.messageUntil) {
      text(state.message, FIELD.width / 2, 92, 44, '#ffd166', 'center');
    }
  }

  function drawMinimap(state) {
    // A miniature of the circuit in the top-right, under the HUD bar: the
    // road outline with one dot per car, so a glance shows the whole race.
    const box = { x: FIELD.width - 196, y: 72, w: 182, h: 112 };
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeStyle = '#e5e7eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    SAMPLES.forEach((s, i) => {
      const mx = box.x + 8 + (s.x / FIELD.width) * (box.w - 16);
      const my = box.y + 8 + (s.y / FIELD.height) * (box.h - 16);
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    });
    ctx.closePath();
    ctx.stroke();
    const start = SAMPLES[0];
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(box.x + 6 + (start.x / FIELD.width) * (box.w - 16), box.y + 6 + (start.y / FIELD.height) * (box.h - 16), 4, 4);
    for (const car of state.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(box.x + 8 + (car.x / FIELD.width) * (box.w - 16), box.y + 8 + (car.y / FIELD.height) * (box.h - 16), car.isPlayer ? 4 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
    text('MAP', box.x + 8, box.y + box.h - 18, 11, '#cbd5e1');
  }

  function drawPanel(title, lines, prompt) {
    const w = 560;
    const x = (FIELD.width - w) / 2;
    const y = 150;
    const h = 120 + lines.length * 30 + 56;
    ctx.fillStyle = 'rgba(10,14,20,0.9)';
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffb02e';
    ctx.lineWidth = 3;
    ctx.stroke();
    text(title, FIELD.width / 2, y + 24, 40, '#ffb02e', 'center');
    lines.forEach((line, i) => text(line, FIELD.width / 2, y + 88 + i * 30, 19, '#e5e7eb', 'center', 'normal'));
    text(prompt, FIELD.width / 2, y + h - 44, 20, '#7dd3fc', 'center');
  }

  function draw(state, screen) {
    ctx.fillStyle = '#14261a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(view.x, view.y);
    ctx.scale(view.scale, view.scale);
    drawGrass();
    drawScenery();
    drawKerbs();
    drawAsphalt();
    drawFinishLine();
    if (state.phase === PHASE_TITLE || state.phase === PHASE_COUNTDOWN) drawGrid();
    drawSkidsAndSmoke(state);
    for (const car of state.cars) drawCar(car);
    drawHud(state);
    drawMinimap(state);
    if (screen === SCREEN_TITLE) {
      drawPanel('EMBERLINE GP', [
        'Three laps of the Emberline Circuit against Vesk, Mira and Tolm.',
        'Arrows / WASD drive - Space handbrake - P pause',
        'Brake early for the hairpin. Grass slows you down.',
      ], 'Press Enter to race');
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The race is waiting.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      const lines = state.results.map((r, i) => `${i + 1}. ${r.name}  ${formatTime(r.time)}${r.projected ? ' (projected)' : ''}  best ${formatTime(r.bestLap)}`);
      drawPanel('RESULTS', lines.length ? lines : ['Race complete.'], 'Press R or Enter to race again');
    }
    void PHASE_RACING; void PHASE_FINISHED;
    ctx.restore();
  }

  return { draw };
}
