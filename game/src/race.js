// EMBERLINE GP — the race itself: states, laps, boost pads, positions
// and the results table. One race is 3 laps of Emberline Circuit.
import { RACE, BOOST_FRACTIONS, BOOST_MS } from './config.js';
import { makeCar, stepCar, collideCars, gridSpot } from './car.js';
import { driveAi } from './ai.js';
import { samples, trackLength, startSample, pointAhead } from './track.js';

export const PHASE = {
  TITLE: 'title',
  SELECT: 'select',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function makeRace() {
  return {
    phase: PHASE.TITLE,
    carIndex: 0,
    cars: [],
    player: null,
    raceStartMs: 0,
    countdownLeft: 0,
    lastBeep: -1,
    raceMs: 0,
    message: '',
    messageUntil: 0,
    skidMarks: [],        // {x, y, angle, life}
    boostPads: [],        // {x, y, angle, dist, id, litUntil}
    results: [],          // {name, totalMs, bestMs, isPlayer}
    finishOrder: [],
    paused: false,
  };
}

function fmtTime(ms) {
  if (ms == null || !isFinite(ms)) return '--:--.---';
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const mm = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(mm).padStart(3, '0')}`;
}

export { fmtTime };

/** Build the grid: player + rivals on the start straight, facing the track. */
export function setupRace(race, carDefs, rivalDefs, playerIndex) {
  const angle = startSample.angle;
  const cars = [];
  const all = [{ def: carDefs[playerIndex], name: 'You', isPlayer: true, skill: 1 }];
  for (let i = 0; i < rivalDefs.length; i++) {
    all.push({ def: carDefs[i % carDefs.length], name: rivalDefs[i].name, isPlayer: false, skill: rivalDefs[i].skill, color: rivalDefs[i].color, dark: rivalDefs[i].dark });
  }
  // Rival cars wear their own colours, not the base car's.
  all.forEach((entry, slot) => {
    const spot = gridSpot(slot);
    const x = startSample.x - Math.cos(angle) * spot.back - Math.sin(angle) * spot.side;
    const y = startSample.y - Math.sin(angle) * spot.back + Math.cos(angle) * spot.side;
    const def = entry.isPlayer
      ? entry.def
      : { ...entry.def, color: entry.color, dark: entry.dark, topSpeed: entry.def.topSpeed * entry.skill, accel: entry.def.accel * entry.skill };
    const car = makeCar(def, x, y, angle);
    car.name = entry.name;
    car.isPlayer = entry.isPlayer;
    car.skill = entry.skill || 1;
    car.lane = entry.isPlayer ? 0 : [-46, 46, -20, 20, -62][slot - 1] || 0;
    cars.push(car);
  });
  race.cars = cars;
  race.player = cars[0];
  race.boostPads = BOOST_FRACTIONS.map((f, id) => {
    const s = pointAhead(0, f * trackLength);
    return { x: s.x, y: s.y, angle: s.angle, dist: f * trackLength, id, litUntil: 0 };
  });
  race.skidMarks = [];
  race.results = [];
  race.finishOrder = [];
  race.raceMs = 0;
  race.message = '';
  race.paused = false;
}

export function startCountdown(race, nowMs) {
  race.phase = PHASE.COUNTDOWN;
  race.raceStartMs = nowMs + RACE.countdownMs;
  race.countdownLeft = 3;
  race.lastBeep = -1;
}

/** Advance the race one frame. `input` is the player's drive input. */
export function stepRace(race, input, dt, nowMs, audio) {
  if (race.phase === PHASE.COUNTDOWN) {
    const left = Math.ceil((race.raceStartMs - nowMs) / 1000);
    if (left !== race.lastBeep && left >= 0) {
      race.lastBeep = left;
      audio.countBeep(left === 0);
    }
    if (nowMs >= race.raceStartMs) {
      race.phase = PHASE.RACING;
      race.cars.forEach((c) => { c.lapStartMs = nowMs; });
      race.message = 'GO!';
      race.messageUntil = nowMs + 900;
      audio.countBeep(true);
    }
    return;
  }
  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHED) return;
  if (race.paused) return;

  race.raceMs = nowMs - race.raceStartMs;
  const player = race.player;

  // Player input.
  if (race.phase === PHASE.RACING && !player.finished) {
    stepCar(player, input, dt, nowMs);
  } else if (player.finished) {
    stepCar(player, { throttle: 0.35, brake: 0, steer: 0, handbrake: false }, dt, nowMs);
  }

  // Rivals.
  for (const car of race.cars) {
    if (car.isPlayer) continue;
    if (car.finished) {
      stepCar(car, { throttle: 0.3, brake: 0, steer: 0, handbrake: false }, dt, nowMs);
      continue;
    }
    const gap = player.totalProgress - car.totalProgress;
    const ai = driveAi(car, car.lane, car.skill, gap, dt);
    stepCar(car, ai, dt, nowMs);
  }

  // Car-to-car bumps.
  for (let i = 0; i < race.cars.length; i++) {
    for (let j = i + 1; j < race.cars.length; j++) {
      const a = race.cars[i];
      const b = race.cars[j];
      const before = Math.hypot(a.vx - b.vx, a.vy - b.vy);
      collideCars(a, b);
      if (before > 260 && (a.isPlayer || b.isPlayer)) audio.bump();
    }
  }

  // Boost pads.
  for (const car of race.cars) {
    for (const pad of race.boostPads) {
      let d = car.dist - pad.dist;
      if (d < -trackLength / 2) d += trackLength;
      if (d > trackLength / 2) d -= trackLength;
      if (Math.abs(d) < 26 && Math.abs(car.lateral) < 80 && car.boostPadId !== pad.id) {
        car.boostPadId = pad.id;
        car.boostUntil = nowMs + BOOST_MS;
        pad.litUntil = nowMs + 900;
        if (car.isPlayer) { audio.boost(); race.message = 'BOOST!'; race.messageUntil = nowMs + 800; }
      }
    }
    const nearAnyPad = race.boostPads.some((pad) => {
      let d = car.dist - pad.dist;
      if (d < -trackLength / 2) d += trackLength;
      if (d > trackLength / 2) d -= trackLength;
      return Math.abs(d) < 200;
    });
    if (!nearAnyPad) car.boostPadId = -1;
  }

  // Lap counting: crossing the start line after passing halfway.
  for (const car of race.cars) {
    if (car.finished) continue;
    const lapDone = Math.floor(car.totalProgress / trackLength);
    if (lapDone >= car.lap && car.totalProgress > trackLength * 0.5) {
      const lapMs = nowMs - car.lapStartMs;
      car.lastLapMs = lapMs;
      if (!car.bestLapMs || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStartMs = nowMs;
      car.lap = lapDone + 1;
      if (car.isPlayer) {
        if (car.lap > RACE.laps) {
          car.finished = true;
          car.finishMs = race.raceMs;
          race.finishOrder.push(car);
          audio.fanfare();
        } else {
          race.message = `LAP ${car.lap}/${RACE.laps}`;
          race.messageUntil = nowMs + 1200;
          audio.lapChime();
        }
      } else if (car.lap > RACE.laps) {
        car.finished = true;
        car.finishMs = race.raceMs;
        race.finishOrder.push(car);
      }
    }
  }

  // Positions by total progress (finished cars keep their finish order).
  const ranked = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  ranked.forEach((car, i) => { car.pos = i + 1; });

  // Skid marks where cars drift.
  for (const car of race.cars) {
    if (car.skid > 0.25 && Math.hypot(car.vx, car.vy) > 200) {
      race.skidMarks.push({ x: car.x, y: car.y, angle: car.angle, life: 1 });
      if (race.skidMarks.length > 420) race.skidMarks.shift();
    }
  }
  for (const m of race.skidMarks) m.life -= dt * 0.12;
  race.skidMarks = race.skidMarks.filter((m) => m.life > 0);

  // Wrong-way warning.
  if (player.wrongWay && race.phase === PHASE.RACING) {
    race.message = 'WRONG WAY!';
    race.messageUntil = nowMs + 500;
  }

  // Race over when the player and every rival have finished, or the
  // player finished and 20 s passed since.
  const allDone = race.cars.every((c) => c.finished);
  if (player.finished && (allDone || race.raceMs - player.finishMs > 20000)) {
    finishRace(race);
  }
}

function finishRace(race) {
  if (race.phase === PHASE.FINISHED) return;
  race.phase = PHASE.FINISHED;
  const rows = [...race.cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishMs - b.finishMs;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
  race.results = rows.map((car, i) => ({
    pos: i + 1,
    name: car.isPlayer ? 'You' : car.name,
    car: car.def.name,
    totalMs: car.finished ? car.finishMs : null,
    bestMs: car.bestLapMs || null,
    isPlayer: car.isPlayer,
  }));
}

export { trackLength };
