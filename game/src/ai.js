// EMBERLINE GP — rival drivers. Each AI follows the racing line (the
// centreline, offset to its own lane), brakes for the corner ahead, and
// rubber-bands gently so the field stays close for a whole race.
import { pointAhead, curvatureAhead, trackLength } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Drive one rival for a step. `lane` is the rival's lateral offset from the
 * centreline; `skill` scales its corner speed; `gapToPlayer` (px of track
 * distance, positive when the rival is behind) drives the rubber band.
 */
export function driveAi(car, lane, skill, gapToPlayer, dt) {
  const look = 180 + Math.abs(car.speed) * 0.4;
  const target = pointAhead(car.dist, look);
  // Aim slightly inside the target so the line cuts the corner.
  const aimX = target.x - Math.sin(target.angle) * lane;
  const aimY = target.y + Math.cos(target.angle) * lane;
  const wantAngle = Math.atan2(aimY - car.y, aimX - car.x);
  const steer = Math.max(-1, Math.min(1, angleDiff(wantAngle, car.angle) * 2.4));

  // Corner speed: the sharper the road ahead, the slower.
  const curve = curvatureAhead(car.dist, 420);
  let cornerSpeed = 660;
  if (curve > 0.0012) cornerSpeed = 520;
  if (curve > 0.0028) cornerSpeed = 400;
  if (curve > 0.0048) cornerSpeed = 280;
  cornerSpeed *= skill;
  // Rubber band: a rival far behind gets a little extra, one far ahead eases off.
  if (gapToPlayer > 700) cornerSpeed *= 1.07;
  else if (gapToPlayer < -900) cornerSpeed *= 0.94;

  const spd = Math.hypot(car.vx, car.vy);
  const throttle = spd < cornerSpeed ? 1 : 0;
  const brake = spd > cornerSpeed + 40 ? 1 : 0;
  // Don't brake while crawling through the hairpin.
  return { throttle, brake: spd > 120 ? brake : 0, steer, handbrake: false };
}

export { trackLength };
