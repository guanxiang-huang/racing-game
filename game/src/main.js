// EMBERLINE GP — bootstrap and game loop. Owns the canvas, the clock, the
// menu clicks and the keyboard shortcuts; the race, rendering and audio
// live in their own files.
import { CARS, RIVAL_DEFS, RACE } from './config.js';
import { makeRace, setupRace, startCountdown, stepRace, PHASE } from './race.js';
import { makeAudio } from './audio.js';
import { makeInput } from './input.js';
import { draw } from './render.js';
import { applyShot } from './shots.js';
import { trackLength } from './track.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');

const race = makeRace();
const audio = makeAudio();
const input = makeInput(canvas);
const params = new URLSearchParams(window.location.search);
const isShot = params.has('shot');

let w = 0;
let h = 0;
let dpr = 1;

function resize() {
  dpr = Math.min(2, window.devicePixelRatio || 1);
  w = window.innerWidth;
  h = window.innerHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

// The title backdrop: a grid waiting on the start straight.
setupRace(race, CARS, RIVAL_DEFS, 0);
race.phase = PHASE.TITLE;

const shotMode = applyShot(race, params, performance.now());
if (shotMode) {
  // Scenes are stills: freeze the clock so the HUD never flickers.
  race.frozenNow = performance.now();
}

function playerInput() {
  const p = race.player;
  let steer = 0;
  if (input.isDown('arrowleft', 'a')) steer -= 1;
  if (input.isDown('arrowright', 'd')) steer += 1;
  // Mouse steering: hold the left button and point where to go.
  if (steer === 0 && input.state.mouseDown) {
    steer = input.mouseSteer(w / 2, h / 2, p.angle);
  }
  return {
    throttle: input.isDown('arrowup', 'w') ? 1 : 0,
    brake: input.isDown('arrowdown', 's') ? 1 : 0,
    steer,
    handbrake: input.isDown(' '),
  };
}

function handleClicks() {
  const id = input.clickRegion();
  if (!id) return;
  audio.ensure();
  if (id === 'start') {
    setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
    startCountdown(race, performance.now());
  } else if (id === 'select') {
    race.phase = PHASE.SELECT;
  } else if (id === 'back') {
    race.phase = PHASE.TITLE;
  } else if (id === 'race') {
    setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
    startCountdown(race, performance.now());
  } else if (id === 'again') {
    setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
    startCountdown(race, performance.now());
  } else if (id === 'menu') {
    setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
    race.phase = PHASE.TITLE;
  } else if (id === 'resume') {
    race.paused = false;
  } else if (id.startsWith('car-')) {
    race.carIndex = Number(id.slice(4));
  }
}

function handleKeys() {
  if (input.pressed('enter')) {
    if (race.phase === PHASE.TITLE) {
      setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
      startCountdown(race, performance.now());
    } else if (race.phase === PHASE.FINISHED) {
      setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
      startCountdown(race, performance.now());
    }
  }
  if (input.pressed('p')) {
    if (race.phase === PHASE.RACING) race.paused = !race.paused;
  }
  if (input.pressed('r')) {
    if (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN || race.phase === PHASE.FINISHED) {
      setupRace(race, CARS, RIVAL_DEFS, race.carIndex);
      startCountdown(race, performance.now());
    }
  }
  if (input.pressed('m')) audio.setMuted(!audio.isMuted());
  if (input.pressed('escape')) {
    if (race.phase === PHASE.SELECT) race.phase = PHASE.TITLE;
  }
}

// Test hook: lets the headless test read the race state. Not a network
// call, not a cheat — the same object the renderer reads every frame.
window.__emberline = { race, CARS, RACE, trackLength };

let last = performance.now();
let statusText = '';

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const clock = shotMode ? race.frozenNow : now;

  // Clicks test against the regions the previous frame registered.
  handleClicks();
  handleKeys();
  input.clearRegions();

  if (!shotMode) {
    if (race.phase === PHASE.RACING || race.phase === PHASE.COUNTDOWN || race.phase === PHASE.FINISHED) {
      stepRace(race, playerInput(), dt, now, audio);
    }
    // Engine + skid follow the player whenever a race is live.
    const racing = race.phase === PHASE.RACING && !race.paused;
    audio.update(
      Math.abs(race.player.speed) / race.player.def.topSpeed,
      racing ? race.player.skid : 0,
      racing,
    );
  }

  draw(ctx, race, input, clock, w, h);

  const text = race.phase === PHASE.TITLE
    ? 'EMBERLINE GP title screen. Press Enter or click Start Race.'
    : race.phase === PHASE.SELECT
      ? 'Choose your car.'
      : race.phase === PHASE.FINISHED
        ? `Race finished. You placed ${race.player.pos} of 6.`
        : `Lap ${Math.min(race.player.lap, RACE.laps)} of ${RACE.laps}, position ${race.player.pos} of 6, ${Math.round(Math.abs(race.player.speed) * RACE.kmhFactor)} kilometres per hour.`;
  if (text !== statusText) {
    statusText = text;
    status.textContent = text;
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
