// EMBERLINE GP — everything drawn: the circuit and its scenery, the cars,
// the HUD (lap, position, speed, timer), the minimap, and the menus.
// All art is vector shapes on canvas; no image files.
import { TRACK, RACE, CARS } from './config.js';
import { samples, trackLength } from './track.js';
import { PHASE, fmtTime } from './race.js';

// Deterministic scenery, grown once from a fixed seed.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rng = mulberry32(20261203);
const TREES = [];
const BUSHES = [];
for (let i = 0; i < 260; i++) {
  const x = rng() * 3200;
  const y = rng() * 2100;
  // Keep trees off the asphalt: nearest sample must be far away.
  let near = Infinity;
  for (let s = 0; s < samples.length; s += 6) {
    const dx = samples[s].x - x;
    const dy = samples[s].y - y;
    const d = dx * dx + dy * dy;
    if (d < near) near = d;
  }
  if (near < (TRACK.halfWidth + 130) * (TRACK.halfWidth + 130)) continue;
  if (rng() < 0.72) TREES.push({ x, y, r: 13 + rng() * 15, shade: rng() });
  else BUSHES.push({ x, y, r: 8 + rng() * 10 });
}

function drawTrack(ctx) {
  // Grass.
  ctx.fillStyle = '#2c6b34';
  ctx.fillRect(-60, -60, 3320, 2220);
  // Mown patches for texture.
  ctx.fillStyle = '#2a6531';
  for (let i = 0; i < 26; i++) {
    const x = ((i * 977) % 3000) + 80;
    const y = ((i * 571) % 1900) + 80;
    ctx.beginPath();
    ctx.ellipse(x, y, 190 + (i % 5) * 40, 120 + (i % 3) * 36, (i % 7) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Runoff shoulder.
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  samples.forEach((s, i) => { if (i === 0) ctx.moveTo(s.x, s.y); else ctx.lineTo(s.x, s.y); });
  ctx.closePath();
  ctx.strokeStyle = '#8a7a5c';
  ctx.lineWidth = (TRACK.halfWidth + TRACK.shoulder) * 2;
  ctx.stroke();
  // Asphalt.
  ctx.strokeStyle = '#3a3f46';
  ctx.lineWidth = TRACK.halfWidth * 2;
  ctx.stroke();
  // Centre dashes.
  ctx.setLineDash([34, 44]);
  ctx.strokeStyle = 'rgba(240,240,220,0.55)';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.setLineDash([]);
  // Edge lines.
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  samples.forEach((s, i) => {
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const x = s.x + nx * (TRACK.halfWidth - 4);
    const y = s.y + ny * (TRACK.halfWidth - 4);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  ctx.beginPath();
  samples.forEach((s, i) => {
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const x = s.x - nx * (TRACK.halfWidth - 4);
    const y = s.y - ny * (TRACK.halfWidth - 4);
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  });
  ctx.closePath();
  ctx.stroke();
  // Red-white curbs on the outside of the corners: short dashes along the edge.
  for (let i = 0; i < samples.length; i += 4) {
    const s = samples[i];
    const a = samples[(i + 3) % samples.length].angle;
    const turn = Math.abs(((a - s.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (turn < 0.02) continue;
    const nx = -Math.sin(s.angle);
    const ny = Math.cos(s.angle);
    const side = ((a - s.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI > 0 ? 1 : -1;
    ctx.fillStyle = (Math.floor(i / 4) % 2 === 0) ? '#e23b3b' : '#f2f2f2';
    ctx.save();
    ctx.translate(s.x + nx * side * (TRACK.halfWidth + 6), s.y + ny * side * (TRACK.halfWidth + 6));
    ctx.rotate(s.angle);
    ctx.fillRect(-7, -7, 14, 14);
    ctx.restore();
  }
  // Start/finish: checkered line across the asphalt at sample 0.
  const s0 = samples[0];
  ctx.save();
  ctx.translate(s0.x, s0.y);
  ctx.rotate(s0.angle + Math.PI / 2);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 12; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#111111' : '#f5f5f5';
      ctx.fillRect(-TRACK.halfWidth + c * (TRACK.halfWidth * 2 / 12), -9 + r * 9, TRACK.halfWidth * 2 / 12, 9);
    }
  }
  ctx.restore();
  // Grandstand beside the main straight + a tyre stack at the hairpin.
  ctx.save();
  ctx.translate(s0.x - Math.sin(s0.angle) * -160, s0.y + Math.cos(s0.angle) * -160);
  ctx.rotate(s0.angle);
  ctx.fillStyle = '#5d6b7a';
  ctx.fillRect(-130, -26, 260, 52);
  ctx.fillStyle = '#7d8ea3';
  for (let i = 0; i < 5; i++) ctx.fillRect(-120 + i * 52, -20, 44, 40);
  ctx.fillStyle = '#ffd23d';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('EMBERLINE', 0, 6);
  ctx.restore();
}

function drawBoostPads(ctx, race, nowMs) {
  for (const pad of race.boostPads) {
    const lit = pad.litUntil > nowMs;
    ctx.save();
    ctx.translate(pad.x, pad.y);
    ctx.rotate(pad.angle);
    ctx.fillStyle = lit ? '#ffe14d' : '#2fd4ff';
    ctx.globalAlpha = lit ? 0.95 : 0.75;
    ctx.fillRect(-46, -58, 92, 116);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#062a33';
    ctx.beginPath();
    ctx.moveTo(-18, -34); ctx.lineTo(18, 0); ctx.lineTo(-18, 34);
    ctx.lineTo(-18, 14); ctx.lineTo(2, 0); ctx.lineTo(-18, -14);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSkids(ctx, race) {
  ctx.fillStyle = 'rgba(20,20,20,0.35)';
  for (const m of race.skidMarks) {
    ctx.save();
    ctx.globalAlpha = m.life * 0.4;
    ctx.translate(m.x, m.y);
    ctx.rotate(m.angle);
    ctx.fillRect(-14, -8, 28, 3);
    ctx.fillRect(-14, 5, 28, 3);
    ctx.restore();
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(3, 4, 24, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body: a low wedge with a nose, readable at a glance.
  ctx.fillStyle = car.def.dark;
  ctx.beginPath();
  ctx.moveTo(24, 0); ctx.lineTo(14, -11); ctx.lineTo(-20, -12);
  ctx.lineTo(-24, -6); ctx.lineTo(-24, 6); ctx.lineTo(-20, 12);
  ctx.lineTo(14, 11); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = car.def.color;
  ctx.beginPath();
  ctx.moveTo(22, 0); ctx.lineTo(13, -9); ctx.lineTo(-18, -10);
  ctx.lineTo(-21, -5); ctx.lineTo(-21, 5); ctx.lineTo(-18, 10);
  ctx.lineTo(13, 9); ctx.closePath();
  ctx.fill();
  // Cabin + windshield.
  ctx.fillStyle = '#18242e';
  ctx.beginPath();
  ctx.moveTo(8, -7); ctx.lineTo(-6, -8); ctx.lineTo(-10, -5);
  ctx.lineTo(-10, 5); ctx.lineTo(-6, 8); ctx.lineTo(8, 7);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(160,220,255,0.85)';
  ctx.fillRect(4, -6, 5, 12);
  // Racing stripe + number roundel.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(-16, -2, 26, 4);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.font = 'bold 9px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.pos || 1), -2, 0.5);
  // Wheels.
  ctx.fillStyle = '#0c0c0c';
  ctx.fillRect(12, -13, 9, 5);
  ctx.fillRect(12, 8, 9, 5);
  ctx.fillRect(-15, -13, 9, 5);
  ctx.fillRect(-15, 8, 9, 5);
  ctx.restore();
  // Drift smoke.
  if (car.skid > 0.3) {
    ctx.fillStyle = `rgba(235,235,235,${0.25 + car.skid * 0.3})`;
    ctx.beginPath();
    ctx.arc(car.x - Math.cos(car.angle) * 22, car.y - Math.sin(car.angle) * 22, 8 + car.skid * 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawTrees(ctx) {
  for (const b of BUSHES) {
    ctx.fillStyle = '#3f7d3a';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const t of TREES) {
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(t.x + 5, t.y + 6, t.r, t.r * 0.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = t.shade < 0.5 ? '#2f7a2e' : '#37913a';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4caf4a';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(10,16,12,0.72)';
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function button(ctx, input, id, x, y, w, h, label, font = 'bold 22px sans-serif') {
  const hov = input.state.mouseX >= x && input.state.mouseX <= x + w &&
    input.state.mouseY >= y && input.state.mouseY <= y + h;
  ctx.fillStyle = hov ? '#ffd23d' : '#ffcf3d';
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  input.region(id, x, y, w, h);
}

function drawHud(ctx, race, nowMs, w, h) {
  const p = race.player;
  const kmh = Math.round(Math.abs(p.speed) * RACE.kmhFactor);
  ctx.textBaseline = 'alphabetic';
  // Top-left: lap + position.
  panel(ctx, 16, 14, 250, 92);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(`LAP ${Math.min(p.lap, RACE.laps)}/${RACE.laps}`, 30, 50);
  ctx.font = 'bold 22px sans-serif';
  ctx.fillStyle = '#ffd23d';
  ctx.fillText(`P${p.pos} / 6`, 30, 82);
  ctx.fillStyle = '#9fd6a8';
  ctx.font = '16px sans-serif';
  ctx.fillText(p.def.name, 130, 82);
  // Top-right: race timer + best lap.
  panel(ctx, w - 266, 14, 250, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 26px sans-serif';
  ctx.fillText(fmtTime(race.phase === 'racing' || race.phase === 'finished' ? race.raceMs : 0), w - 30, 48);
  ctx.fillStyle = '#9fd6a8';
  ctx.font = '15px sans-serif';
  ctx.fillText(`BEST ${fmtTime(p.bestLapMs)}`, w - 30, 74);
  ctx.fillText(`LAST ${fmtTime(p.lastLapMs)}`, w - 30, 94);
  // Bottom-right: big speed readout.
  panel(ctx, w - 216, h - 108, 200, 92);
  ctx.textAlign = 'right';
  ctx.fillStyle = p.boostUntil > nowMs ? '#ffe14d' : '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(String(kmh), w - 76, h - 40);
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#9fd6a8';
  ctx.fillText('km/h', w - 30, h - 40);
  // Bottom-left: minimap.
  drawMinimap(ctx, race, 16, h - 158, 210, 142);
  // Centre message.
  if (race.message && nowMs < race.messageUntil) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 44px sans-serif';
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillText(race.message, w / 2 + 3, 178);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(race.message, w / 2, 175);
  }
  if (p.wrongWay && race.phase === 'racing') {
    ctx.textAlign = 'center';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillStyle = '#ff4d4d';
    ctx.fillText('⚠ WRONG WAY', w / 2, 220);
  }
  // Countdown lights.
  if (race.phase === 'countdown') {
    const left = Math.max(0, Math.ceil((race.raceStartMs - nowMs) / 1000));
    ctx.textAlign = 'center';
    for (let i = 0; i < 3; i++) {
      const on = left <= 3 - i;
      ctx.fillStyle = on ? '#ff3b30' : 'rgba(255,255,255,0.25)';
      ctx.beginPath();
      ctx.arc(w / 2 - 70 + i * 70, 130, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(left > 0 ? String(left) : 'GO!', w / 2, 210);
  }
}

function drawMinimap(ctx, race, x, y, w, h) {
  panel(ctx, x, y, w, h);
  const sx = (w - 24) / 3200;
  const sy = (h - 24) / 2100;
  const s = Math.min(sx, sy);
  const ox = x + 12 + (w - 24 - 3200 * s) / 2;
  const oy = y + 12 + (h - 24 - 2100 * s) / 2;
  ctx.strokeStyle = '#e8e8e8';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  samples.forEach((pt, i) => {
    const px = ox + pt.x * s;
    const py = oy + pt.y * s;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = car.isPlayer ? '#ffffff' : car.def.color;
    ctx.beginPath();
    ctx.arc(ox + car.x * s, oy + car.y * s, car.isPlayer ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#111111';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

function drawTitle(ctx, input, w, h, race) {
  ctx.fillStyle = 'rgba(8,14,10,0.55)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23d';
  ctx.font = 'bold 74px sans-serif';
  ctx.fillText('EMBERLINE GP', w / 2, 170);
  ctx.fillStyle = '#ffffff';
  ctx.font = '28px sans-serif';
  ctx.fillText('A top-down circuit racer — 3 laps, 6 cars, one crown.', w / 2, 218);
  ctx.font = '18px sans-serif';
  ctx.fillStyle = '#cfe8d2';
  ctx.fillText('Arrows / WASD to drive · Space to drift · hold mouse to steer · P pause · R restart · M mute', w / 2, 258);
  ctx.fillText('Hit the blue boost pads. Brake early for the hairpin. First across the line wins.', w / 2, 286);
  button(ctx, input, 'start', w / 2 - 150, 330, 300, 62, 'START RACE');
  button(ctx, input, 'select', w / 2 - 150, 404, 300, 62, 'CHOOSE YOUR CAR', 'bold 20px sans-serif');
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '15px sans-serif';
  ctx.fillText('Original game · canvas art · synthesised sound · no network', w / 2, h - 30);
}

function drawSelect(ctx, input, w, h, race) {
  ctx.fillStyle = 'rgba(8,14,10,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 40px sans-serif';
  ctx.fillText('CHOOSE YOUR CAR', w / 2, 110);
  const cw = 300;
  const gap = 36;
  const total = CARS.length * cw + (CARS.length - 1) * gap;
  const x0 = (w - total) / 2;
  CARS.forEach((car, i) => {
    const x = x0 + i * (cw + gap);
    const y = 160;
    const sel = race.carIndex === i;
    ctx.fillStyle = sel ? 'rgba(255,210,61,0.16)' : 'rgba(10,16,12,0.72)';
    roundRect(ctx, x, y, cw, 300, 14);
    ctx.fill();
    ctx.strokeStyle = sel ? '#ffd23d' : 'rgba(255,255,255,0.2)';
    ctx.lineWidth = sel ? 3 : 1;
    ctx.stroke();
    // Car seen from above, big.
    ctx.save();
    ctx.translate(x + cw / 2, y + 92);
    ctx.rotate(-Math.PI / 2);
    ctx.scale(2.6, 2.6);
    ctx.fillStyle = car.dark;
    ctx.beginPath();
    ctx.moveTo(24, 0); ctx.lineTo(14, -11); ctx.lineTo(-20, -12);
    ctx.lineTo(-24, -6); ctx.lineTo(-24, 6); ctx.lineTo(-20, 12);
    ctx.lineTo(14, 11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.moveTo(22, 0); ctx.lineTo(13, -9); ctx.lineTo(-18, -10);
    ctx.lineTo(-21, -5); ctx.lineTo(-21, 5); ctx.lineTo(-18, 10);
    ctx.lineTo(13, 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#18242e';
    ctx.beginPath();
    ctx.moveTo(8, -7); ctx.lineTo(-6, -8); ctx.lineTo(-10, -5);
    ctx.lineTo(-10, 5); ctx.lineTo(-6, 8); ctx.lineTo(8, 7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(car.name, x + cw / 2, y + 200);
    ctx.fillStyle = '#cfe8d2';
    ctx.font = '15px sans-serif';
    ctx.fillText(`Top ${Math.round(car.topSpeed * RACE.kmhFactor)} km/h · Grip ${car.grip.toFixed(1)}`, x + cw / 2, y + 232);
    ctx.fillText(car.blurb, x + cw / 2, y + 258, cw - 24);
    input.region(`car-${i}`, x, y, cw, 300);
  });
  button(ctx, input, 'race', w / 2 - 150, 500, 300, 62, 'RACE THIS CAR');
  button(ctx, input, 'back', w / 2 - 150, 574, 300, 46, 'BACK', 'bold 18px sans-serif');
}

function drawResults(ctx, input, w, h, race) {
  ctx.fillStyle = 'rgba(8,14,10,0.62)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  const p = race.player;
  ctx.fillStyle = '#ffd23d';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText(p.pos === 1 ? '🏆 YOU WIN!' : `FINISHED P${p.pos}`, w / 2, 120);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px sans-serif';
  ctx.fillText(`Your time ${fmtTime(p.finishMs)} · best lap ${fmtTime(p.bestLapMs)}`, w / 2, 158);
  panel(ctx, w / 2 - 330, 190, 660, 300);
  ctx.font = 'bold 19px sans-serif';
  ctx.textAlign = 'left';
  race.results.forEach((row, i) => {
    const y = 230 + i * 40;
    ctx.fillStyle = row.isPlayer ? '#ffd23d' : '#ffffff';
    ctx.fillText(`${row.pos}`, w / 2 - 300, y);
    ctx.fillText(row.name, w / 2 - 250, y);
    ctx.fillStyle = '#cfe8d2';
    ctx.fillText(row.car, w / 2 - 90, y);
    ctx.textAlign = 'right';
    ctx.fillText(row.totalMs ? fmtTime(row.totalMs) : 'DNF', w / 2 + 300, y);
    ctx.textAlign = 'left';
  });
  button(ctx, input, 'again', w / 2 - 320, 520, 300, 58, 'RACE AGAIN');
  button(ctx, input, 'menu', w / 2 + 20, 520, 300, 58, 'MAIN MENU');
}

function drawPaused(ctx, input, w, h) {
  ctx.fillStyle = 'rgba(8,14,10,0.6)';
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px sans-serif';
  ctx.fillText('PAUSED', w / 2, 300);
  ctx.font = '20px sans-serif';
  ctx.fillStyle = '#cfe8d2';
  ctx.fillText('P to resume · R to restart · M to mute', w / 2, 348);
  button(ctx, input, 'resume', w / 2 - 150, 390, 300, 58, 'RESUME');
}

/** Camera: follow the player, zoomed to show the road ahead. */
export function cameraFor(player, w, h) {
  const zoom = 0.62;
  const lookX = player.x + Math.cos(player.angle) * 130;
  const lookY = player.y + Math.sin(player.angle) * 130;
  return {
    zoom,
    ox: w / 2 - lookX * zoom,
    oy: h / 2 - lookY * zoom,
  };
}

/** Draw one frame. `w`, `h` are the canvas CSS size. */
export function draw(ctx, race, input, nowMs, w, h) {
  const player = race.player;
  // Grass everywhere first, so the camera never shows a black void past
  // the edge of the world.
  ctx.fillStyle = '#2c6b34';
  ctx.fillRect(0, 0, w, h);
  if (!player) {
    ctx.fillStyle = '#0d1a12';
    ctx.fillRect(0, 0, w, h);
    return;
  }
  const cam = cameraFor(player, w, h);
  ctx.save();
  ctx.translate(cam.ox, cam.oy);
  ctx.scale(cam.zoom, cam.zoom);
  drawTrack(ctx);
  drawBoostPads(ctx, race, nowMs);
  drawTrees(ctx);
  drawSkids(ctx, race);
  // Cars furthest back first so overlaps read right.
  const ordered = [...race.cars].sort((a, b) => (a.isPlayer ? 1 : 0) - (b.isPlayer ? 1 : 0));
  for (const car of ordered) drawCar(ctx, car);
  ctx.restore();

  if (race.phase === PHASE.TITLE) drawTitle(ctx, input, w, h, race);
  else if (race.phase === PHASE.SELECT) drawSelect(ctx, input, w, h, race);
  else if (race.phase === PHASE.FINISHED) {
    drawHud(ctx, race, nowMs, w, h);
    drawResults(ctx, input, w, h, race);
  } else {
    drawHud(ctx, race, nowMs, w, h);
    if (race.paused) drawPaused(ctx, input, w, h);
  }
}
