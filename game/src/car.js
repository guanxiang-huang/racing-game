// EMBERLINE GP — car physics: arcade handling with a real feel.
// A car has a heading and a velocity vector; steering rotates the heading,
// grip pulls the velocity toward the heading, and drifting lets the tail
// step out. Off the asphalt the car drags and rattles.
import { TRACK, BOOST_MS } from './config.js';
import { nearestSample, sampleDistance, lateralOffset, trackLength } from './track.js';

export function makeCar(def, x, y, angle) {
  return {
    def,
    x, y, angle,
    vx: 0, vy: 0,
    speed: 0,               // forward speed along heading, px/s
    steer: 0,               // smoothed steering input -1..1
    throttle: 0, brake: 0, handbrake: false,
    offTrack: false,
    boostUntil: 0,
    boostPadId: -1,
    sample: 0,              // nearest centreline sample
    dist: 0,                // distance along track
    lateral: 0,
    totalProgress: 0,       // ever-increasing distance (laps included)
    lap: 1,
    lapStartMs: 0,
    lastLapMs: 0, bestLapMs: 0,
    finished: false, finishMs: 0,
    wrongWay: false,
    drift: 0,               // 0..1, how much the tail is out
    skid: 0,                // skid volume / smoke amount this frame
    pos: 0,                 // race position 1..6
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/**
 * One physics step. `input` is {throttle 0..1, brake 0..1, steer -1..1,
 * handbrake bool}. `nowMs` is the race clock. Returns nothing; mutates car.
 */
export function stepCar(car, input, dt, nowMs) {
  const def = car.def;
  const top = car.boostUntil > nowMs ? def.topSpeed * 1.28 : def.topSpeed;

  // Steering: sharper at low speed, gentler flat out; handbrake loosens it.
  const speedFactor = clamp(Math.abs(car.speed) / 260, 0, 1);
  const steerRate = def.steer * (1.5 - 0.5 * speedFactor) * (car.handbrake ? 1.5 : 1);
  const targetSteer = clamp(input.steer, -1, 1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 10);
  const dir = car.speed >= 0 ? 1 : -1;
  car.angle += car.steer * steerRate * dir * Math.min(1, Math.abs(car.speed) / 90) * dt;

  // Forward drive.
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (input.throttle > 0) car.speed += def.accel * input.throttle * dt;
  if (input.brake > 0) car.speed -= (input.brake > 0.5 ? 620 : 260) * input.brake * dt;
  // Rolling drag + braking drag; off-track drags much harder.
  car.speed -= car.speed * (car.offTrack ? 0.9 : 0.22) * dt;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;
  // Reverse is allowed, slowly, for getting out of a spin.
  if (input.brake > 0 && car.speed < 0) car.speed = Math.max(car.speed, -160);
  car.speed = clamp(car.speed, -170, top);

  // Velocity: mostly along the heading, but the tail can step out.
  const grip = car.handbrake ? def.grip * 0.45 : def.grip;
  const fwdSpeed = car.vx * fx + car.vy * fy;
  const latX = car.vx - fwdSpeed * fx;
  const latY = car.vy - fwdSpeed * fy;
  const keep = Math.exp(-grip * dt);
  car.vx = fwdSpeed * fx + latX * keep;
  car.vy = fwdSpeed * fy + latY * keep;
  // Blend the forward component toward the driven speed.
  const blend = Math.min(1, dt * 6);
  const newFwd = fwdSpeed + (car.speed - fwdSpeed) * blend;
  car.vx += (newFwd - fwdSpeed) * fx;
  car.vy += (newFwd - fwdSpeed) * fy;

  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Drift amount: sideways velocity share while moving fast.
  const spd = Math.hypot(car.vx, car.vy);
  const latSpeed = Math.abs(car.vx * -fy + car.vy * fx);
  const targetDrift = spd > 220 ? clamp(latSpeed / 260, 0, 1) : 0;
  car.drift += (targetDrift - car.drift) * Math.min(1, dt * 8);
  car.skid = car.drift * clamp(spd / 500, 0, 1);

  // Track position: nearest sample, lateral offset, progress.
  const prevDist = car.dist;
  car.sample = nearestSample(car.x, car.y, car.sample);
  car.dist = sampleDistance(car.sample);
  car.lateral = lateralOffset(car.x, car.y, car.sample);
  car.offTrack = Math.abs(car.lateral) > TRACK.halfWidth + 2;
  // Progress grows only forward along the track (prevents cutting).
  let delta = car.dist - prevDist;
  if (delta < -trackLength / 2) delta += trackLength;
  if (delta > trackLength / 2) delta -= trackLength;
  if (delta > -30) car.totalProgress += Math.max(0, delta);
  car.wrongWay = delta < -2 && spd > 60;
  if (car.offTrack && Math.abs(car.lateral) > TRACK.halfWidth + TRACK.shoulder + 90) {
    // Deep in the grass: scrub speed hard, like a gravel trap.
    car.vx *= Math.max(0, 1 - dt * 2.2);
    car.vy *= Math.max(0, 1 - dt * 2.2);
    car.speed *= Math.max(0, 1 - dt * 2.2);
  }
}

/** Circle-vs-circle bump between two cars: push apart, swap a little speed. */
export function collideCars(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  const min = 34;
  if (d >= min || d === 0) return;
  const nx = dx / d;
  const ny = dy / d;
  const push = (min - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
  if (rel < 0) {
    const j = -rel * 0.55;
    a.vx -= nx * j; a.vy -= ny * j;
    b.vx += nx * j; b.vy += ny * j;
  }
}

/** Place a car on the grid: slot 0 is pole, staggered two per row. */
export function gridSpot(slot) {
  const row = Math.floor(slot / 2);
  const col = slot % 2;
  const back = 52 + row * 62;
  const side = col === 0 ? -42 : 42;
  return { back, side };
}

export { BOOST_MS };
