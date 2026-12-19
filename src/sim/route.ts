import type { Obstacle } from './recovery';
import { SHIP_R } from './tuning';
import { dhypot } from '../core/dmath';

// ── the autopilot's route ─────────────────────────────────────────────────
// The autopilot's fan (sim/autopilot.ts) sees a few seconds ahead; in a thick field that is not enough, and
// she would fly into a pocket, find it closed and turn back. So every so often she plans the whole way through
// what is round her: a grid of cells over the space between her and the goal (or as much of it as the grid
// holds), rock and hulls stamped on it with room to spare, and the shortest way across it to the goal. The fan
// then flies toward the furthest point on that way she can see straight to, and still dodges what moves.

/** Cell size (units), and how far the grid reaches either side of her. */
const CELL = 5;
const HALF = 280;
const N = Math.ceil((HALF * 2) / CELL);
/** Room kept round everything on the grid, on top of the two radii; and a softer band beyond it that costs extra to cross. */
const ROOM = 2;
const SOFT = 8;

/** A way through, in world units, from her to the goal (or to the grid's edge toward it). */
export type Route = Array<{ x: number; z: number }>;

// the grid and its search, kept between calls (one autopilot flies at a time)
const cost = new Float32Array(N * N);
const dist = new Float32Array(N * N);
const from = new Int32Array(N * N);
const shut = new Uint8Array(N * N);
const heap: number[] = [];
const prio = new Float32Array(N * N);

function push(i: number, p: number): void {
  prio[i] = p; heap.push(i);
  let c = heap.length - 1;
  while (c > 0) { const up = (c - 1) >> 1; if (prio[heap[up]!]! <= p) break; heap[c] = heap[up]!; c = up; }
  heap[c] = i;
}
function pop(): number {
  const top = heap[0]!, last = heap.pop()!;
  if (heap.length) {
    let c = 0; const p = prio[last]!;
    for (;;) {
      const l = c * 2 + 1, r = l + 1;
      if (l >= heap.length) break;
      const m = r < heap.length && prio[heap[r]!]! < prio[heap[l]!]! ? r : l;
      if (prio[heap[m]!]! >= p) break;
      heap[c] = heap[m]!; c = m;
    }
    heap[c] = last;
  }
  return top;
}

/**
 * The shortest way from (sx, sz) to the goal round everything in `obs`, on a grid centred between her and the goal
 * (clamped to HALF from her). Null when no way is found.
 */
export function planRoute(sx: number, sz: number, gx: number, gz: number, goalR: number, obs: readonly Obstacle[]): Route | null {
  const gd = dhypot(gx - sx, gz - sz);
  // the grid's centre: halfway to the goal, but never so far that she falls off it
  const reach = Math.min(gd / 2, HALF - CELL * 4);
  const ox = sx + ((gx - sx) / (gd || 1)) * reach - HALF, oz = sz + ((gz - sz) / (gd || 1)) * reach - HALF;
  const cellOf = (x: number, z: number) => { const i = Math.floor((x - ox) / CELL), j = Math.floor((z - oz) / CELL); return i < 0 || j < 0 || i >= N || j >= N ? -1 : j * N + i; };
  cost.fill(1);
  for (const o of obs) {
    const hard = o.r + SHIP_R + ROOM, soft = hard + SOFT, reachC = Math.ceil(soft / CELL);
    const ci = Math.floor((o.x - ox) / CELL), cj = Math.floor((o.z - oz) / CELL);
    if (ci < -reachC || cj < -reachC || ci >= N + reachC || cj >= N + reachC) continue;
    for (let j = Math.max(0, cj - reachC); j <= Math.min(N - 1, cj + reachC); j++) {
      for (let i = Math.max(0, ci - reachC); i <= Math.min(N - 1, ci + reachC); i++) {
        const d = dhypot(ox + (i + 0.5) * CELL - o.x, oz + (j + 0.5) * CELL - o.z), k = j * N + i;
        if (d < hard) cost[k] = Infinity;
        else if (d < soft) cost[k] = Math.max(cost[k]!, 1 + 3 * (1 - (d - hard) / SOFT));
      }
    }
  }
  const start = cellOf(sx, sz);
  if (start < 0) return null;
  // she may be in a stamped cell (close by a rock): she can always leave it
  cost[start] = 1;
  const goalCell = cellOf(gx, gz);
  // a goal off the grid is reached from its edge: each edge cell costs its straight distance on to the goal
  const toGoal = (k: number) => dhypot(ox + ((k % N) + 0.5) * CELL - gx, oz + (Math.floor(k / N) + 0.5) * CELL - gz);
  dist.fill(Infinity); shut.fill(0); from.fill(-1); heap.length = 0;
  dist[start] = 0; push(start, toGoal(start));
  let end = -1, endCost = Infinity;
  while (heap.length) {
    const k = pop();
    if (shut[k]) continue;
    shut[k] = 1;
    if (prio[k]! >= endCost) break;
    const i = k % N, j = (k - i) / N;
    // done: in the goal's cell or within its radius, or on the edge with the goal beyond it
    const left = toGoal(k);
    if (k === goalCell || left <= goalR * 0.6) { end = k; break; }
    // (only an edge nearer the goal than she is: never a way out behind her)
    if (goalCell < 0 && (i === 0 || j === 0 || i === N - 1 || j === N - 1) && left < gd - CELL * 4) {
      const total = dist[k]! + left;
      if (total < endCost) { endCost = total; end = k; }
      continue;
    }
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = i + di, nj = j + dj;
      if (ni < 0 || nj < 0 || ni >= N || nj >= N) continue;
      const nk = nj * N + ni, c = cost[nk]!;
      if (c === Infinity || shut[nk]) continue;
      // no cutting a corner between two stamped cells
      if (di && dj && (cost[j * N + ni] === Infinity || cost[nj * N + i] === Infinity)) continue;
      const nd = dist[k]! + (di && dj ? Math.SQRT2 : 1) * CELL * c;
      if (nd < dist[nk]!) { dist[nk] = nd; from[nk] = k; push(nk, nd + toGoal(nk)); }
    }
  }
  if (end < 0) return null;
  const out: Route = [];
  for (let k = end; k >= 0; k = from[k]!) out.push({ x: ox + ((k % N) + 0.5) * CELL, z: oz + (Math.floor(k / N) + 0.5) * CELL });
  out.reverse();
  out.push({ x: gx, z: gz });
  return out;
}

/** Whether the straight line from a to b keeps her hull clear of everything in `obs` (with a little room). */
export function inSight(ax: number, az: number, bx: number, bz: number, obs: readonly Obstacle[], room = 2): boolean {
  const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
  for (const o of obs) {
    const t = Math.max(0, Math.min(1, ((o.x - ax) * dx + (o.z - az) * dz) / L2));
    const px = ax + dx * t - o.x, pz = az + dz * t - o.z, R = o.r + SHIP_R + room;
    if (px * px + pz * pz < R * R) return false;
  }
  return true;
}
