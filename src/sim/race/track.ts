import { RACE, type TrackDef } from '../../content/race';
import { datan2, dcos, dsin } from '../../core/dmath';

// ── a race track, built once from its row in content/race.ts ───────────────
// The path (straights and bends, like a turtle) is laid down as a fine polyline, then laid out again as samples `STEP`
// units apart from the start line, so the bots, the minimap, the buoys and every racer's progress read the same line.
// Built from +, *, /, square roots and dmath only (exact on every engine), so two devices in an online race build the
// same track to the last bit.
//
// Directions: the play plane is XZ; heading 0 faces +X, a quarter turn faces -Z (sim/ship.ts). Across the lane, plus is
// the racer's right: `rx, rz` = (-tz, tx).

export const STEP = 2;

export interface TrackStrip { /** First and last sample. */ i0: number; i1: number; /** Centre across the lane (units, right +) and width. */ off: number; w: number; }
export interface TrackRock { x: number; z: number; r: number; }
export interface GridSpot { x: number; z: number; heading: number; }

export interface Track {
  def: TrackDef;
  /** Samples round the loop, and the lap's length (n * STEP). */
  n: number;
  len: number;
  x: Float64Array; z: Float64Array;
  /** Unit tangent along the race. */
  tx: Float64Array; tz: Float64Array;
  /** Half the lane's width. */
  half: Float64Array;
  /** How hard the line turns here: radians a unit, plus for a right-hander. */
  bend: Float64Array;
  /** The racing line: how far across the lane (right +) a good racer holds at each sample, inside of the bends. */
  line: Float64Array;
  /** The rings' samples, the line first. */
  rings: number[];
  strips: TrackStrip[];
  rocks: TrackRock[];
  /** The crates: four across the lane in each row. */
  crates: TrackCrate[];
  /** The grid's places, front first. */
  grid: GridSpot[];
}

export interface TrackCrate { x: number; z: number; i: number; lat: number }

/** Where along the lap a racer is: the nearest sample, the distance from the line (continuous), across the lane, and
 *  how far that is from the centre line in all. */
export interface OnTrack { i: number; along: number; lat: number; d: number; }

const wrap = (i: number, n: number): number => ((i % n) + n) % n;

/** The centre line as a fine polyline: the path laid down piece by piece, `close`'s two straights sized so it ends
 *  where it began. */
function layPath(def: TrackDef): { px: number[]; pz: number[]; pw: number[]; close: [number, number] } {
  const lay = (len: (k: number) => number, out?: { px: number[]; pz: number[]; pw: number[] }): { x: number; z: number; turned: number } => {
    const widthOf = (seg: TrackDef['path'][number]): number => (seg[0] === 's' ? seg[2] : seg[3]);
    let x = 0, z = 0, h = 0, w = widthOf(def.path[0]!), turned = 0;
    out?.px.push(x); out?.pz.push(z); out?.pw.push(w);
    def.path.forEach((seg, k) => {
      const want = widthOf(seg), from: number = w;
      const run = seg[0] === 's' ? len(k) : seg[1] * (seg[2] * Math.PI / 180);
      const parts = Math.max(1, Math.ceil(run / 1));
      const turn = seg[0] === 's' ? 0 : (seg[0] === 'l' ? 1 : -1) * (seg[2] * Math.PI / 180) / parts;
      for (let j = 1; j <= parts; j++) {
        h += turn;
        x += dcos(h) * (run / parts);
        z -= dsin(h) * (run / parts);
        // the lane eases to its new width over the first 30 units of the piece
        const e = Math.min(1, (j * run / parts) / 30);
        w = from + (want - from) * e * e * (3 - 2 * e);
        if (out) { out.px.push(x); out.pz.push(z); out.pw.push(w); }
      }
      turned += turn * parts;
    });
    return { x, z, turned };
  };
  const [a, b] = def.close;
  const given = (k: number): number => { const seg = def.path[k]!; return seg[0] === 's' ? seg[1] : 0; };
  // where the loop ends with the two closing straights at nothing, and the way each runs
  const end = lay((k) => (k === a || k === b ? 0 : given(k)));
  const dir = (k: number): [number, number] => {
    let h = 0;
    for (let j = 0; j < k; j++) { const seg = def.path[j]!; if (seg[0] !== 's') h += (seg[0] === 'l' ? 1 : -1) * (seg[2] * Math.PI / 180); }
    return [dcos(h), -dsin(h)];
  };
  const [ax, az] = dir(a), [bx, bz] = dir(b);
  // la * A + lb * B = -end
  const det = ax * bz - az * bx;
  const la = (-end.x * bz + end.z * bx) / det, lb = (-ax * end.z + az * end.x) / det;
  const out = { px: [] as number[], pz: [] as number[], pw: [] as number[] };
  lay((k) => (k === a ? la : k === b ? lb : given(k)), out);
  // the last point is the first again
  out.px.pop(); out.pz.pop(); out.pw.pop();
  return { ...out, close: [la, lb] };
}

/** How far the path turns in all (a whole circle left, 360) and how long its closing straights come out (a test holds
 *  them sane). */
export function pathCheck(def: TrackDef): { turned: number; close: [number, number] } {
  let turned = 0;
  for (const seg of def.path) if (seg[0] !== 's') turned += (seg[0] === 'l' ? 1 : -1) * seg[2];
  return { turned, close: layPath(def).close };
}

export function buildTrack(def: TrackDef): Track {
  const { px: qx, pz: qz, pw: qw } = layPath(def);
  // the polyline with its running length, closed
  const px = qx.slice(), pz = qz.slice(), pw = qw.slice(), pl: number[] = [0];
  for (let i = 1; i < px.length; i++) pl.push(pl[i - 1]! + Math.sqrt((px[i]! - px[i - 1]!) ** 2 + (pz[i]! - pz[i - 1]!) ** 2));
  const total = pl[pl.length - 1]! + Math.sqrt((px[0]! - px[px.length - 1]!) ** 2 + (pz[0]! - pz[pz.length - 1]!) ** 2);
  px.push(px[0]!); pz.push(pz[0]!); pw.push(pw[0]!); pl.push(total);
  // laid out again every STEP units, from the start line
  const n = Math.max(16, Math.round(total / STEP)), step = total / n;
  const x = new Float64Array(n), z = new Float64Array(n), half = new Float64Array(n);
  const shift = Math.round(def.lineAt / step) * step;
  let q = 0;
  for (let i = 0; i < n; i++) {
    let s = i * step + shift;
    if (s >= total) { s -= total; if (s < pl[q]!) q = 0; }
    while (q < pl.length - 2 && pl[q + 1]! < s) q++;
    const span = Math.max(1e-9, pl[q + 1]! - pl[q]!), f = (s - pl[q]!) / span;
    x[i] = px[q]! + (px[q + 1]! - px[q]!) * f;
    z[i] = pz[q]! + (pz[q + 1]! - pz[q]!) * f;
    half[i] = (pw[q]! + (pw[q + 1]! - pw[q]!) * f) / 2;
  }
  const tx = new Float64Array(n), tz = new Float64Array(n), bend = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 1, n), b = wrap(i + 1, n);
    const dx = x[b]! - x[a]!, dz = z[b]! - z[a]!, l = Math.max(1e-9, Math.sqrt(dx * dx + dz * dz));
    tx[i] = dx / l; tz[i] = dz / l;
  }
  // bend from the tangent's turn over a few samples (cross product: plus when it turns right, which is +Z of +X)
  for (let i = 0; i < n; i++) {
    const a = wrap(i - 2, n), b = wrap(i + 2, n);
    const cross = tx[a]! * tz[b]! - tz[a]! * tx[b]!;
    bend[i] = cross / (4 * step);
  }
  // the racing line: toward the inside of what is coming (the bend over the next stretch), smoothed twice
  const line = new Float64Array(n);
  const ahead = Math.round(50 / step), behind = Math.round(14 / step);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let k = -behind; k <= ahead; k++) sum += bend[wrap(i + k, n)]!;
    const avg = sum / (ahead + behind + 1);
    line[i] = Math.max(-1, Math.min(1, avg * 60)) * Math.max(0, half[i]! - 5) * 0.75;
  }
  for (let pass = 0; pass < 2; pass++) {
    const was = line.slice(), r = Math.round(12 / step);
    for (let i = 0; i < n; i++) { let sum = 0; for (let k = -r; k <= r; k++) sum += was[wrap(i + k, n)]!; line[i] = sum / (2 * r + 1); }
  }
  const track: Track = { def, n, len: total, x, z, tx, tz, half, bend, line, rings: [], strips: [], rocks: [], crates: [], grid: [] };
  track.rings = Array.from({ length: RACE.rings }, (_, r) => Math.round((r / RACE.rings) * n) % n);
  track.strips = def.strips.map((s) => {
    const i0 = Math.round(s.at * n) % n;
    return { i0, i1: wrap(i0 + Math.round(s.len / step), n), off: s.off * (half[i0]! - s.w / 2), w: s.w };
  });
  track.rocks = def.rocks.map((r) => {
    const i = Math.round(r.at * n) % n;
    const at = place(track, i, r.off);
    return { x: at.x, z: at.z, r: r.r };
  });
  for (const at of def.crates) {
    const i = Math.round(at * n) % n, h = half[i]!;
    for (const k of [-0.6, -0.2, 0.2, 0.6]) { const p = place(track, i, k * h); track.crates.push({ x: p.x, z: p.z, i, lat: k * h }); }
  }
  for (let k2 = 0; k2 < RACE.seats; k2++) {
    const row = Math.floor(k2 / 2), back = RACE.gridBack + row * RACE.gridRow + (k2 % 2) * (RACE.gridRow / 2);
    const i = wrap(-Math.round(back / step), n);
    const at = place(track, i, (k2 % 2 ? 1 : -1) * RACE.gridSide);
    track.grid.push({ x: at.x, z: at.z, heading: headingAt(track, i) });
  }
  return track;
}

/** A point `off` units across the lane (right +) at sample i. */
export function place(t: Track, i: number, off: number): { x: number; z: number } {
  const j = wrap(i, t.n);
  return { x: t.x[j]! - t.tz[j]! * off, z: t.z[j]! + t.tx[j]! * off };
}

/** The race's heading along the line at sample i. */
export function headingAt(t: Track, i: number): number {
  const j = wrap(i, t.n);
  return datan2(-t.tz[j]!, t.tx[j]!);
}

/** The nearest point of the line to (x, z), searched near the sample `hint` (a racer moves a unit a step), or round the
 *  whole loop when that finds nothing close (a tow, a warp). */
export function nearest(t: Track, x: number, z: number, hint: number, reach = 30): OnTrack {
  let best = -1, bd = Infinity;
  const look = (i: number): void => {
    const j = wrap(i, t.n), dx = x - t.x[j]!, dz = z - t.z[j]!, d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = j; }
  };
  for (let k = -reach; k <= reach; k++) look(hint + k);
  if (reach >= t.n || (reach > 4 && bd > (t.half[best]! + RACE.towAt + 20) ** 2)) for (let i = 0; i < t.n; i++) look(i);
  // onto the segment either side of the nearest sample, for a smooth distance along
  const i = best, step = t.len / t.n;
  const dx = x - t.x[i]!, dz = z - t.z[i]!;
  const fwd = dx * t.tx[i]! + dz * t.tz[i]!;
  const lat = -dx * t.tz[i]! + dz * t.tx[i]!;
  const f = Math.max(-step, Math.min(step, fwd));
  let along = i * step + f;
  if (along < 0) along += t.len;
  if (along >= t.len) along -= t.len;
  return { i, along, lat, d: Math.sqrt(dx * dx + dz * dz) };
}

/** Signed distance from `a` to `b` along the loop, the short way (a racer's step, a gap between two racers). */
export function gap(t: Track, a: number, b: number): number {
  let d = b - a;
  if (d > t.len / 2) d -= t.len;
  else if (d < -t.len / 2) d += t.len;
  return d;
}

/** The sample `ahead` units along from sample i. */
export function aheadOf(t: Track, i: number, ahead: number): number {
  return wrap(i + Math.round(ahead / (t.len / t.n)), t.n);
}
