// EMBERLINE GP — screenshot scenes. `?shot=<name>&seed=<n>` puts the game
// into a fixed, deterministic state so the screenshots are real renders of
// the game's own code, taken in a browser.
import { PHASE, setupRace } from './race.js';
import { CARS, RIVAL_DEFS } from './config.js';
import { trackLength, pointAhead, nearestSample } from './track.js';
import { stepCar, collideCars } from './car.js';
import { driveAi } from './ai.js';

/**
 * Enter a scene. Returns true when the query names one. `nowMs` is the
 * fake race clock the scene starts from; the scene then plays itself
 * forward so cars are mid-corner, not parked on the grid.
 */
export function applyShot(race, params, nowMs) {
  const shot = params.get('shot');
  if (!shot) return false;
  const seed = Number(params.get('seed') || '1');

  if (shot === 'title') {
    setupRace(race, CARS, RIVAL_DEFS, 0);
    race.phase = PHASE.TITLE;
    return true;
  }
  if (shot === 'select') {
    setupRace(race, CARS, RIVAL_DEFS, 1);
    race.phase = PHASE.SELECT;
    race.carIndex = 1;
    return true;
  }
  if (shot === 'race') {
    setupRace(race, CARS, RIVAL_DEFS, seed % 3);
    race.phase = PHASE.RACING;
    // Fast-forward to the middle of lap 2 so the HUD reads LAP 2/3 with
    // the field spread out and the player at speed on a straight.
    const elapsed = fastForward(race, 1.5, 1800, nowMs);
    setShotClock(race, nowMs, elapsed, 1.5);
    race.player.lap = 2;
    race.message = 'LAP 2/3';
    race.messageUntil = nowMs + 60000;
    return true;
  }
  if (shot === 'finish') {
    setupRace(race, CARS, RIVAL_DEFS, 2);
    race.phase = PHASE.RACING;
    // Fast-forward most of the race, then place the player just before
    // the checkered line on the final lap, rivals close behind.
    const elapsed = fastForward(race, 2.9, 3400, nowMs);
    setShotClock(race, nowMs, elapsed, 2.9);
    const p = race.player;
    const spot = pointAhead(0, trackLength - 220);
    p.x = spot.x; p.y = spot.y; p.angle = spot.angle;
    p.vx = Math.cos(spot.angle) * 560;
    p.vy = Math.sin(spot.angle) * 560;
    p.speed = 560;
    p.sample = nearestSample(p.x, p.y, 0);
    p.lap = 3;
    p.totalProgress = 2 * trackLength + (trackLength - 220);
    p.dist = trackLength - 220;
    race.message = 'FINAL LAP';
    race.messageUntil = nowMs + 60000;
    return true;
  }
  return false;
}

// The frozen HUD clock: race time and lap times derived from the simulated
// driving, so the screenshot reads like a real mid-race moment.
function setShotClock(race, nowMs, elapsedMs, lapsDone) {
  const lapMs = Math.round(elapsedMs / Math.max(1, lapsDone));
  race.raceMs = elapsedMs + 1000;
  race.raceStartMs = nowMs - race.raceMs;
  race.player.bestLapMs = Math.round(lapMs * 0.97);
  race.player.lastLapMs = lapMs;
  race.player.lapStartMs = nowMs - (elapsedMs - lapMs * Math.floor(lapsDone));
}

// Drive every car forward until the player's total progress reaches
// `targetLaps` laps (or `maxSteps` runs out). No messages, no lap chimes.
// Returns the simulated milliseconds.
function fastForward(race, targetLaps, maxSteps, nowMs) {
  const dt = 1 / 60;
  const player = race.player;
  let steps = 0;
  for (let i = 0; i < maxSteps; i++) {
    steps = i + 1;
    const t = nowMs - 1000 + i * dt * 1000;
    const ai = driveAi(player, 0, 1, 0, dt);
    stepCar(player, { ...ai, throttle: 1 }, dt, t);
    for (const car of race.cars) {
      if (car.isPlayer) continue;
      const gap = player.totalProgress - car.totalProgress;
      stepCar(car, driveAi(car, car.lane, car.skill, gap, dt), dt, t);
    }
    for (let i2 = 0; i2 < race.cars.length; i2++) {
      for (let j = i2 + 1; j < race.cars.length; j++) collideCars(race.cars[i2], race.cars[j]);
    }
    const ranked = [...race.cars].sort((a, b) => b.totalProgress - a.totalProgress);
    ranked.forEach((car, k) => { car.pos = k + 1; });
    for (const c of race.cars) {
      const lapDone = Math.floor(c.totalProgress / trackLength);
      if (lapDone >= c.lap && c.totalProgress > trackLength * 0.5) c.lap = lapDone + 1;
    }
    if (player.totalProgress / trackLength >= targetLaps) break;
  }
  return steps * dt * 1000;
}
