// Drawing only: the world in, pixels out. The circuit is painted once onto an offscreen layer
// (grass, lake, kerbs, grandstand, the chequered line) and the camera slides over it; cars,
// skid marks, smoke and the HUD are drawn fresh each frame. The HUD keeps to the screen edges
// so the road stays clear, and the minimap always shows the whole circuit shape.

import { COUNTDOWN, FONT, PALETTE, RACE_LAPS, ROAD, SPEEDO, VIEW } from './config.js';
import { CAR_MODELS } from './cars.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_RACE = 'race';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

export function formatTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.-';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

function paintCircuit(track) {
  const { width, height } = track.world;
  const layer = document.createElement('canvas');
  layer.width = width;
  layer.height = height;
  const g = layer.getContext('2d');
  const random = createRandom(track.definition.id.length * 7919 + 13);

  g.fillStyle = PALETTE.grass;
  g.fillRect(0, 0, width, height);
  g.fillStyle = PALETTE.grassDark;
  for (let x = 0; x < width; x += 160) g.fillRect(x, 0, 80, height);

  const lake = track.definition.lake;
  g.fillStyle = PALETTE.sand;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx + 22, lake.ry + 22, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = PALETTE.water;
  g.beginPath();
  g.ellipse(lake.x, lake.y, lake.rx, lake.ry, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 3;
  for (let i = 0; i < 5; i += 1) {
    g.beginPath();
    g.ellipse(lake.x, lake.y, lake.rx * (0.35 + i * 0.14), lake.ry * (0.35 + i * 0.14), 0, 0.4, 2.4);
    g.stroke();
  }

  const segments = track.segments;
  const trace = (offset) => {
    g.beginPath();
    segments.forEach((seg, i) => {
      const x = seg.x - seg.dy * offset;
      const y = seg.y + seg.dx * offset;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.closePath();
  };

  g.lineJoin = 'round';
  g.lineCap = 'round';
  trace(0);
  g.strokeStyle = PALETTE.asphaltEdge;
  g.lineWidth = ROAD.halfWidth * 2 + 14;
  g.stroke();
  trace(0);
  g.strokeStyle = PALETTE.asphalt;
  g.lineWidth = ROAD.halfWidth * 2;
  g.stroke();

  // Kerbs where the road bends hard: alternating red and white blocks on both edges.
  segments.forEach((seg, i) => {
    if (seg.curvature < 0.004) return;
    g.fillStyle = Math.floor(i / 3) % 2 === 0 ? PALETTE.kerbRed : PALETTE.kerbWhite;
    for (const side of [-1, 1]) {
      const x = seg.x - seg.dy * side * (ROAD.halfWidth + ROAD.kerbWidth / 2);
      const y = seg.y + seg.dx * side * (ROAD.halfWidth + ROAD.kerbWidth / 2);
      g.save();
      g.translate(x, y);
      g.rotate(Math.atan2(seg.dy, seg.dx));
      g.fillRect(-seg.len / 2, -ROAD.kerbWidth / 2, seg.len + 1, ROAD.kerbWidth);
      g.restore();
    }
  });

  trace(0);
  g.strokeStyle = 'rgba(232,228,216,0.5)';
  g.lineWidth = 3;
  g.setLineDash([26, 30]);
  g.stroke();
  g.setLineDash([]);

  // The start/finish line: a chequered band across the road at distance zero.
  const start = track.pointAt(0, 0);
  g.save();
  g.translate(start.x, start.y);
  g.rotate(start.angle);
  const cols = 4;
  const rows = 10;
  const cellW = 9;
  const cellH = (ROAD.halfWidth * 2) / rows;
  for (let c = 0; c < cols; c += 1) {
    for (let r = 0; r < rows; r += 1) {
      g.fillStyle = (c + r) % 2 === 0 ? '#15181d' : '#f4f1e8';
      g.fillRect(-cols * cellW / 2 + c * cellW, -ROAD.halfWidth + r * cellH, cellW, cellH);
    }
  }
  g.restore();

  // Grandstand and pit building beside the line, trees scattered clear of the road.
  const stand = track.pointAt(60, ROAD.halfWidth + 90);
  g.save();
  g.translate(stand.x, stand.y);
  g.rotate(stand.angle);
  g.fillStyle = '#274b73';
  g.fillRect(-150, -34, 300, 68);
  g.fillStyle = '#e8e4d8';
  for (let i = 0; i < 24; i += 1) g.fillRect(-144 + i * 12, -26 + (i % 3) * 16, 7, 7);
  g.fillStyle = '#ffd34d';
  g.fillRect(-150, -44, 300, 10);
  g.restore();

  for (let i = 0; i < 90; i += 1) {
    const x = random() * width;
    const y = random() * height;
    const lakeDist = ((x - lake.x) / lake.rx) ** 2 + ((y - lake.y) / lake.ry) ** 2;
    if (lakeDist < 1.3) continue;
    if (track.locate(x, y, 0).distance < ROAD.halfWidth + 46) continue;
    const r = 12 + random() * 16;
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.beginPath();
    g.arc(x + 5, y + 7, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = random() > 0.5 ? '#2f6e2a' : '#3a7d33';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.14)';
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.3, r * 0.45, 0, Math.PI * 2);
    g.fill();
  }
  return layer;
}

function drawCarBody(g, car) {
  const shape = car.model.shape;
  g.fillStyle = 'rgba(0,0,0,0.28)';
  g.beginPath();
  g.ellipse(3, 5, 21, 12, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#14171c';
  const wheel = (x, y, w, h) => g.fillRect(x - w / 2, y - h / 2, w, h);
  if (shape === 'f1') {
    wheel(13, -11, 9, 5); wheel(13, 11, 9, 5); wheel(-13, -11, 9, 5); wheel(-13, 11, 9, 5);
    g.fillStyle = car.colour;
    g.fillRect(14, -13, 6, 26);
    g.beginPath();
    g.moveTo(20, 0); g.lineTo(6, -5); g.lineTo(-16, -6); g.lineTo(-18, 6); g.lineTo(6, 5);
    g.closePath();
    g.fill();
    g.fillRect(-20, -11, 4, 22);
    g.fillStyle = '#10131a';
    g.fillRect(-4, -3.5, 9, 7);
  } else if (shape === 'stock') {
    wheel(12, -10, 9, 5); wheel(12, 10, 9, 5); wheel(-12, -10, 9, 5); wheel(-12, 10, 9, 5);
    g.fillStyle = car.colour;
    g.fillRect(-19, -10, 38, 20);
    g.fillStyle = 'rgba(255,255,255,0.85)';
    g.fillRect(-19, -3, 38, 6);
    g.fillStyle = '#10131a';
    g.fillRect(-8, -7, 13, 14);
    g.fillStyle = '#14171c';
    g.fillRect(-22, -12, 5, 24);
  } else {
    wheel(12, -10, 9, 5); wheel(12, 10, 9, 5); wheel(-12, -10, 9, 5); wheel(-12, 10, 9, 5);
    g.fillStyle = car.colour;
    g.beginPath();
    g.moveTo(20, 0); g.lineTo(10, -8); g.lineTo(-14, -9); g.lineTo(-19, -5); g.lineTo(-19, 5); g.lineTo(-14, 9); g.lineTo(10, 8);
    g.closePath();
    g.fill();
    g.fillStyle = '#10131a';
    g.beginPath();
    g.ellipse(-2, 0, 8, 5.5, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#14171c';
    g.fillRect(-21, -10, 4, 20);
  }
  if (car.isPlayer) {
    g.strokeStyle = '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    g.arc(0, 0, 26, 0, Math.PI * 2);
    g.stroke();
  }
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const layers = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * ratio);
    canvas.height = Math.round(window.innerHeight * ratio);
    view.scale = Math.min(canvas.width / VIEW.width, canvas.height / VIEW.height);
    view.x = (canvas.width - VIEW.width * view.scale) / 2;
    view.y = (canvas.height - VIEW.height * view.scale) / 2;
  }

  function layerFor(track) {
    if (!layers.has(track.definition.id)) layers.set(track.definition.id, paintCircuit(track));
    return layers.get(track.definition.id);
  }

  function text(value, x, y, size, color, align = 'left', weight = '600') {
    context.font = `${weight} ${size}px ${FONT}`;
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'top';
    context.fillText(value, x, y);
  }

  function panel(x, y, w, h) {
    context.fillStyle = PALETTE.panel;
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.beginPath();
    context.roundRect(x, y, w, h, 12);
    context.fill();
    context.stroke();
  }

  function drawWorld(world, camera) {
    const track = world.track;
    context.save();
    context.translate(VIEW.width / 2, VIEW.height / 2);
    context.scale(camera.zoom, camera.zoom);
    context.translate(-camera.x, -camera.y);
    context.drawImage(layerFor(track), 0, 0);
    context.strokeStyle = 'rgba(12,12,14,0.5)';
    context.lineWidth = 5;
    context.beginPath();
    for (const mark of world.skids) {
      context.moveTo(mark.x - Math.cos(mark.angle) * 5, mark.y - Math.sin(mark.angle) * 5);
      context.lineTo(mark.x + Math.cos(mark.angle) * 5, mark.y + Math.sin(mark.angle) * 5);
    }
    context.stroke();
    for (const car of world.cars) {
      context.save();
      context.translate(car.x, car.y);
      context.rotate(car.angle);
      context.scale(1.18, 1.18);
      drawCarBody(context, car);
      context.restore();
    }
    for (const particle of world.particles) {
      if (!particle.active) continue;
      const share = particle.life / particle.maxLife;
      context.fillStyle = particle.kind === 'smoke'
        ? `rgba(230,230,230,${0.35 * share})`
        : `rgba(150,120,70,${0.4 * share})`;
      context.beginPath();
      context.arc(particle.x, particle.y, 6 + (1 - share) * 12, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawMinimap(world) {
    const track = world.track;
    const box = { x: 18, y: VIEW.height - 168, w: 230, h: 150 };
    panel(box.x, box.y, box.w, box.h);
    const sx = (box.w - 24) / track.world.width;
    const sy = (box.h - 24) / track.world.height;
    const s = Math.min(sx, sy);
    const ox = box.x + (box.w - track.world.width * s) / 2;
    const oy = box.y + (box.h - track.world.height * s) / 2;
    context.strokeStyle = PALETTE.line;
    context.lineWidth = 3;
    context.beginPath();
    track.segments.forEach((seg, i) => {
      if (i === 0) context.moveTo(ox + seg.x * s, oy + seg.y * s);
      else context.lineTo(ox + seg.x * s, oy + seg.y * s);
    });
    context.closePath();
    context.stroke();
    for (const car of world.cars) {
      context.fillStyle = car.colour;
      context.beginPath();
      context.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 4.5 : 3.2, 0, Math.PI * 2);
      context.fill();
      if (car.isPlayer) {
        context.strokeStyle = '#fff';
        context.lineWidth = 1.6;
        context.stroke();
      }
    }
  }

  function drawHud(world) {
    const player = world.player;
    const state = world.state;
    panel(18, 16, 196, 86);
    text(`POS ${world.positionOf(player)}/${world.fieldSize}`, 34, 28, 30, PALETTE.text, 'left', '800');
    text(`LAP ${Math.min(player.lap, RACE_LAPS)}/${RACE_LAPS}`, 34, 66, 20, PALETTE.accent, 'left', '700');

    panel(VIEW.width - 232, 16, 214, 104);
    text(`TIME ${formatTime(state.time)}`, VIEW.width - 214, 26, 19, PALETTE.text);
    text(`LAP  ${formatTime(state.time - player.lapStart)}`, VIEW.width - 214, 54, 19, PALETTE.muted);
    text(`BEST ${formatTime(player.bestLap)}`, VIEW.width - 214, 82, 19, PALETTE.muted);

    const kmh = Math.round(Math.abs(player.speed) / SPEEDO.maxUnits * SPEEDO.maxKmh);
    panel(VIEW.width - 232, VIEW.height - 128, 214, 110);
    text(`${kmh}`, VIEW.width - 96, VIEW.height - 118, 56, PALETTE.text, 'right', '800');
    text('km/h', VIEW.width - 88, VIEW.height - 80, 18, PALETTE.muted, 'left');
    if (player.drifting) text('DRIFT', VIEW.width - 214, VIEW.height - 48, 18, PALETTE.accent, 'left', '800');
    else if (player.onGrass) text('OFF TRACK', VIEW.width - 214, VIEW.height - 48, 18, PALETTE.red, 'left', '800');
    else text(player.speed < -4 ? 'REVERSE' : '', VIEW.width - 214, VIEW.height - 48, 18, PALETTE.muted, 'left', '700');

    drawMinimap(world);

    if (state.phase === 'countdown') {
      const lit = COUNTDOWN.lights - Math.ceil(state.countdown / COUNTDOWN.lightSeconds);
      for (let i = 0; i < COUNTDOWN.lights; i += 1) {
        context.fillStyle = i < lit ? PALETTE.red : 'rgba(255,255,255,0.18)';
        context.beginPath();
        context.arc(VIEW.width / 2 - 70 + i * 70, 92, 26, 0, Math.PI * 2);
        context.fill();
      }
    }
    if (state.messageTime > 0 && state.message) {
      text(state.message, VIEW.width / 2, 150, 54, state.message === 'GO!' ? PALETTE.green : PALETTE.accent, 'center', '800');
    }
  }

  function statBar(label, share, x, y) {
    text(label, x, y, 15, PALETTE.muted);
    context.fillStyle = 'rgba(255,255,255,0.14)';
    context.fillRect(x + 74, y + 3, 120, 10);
    context.fillStyle = PALETTE.accent;
    context.fillRect(x + 74, y + 3, 120 * Math.min(1, share), 10);
  }

  function drawTitle(world, meta) {
    const track = world.track;
    const layer = layerFor(track);
    const s = Math.max(VIEW.width / track.world.width, VIEW.height / track.world.height);
    context.drawImage(layer, (VIEW.width - track.world.width * s) / 2, (VIEW.height - track.world.height * s) / 2, track.world.width * s, track.world.height * s);
    context.fillStyle = 'rgba(8,14,22,0.55)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(290, 96, 700, 528);
    text('AURORA GRAND PRIX', VIEW.width / 2, 126, 52, PALETTE.text, 'center', '800');
    text('Three laps. Eight cars. Brake late, or watch them go.', VIEW.width / 2, 192, 19, PALETTE.muted, 'center');
    text(`TRACK  ${track.definition.name}`, VIEW.width / 2, 238, 26, PALETTE.accent, 'center', '800');
    text(track.definition.tagline, VIEW.width / 2, 272, 17, PALETTE.muted, 'center');
    const model = CAR_MODELS[meta.modelIndex];
    text(`CAR  ${model.name}`, VIEW.width / 2, 318, 26, PALETTE.accent, 'center', '800');
    text(model.blurb, VIEW.width / 2, 352, 17, PALETTE.muted, 'center');
    statBar('Speed', model.topSpeed / 360, 520, 392);
    statBar('Accel', model.accel / 1.2, 520, 420);
    statBar('Grip', model.grip / 1.25, 520, 448);
    text('T  change track        C  change car', VIEW.width / 2, 492, 18, PALETTE.text, 'center');
    text('Drive: arrows or WASD · Space handbrake · P pause · R restart', VIEW.width / 2, 524, 17, PALETTE.muted, 'center');
    text('Press Enter to race', VIEW.width / 2, 564, 26, PALETTE.green, 'center', '800');
    if (meta.best > 0) text(`Best lap ${formatTime(meta.best)}`, VIEW.width / 2, 600, 16, PALETTE.muted, 'center');
  }

  function drawResults(world) {
    drawWorld(world, cameraFor(world));
    context.fillStyle = 'rgba(8,14,22,0.5)';
    context.fillRect(0, 0, VIEW.width, VIEW.height);
    panel(330, 92, 620, 520);
    const playerPlace = world.state.results.find((row) => row.isPlayer);
    text(playerPlace && playerPlace.place === 1 ? 'YOU WIN!' : 'RACE RESULT', VIEW.width / 2, 122, 44, PALETTE.text, 'center', '800');
    world.state.results.forEach((row, i) => {
      const y = 196 + i * 40;
      if (row.isPlayer) {
        context.fillStyle = 'rgba(255,211,77,0.16)';
        context.fillRect(356, y - 4, 568, 34);
      }
      context.fillStyle = row.colour;
      context.fillRect(366, y + 6, 18, 12);
      text(`${row.place}. ${row.name}`, 396, y, 20, PALETTE.text, 'left', row.isPlayer ? '800' : '600');
      text(row.model, 560, y + 2, 16, PALETTE.muted);
      text(row.gap === null ? 'DNF' : row.gap === 0 ? formatTime(world.state.time) : `+${row.gap.toFixed(1)}s`, 770, y, 19, PALETTE.text, 'right');
      text(`best ${formatTime(row.bestLap)}`, 900, y + 2, 15, PALETTE.muted, 'right');
    });
    text('R  race again        Enter  title screen', VIEW.width / 2, 548, 20, PALETTE.green, 'center', '700');
  }

  function cameraFor(world) {
    const player = world.player;
    const zoom = 1.02 - Math.min(0.14, Math.abs(player.speed) / SPEEDO.maxUnits * 0.14);
    const halfW = VIEW.width / 2 / zoom;
    const halfH = VIEW.height / 2 / zoom;
    const clampAxis = (value, half, size) => (size <= half * 2 ? size / 2 : Math.min(size - half, Math.max(half, value)));
    return {
      x: clampAxis(player.x + player.vx * 0.32, halfW, world.track.world.width),
      y: clampAxis(player.y + player.vy * 0.32, halfH, world.track.world.height),
      zoom,
    };
  }

  function draw(world, screen, meta) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#0c1420';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    if (screen === SCREEN_TITLE) {
      drawTitle(world, meta);
      return;
    }
    if (screen === SCREEN_RESULTS) {
      drawResults(world);
      return;
    }
    drawWorld(world, cameraFor(world));
    drawHud(world);
    if (screen === SCREEN_PAUSED) {
      context.fillStyle = 'rgba(8,14,22,0.45)';
      context.fillRect(0, 0, VIEW.width, VIEW.height);
      panel(490, 280, 300, 150);
      text('PAUSED', VIEW.width / 2, 312, 40, PALETTE.text, 'center', '800');
      text('P to resume', VIEW.width / 2, 372, 19, PALETTE.muted, 'center');
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
