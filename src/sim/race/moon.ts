/**
 * Hollow Moon's moon (docs/RACE.md "Hollow Moon"), for the drawing and its test: how wide the bore's tube is along the
 * lane, and the ball of rock round it. Nothing here touches the race: the lane and its rail are the same as anywhere.
 */
import type { Track } from './track';

export const BORE = {
  /** The tube's radius: this much past the lane's half width in the bore, and this big in the hollow. */
  pad: 10, hollow: 60,
  /** The tube's floor sits this far under the lane. */
  floor: 4,
  /** Units along the lane the bore takes to open out into the hollow, either end. */
  ease: 70,
  /** The moon keeps this clear of the lane outside the bore, and this much rock over the tube inside it. */
  clear: 14, skin: 6,
  /** Near a portal (units along the lane) the lane runs in through the hole, so neither rule holds there. */
  mouth: 40,
} as const;

/** The tube's radius at each sample (0 outside the bore): the bore's, opening smoothly into the hollow's. */
export function boreRadii(t: Track): Float32Array {
  const n = t.n, step = t.len / n, out = new Float32Array(n);
  if (!t.hall.some((v) => v >= 2)) return out;
  // how far each bore sample is from the hollow, along the lane either way
  const far = new Float32Array(n).fill(Infinity);
  for (let i = 0; i < n; i++) if (t.hall[i] === 3) far[i] = 0;
  for (let pass = 0; pass < 2; pass++) {
    for (let k = 0; k < 2 * n; k++) { const i = k % n, j = (i + n - 1) % n; if (t.hall[i]! >= 2) far[i] = Math.min(far[i]!, far[j]! + step); }
    for (let k = 2 * n; k > 0; k--) { const i = k % n, j = (i + 1) % n; if (t.hall[i]! >= 2) far[i] = Math.min(far[i]!, far[j]! + step); }
  }
  for (let i = 0; i < n; i++) {
    if (t.hall[i]! < 2) continue;
    const bore = t.half[i]! + BORE.pad, u = Math.max(0, Math.min(1, 1 - far[i]! / BORE.ease)), e = u * u * (3 - 2 * u);
    out[i] = bore + (BORE.hollow - bore) * e;
  }
  return out;
}

export interface Portal { i: number; x: number; y: number; z: number; r: number }
export interface Moon { x: number; y: number; z: number; r: number; portals: [Portal, Portal]; tube: Float32Array }

/** The bore's first sample and the first after it (or null on a track with none). */
export function boreSpan(t: Track): { i0: number; i1: number } | null {
  const n = t.n;
  for (let i = 0; i < n; i++) {
    if (t.hall[i]! < 2 || t.hall[(i + n - 1) % n]! >= 2) continue;
    let j = i;
    while (t.hall[j % n]! >= 2 && j < i + n) j++;
    return { i0: i, i1: j % n };
  }
  return null;
}

/**
 * The ball of rock the bore runs through: a portal where the lane goes in and one where it comes out, both on its face,
 * and its middle out to one side of the line between them, as far as keeps the tube inside it with rock to spare and
 * the rest of the lap clear outside it. Null on a track with no bore, or where no ball fits (the track test holds it).
 */
export function moonOf(t: Track): Moon | null {
  const span = boreSpan(t);
  if (!span) return null;
  const n = t.n, step = t.len / n, tube = boreRadii(t), { i0, i1 } = span;
  const last = (i1 + n - 1) % n, along = (i1 - i0 + n) % n;
  // the tube's middle at a sample: up off the lane so its floor is just under it
  const mid = (i: number): [number, number, number] => [t.x[i]!, t.y[i]! + tube[i]! - BORE.floor, t.z[i]!];
  const E = mid(i0), X = mid(last);
  const M = [(E[0] + X[0]) / 2, (E[1] + X[1]) / 2, (E[2] + X[2]) / 2];
  const ux = X[0] - E[0], uz = X[2] - E[2], ul = Math.hypot(ux, uz) || 1, rx = -uz / ul, rz = ux / ul;
  const mouth = Math.round(BORE.mouth / step);
  let best: { d: number; score: number } | null = null;
  for (let d = -500; d <= 500; d += 4) {
    const cx = M[0]! + rx * d, cy = M[1]!, cz = M[2]! + rz * d;
    const R = Math.hypot(E[0] - cx, E[1] - cy, E[2] - cz);
    let inside = Infinity, outside = Infinity;
    for (let k = mouth; k < along - mouth; k++) {
      const i = (i0 + k) % n, p = mid(i);
      inside = Math.min(inside, R - Math.hypot(p[0] - cx, p[1] - cy, p[2] - cz) - tube[i]! - BORE.skin);
    }
    for (let k = along + mouth; k < n - mouth; k++) {
      const i = (i0 + k) % n;
      outside = Math.min(outside, Math.hypot(t.x[i]! - cx, t.y[i]! - cy, t.z[i]! - cz) - R - t.half[i]! - BORE.clear);
    }
    const score = Math.min(inside, outside);
    if (score >= 0 && (!best || score > best.score)) best = { d, score };
  }
  if (!best) return null;
  const cx = M[0]! + rx * best.d, cy = M[1]!, cz = M[2]! + rz * best.d;
  const portal = (i: number, p: [number, number, number]): Portal => ({ i, x: p[0], y: p[1], z: p[2], r: tube[i]! * 1.18 });
  return { x: cx, y: cy, z: cz, r: Math.hypot(E[0] - cx, E[1] - cy, E[2] - cz), portals: [portal(i0, E), portal(last, X)], tube };
}
