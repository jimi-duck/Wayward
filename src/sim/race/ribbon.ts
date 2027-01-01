import { nearest, type Track } from './track';

// ── the ribbon: a flat race drawn climbing, banking and twisting ───────────
// The race runs flat (sim/race/world.ts): a racer is somewhere along the lap and somewhere across the lane. The ribbon
// (content/race.ts Lift, laid by track.ts into `Track.y` and `Track.roll`) says where that place is drawn: the lane's
// centre lifted to its height, and "across" turned round the centre line by the lane's roll. So a point is drawn at its
// flat spot plus a lift, and anything standing on the lane is turned by the lane's frame. On a flat track the lift is
// nothing and the frame is the world's, to the last bit, so the flat tracks look as they always did. Only the drawing
// reads this; nothing here feeds back into the race, so bots, items and online play are untouched by it.
// A track must never cross over itself: "where along the lap" has to have one answer for any flat spot.

/** The lane's frame at a place on it, and the lift from its flat spot. */
export interface LaneFrame {
  /** Add to the flat spot (x, 0, z) to get the lifted one. */
  dx: number; dy: number; dz: number;
  /** The lifted lane's way forward, its up (out of the lane's face) and its right: unit vectors. */
  fx: number; fy: number; fz: number;
  ux: number; uy: number; uz: number;
  rx: number; ry: number; rz: number;
  /** The flat lane's way forward there (unit, in the plane). */
  tx: number; tz: number;
  /** The lane's roll there (radians, plus leans right) and the sample looked up. */
  roll: number;
  i: number;
}

export const newFrame = (): LaneFrame => ({ dx: 0, dy: 0, dz: 0, fx: 1, fy: 0, fz: 0, ux: 0, uy: 1, uz: 0, rx: 0, ry: 0, rz: 1, tx: 1, tz: 0, roll: 0, i: 0 });

const wrapI = (i: number, n: number): number => ((i % n) + n) % n;
const wrapA = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

/** How steep the lane climbs at sample i (height per unit along). */
function grade(t: Track, i: number): number {
  const n = t.n;
  return (t.y[wrapI(i + 1, n)]! - t.y[wrapI(i - 1, n)]!) / (2 * t.len / n);
}

/**
 * The frame at `s` samples along the lap (fractional) and `lat` units across the lane (right +): the height, climb,
 * heading and roll eased between the samples either side, so anything moving along is drawn moving smoothly.
 */
export function frameAt(t: Track, s: number, lat: number, out: LaneFrame = newFrame()): LaneFrame {
  const n = t.n, f0 = Math.floor(s), f = s - f0, i0 = wrapI(f0, n), i1 = wrapI(f0 + 1, n);
  let tx = t.tx[i0]! + (t.tx[i1]! - t.tx[i0]!) * f, tz = t.tz[i0]! + (t.tz[i1]! - t.tz[i0]!) * f;
  const tl = Math.hypot(tx, tz) || 1;
  tx /= tl; tz /= tl;
  out.tx = tx; out.tz = tz; out.i = f < 0.5 ? i0 : i1;
  if (t.flat) {
    out.dx = out.dy = out.dz = 0;
    out.fx = tx; out.fy = 0; out.fz = tz;
    out.ux = 0; out.uy = 1; out.uz = 0;
    out.rx = -tz; out.ry = 0; out.rz = tx;
    out.roll = 0;
    return out;
  }
  const y = t.y[i0]! + (t.y[i1]! - t.y[i0]!) * f;
  const g = grade(t, i0) + (grade(t, i1) - grade(t, i0)) * f;
  const roll = t.roll[i0]! + wrapA(t.roll[i1]! - t.roll[i0]!) * f;
  // unrolled: forward climbs with the lane, right stays level, up is right x forward
  const k = 1 / Math.sqrt(1 + g * g);
  const Fx = tx * k, Fy = g * k, Fz = tz * k;
  const Rx = -tz, Rz = tx;
  const Ux = -tx * g * k, Uy = k, Uz = -tz * g * k;
  // rolled round the way forward: plus leans right, so the right edge drops
  const c = Math.cos(roll), sn = Math.sin(roll);
  out.fx = Fx; out.fy = Fy; out.fz = Fz;
  out.rx = Rx * c - Ux * sn; out.ry = -Uy * sn; out.rz = Rz * c - Uz * sn;
  out.ux = Ux * c + Rx * sn; out.uy = Uy * c; out.uz = Uz * c + Rz * sn;
  out.roll = roll;
  // the lift: up to the lane's height, then "across" turned from the level right to the rolled one
  out.dx = lat * (out.rx - Rx);
  out.dy = y + lat * out.ry;
  out.dz = lat * (out.rz - Rz);
  return out;
}

/**
 * The frame under a flat spot (x, z), found near sample `hint` (-1: anywhere). Across is measured from the eased centre
 * line, so a point sliding along is lifted smoothly as the nearest sample changes.
 */
export function frameUnder(t: Track, x: number, z: number, hint: number, out: LaneFrame = newFrame()): LaneFrame {
  const on = nearest(t, x, z, hint < 0 ? 0 : hint, hint < 0 ? t.n : 30);
  const step = t.len / t.n, s = on.along / step;
  if (t.flat) return frameAt(t, s, on.lat, out);
  const f0 = Math.floor(s), f = s - f0, i0 = wrapI(f0, t.n), i1 = wrapI(f0 + 1, t.n);
  const cx = t.x[i0]! + (t.x[i1]! - t.x[i0]!) * f, cz = t.z[i0]! + (t.z[i1]! - t.z[i0]!) * f;
  frameAt(t, s, 0, out);
  const lat = -(x - cx) * out.tz + (z - cz) * out.tx;
  return frameAt(t, s, lat, out);
}

/** A flat point (x, z) standing `up` units off the lane, lifted: written into `out` (x, y, z). */
export function liftPoint(t: Track, x: number, up: number, z: number, hint: number, out: { x: number; y: number; z: number }, fr: LaneFrame = newFrame()): LaneFrame {
  frameUnder(t, x, z, hint, fr);
  out.x = x + fr.dx + up * fr.ux;
  out.y = fr.dy + up * fr.uy;
  out.z = z + fr.dz + up * fr.uz;
  return fr;
}
