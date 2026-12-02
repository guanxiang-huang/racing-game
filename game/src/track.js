// EMBERLINE GP — the circuit: a closed Catmull-Rom spline through the
// control points, sampled densely so the game can measure lap progress,
// distance from the centreline, and how sharp the road ahead is.
import { TRACK_POINTS, TRACK } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t +
    (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
    (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t +
    (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
    (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

function buildSamples() {
  const pts = TRACK_POINTS;
  const n = pts.length;
  const raw = [];
  const SEGMENTS = 24;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let s = 0; s < SEGMENTS; s++) raw.push(catmullRom(p0, p1, p2, p3, s / SEGMENTS));
  }
  // Resample to exactly even spacing by walking the raw polyline: sample i
  // then sits at distance i * sampleStep, so an index IS a distance.
  const step = TRACK.sampleStep;
  const samples = [];
  let ri = 0;                 // raw segment index
  let segStart = 0;           // distance along raw polyline at raw[ri]
  let segLen = Math.hypot(raw[1][0] - raw[0][0], raw[1][1] - raw[0][1]);
  let total = 0;
  // Total raw length (closed loop).
  for (let i = 0; i < raw.length; i++) {
    const a = raw[i];
    const b = raw[(i + 1) % raw.length];
    total += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  const count = Math.floor(total / step);
  for (let s = 0; s < count; s++) {
    const target = s * step;
    while (segStart + segLen < target && ri < raw.length - 1) {
      segStart += segLen;
      ri++;
      const a = raw[ri];
      const b = raw[(ri + 1) % raw.length];
      segLen = Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    const a = raw[ri];
    const b = raw[(ri + 1) % raw.length];
    const t = segLen === 0 ? 0 : (target - segStart) / segLen;
    samples.push({ x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, d: target, angle: 0 });
  }
  // Cumulative distance + heading per sample (distance is exact by build).
  const length = count * step;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  return { samples, length };
}

const built = buildSamples();
export const samples = built.samples;
export const trackLength = built.length;

/** Index of the sample nearest to (x, y), searching near a hint index. */
export function nearestSample(x, y, hint = 0) {
  const n = samples.length;
  let best = hint;
  let bestD = Infinity;
  // Search a window around the hint (cars move a little per frame), and
  // fall back to a full scan when the hint is stale (e.g. race start).
  const windows = [[hint, 240], [0, n]];
  for (const [start, span] of windows) {
    for (let k = 0; k < span; k++) {
      const i = ((start + k) % n + n) % n;
      const s = samples[i];
      const d = (s.x - x) * (s.x - x) + (s.y - y) * (s.y - y);
      if (d < bestD) { bestD = d; best = i; }
    }
    if (bestD < 400 * 400) break;
  }
  return best;
}

/** Distance along the track (0..length) of sample index i. */
export function sampleDistance(i) {
  return samples[((i % samples.length) + samples.length) % samples.length].d;
}

/** Signed lateral offset from the centreline at sample i (px). */
export function lateralOffset(x, y, i) {
  const s = samples[((i % samples.length) + samples.length) % samples.length];
  const dx = x - s.x;
  const dy = y - s.y;
  const nx = -Math.sin(s.angle);
  const ny = Math.cos(s.angle);
  return dx * nx + dy * ny;
}

/**
 * How sharp the road is ahead: the total heading change over the next
 * `lookahead` px, divided by it — radians turned per px of road. A hairpin
 * turns ~0.007 rad/px, a gentle sweeper ~0.001. AI brakes on this.
 */
export function curvatureAhead(fromDist, lookahead) {
  const n = samples.length;
  const start = Math.floor((fromDist / trackLength) * n) % n;
  const steps = Math.max(2, Math.floor(lookahead / TRACK.sampleStep));
  let prev = samples[start].angle;
  let total = 0;
  for (let k = 1; k <= steps; k++) {
    const a = samples[(start + k) % n].angle;
    let diff = a - prev;
    while (diff > Math.PI) diff -= 2 * Math.PI;
    while (diff < -Math.PI) diff += 2 * Math.PI;
    total += Math.abs(diff);
    prev = a;
  }
  return total / Math.max(1, lookahead);
}

/** A point on the centreline `dist` px ahead of distance `from`, plus heading. */
export function pointAhead(fromDist, ahead) {
  const n = samples.length;
  const d = (((fromDist + ahead) % trackLength) + trackLength) % trackLength;
  const i = Math.floor((d / trackLength) * n) % n;
  return samples[i];
}

/** Start/finish line: sample 0's position and heading. */
export const startSample = samples[0];
