import { angleDelta, clamp } from '../core/math';
import type { InputFrame } from '../input/types';
import type { FlightControls } from './controls';
import type { Obstacle } from './recovery';
import { inSight, planRoute, type Route } from './route';
import { topSpeed, type ShipState } from './ship';
import type { Hull } from '../content/hulls';
import { AIM_DEAD, SHIP_R } from './tuning';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';

// ── the autopilot ─────────────────────────────────────────────────────────
// The owner, 11 December 2026: a tap or a click on the objective switches on an autopilot that flies her
// toward the objective. It never fights back; it flies through the ship's own flight model, so she flies as
// she would by hand. Any touch of the helm, the throttle, a roll or a break hands it back; the guns stay hers,
// so she can shoot while it flies. It lets go once she is there, or there is nowhere to go.
//
// The owner, 12 December 2026: "make it a little smarter". It used to point the nose at the goal and let
// each rock in the way shove the course sideways; in a field the shoves fought each other and she span on
// the spot. Now it plans and looks before it turns. Every 0.4 s it plans the whole way through what is round
// her (sim/route.ts) and aims for the furthest point on that way she can see straight to. Each step it tries
// a fan of headings round that point, sweeps her hull along each (rock and traffic where they will be, not
// where they are) and takes the one that gets her furthest with room to spare, keeping to the side it chose.
// Built things and other hulls count as well as rock. The throttle is held to what she can stop in before the
// first thing ahead; the nose leads into any slide and the helm is damped against her own turn, so she flies
// a line, not a wobble. docs/AUTOPILOT.md has the numbers (`npm run pilot:autopilot`).

/** What the autopilot keeps between steps: the heading it chose (world units, radians), so it keeps to one side of a rock. */
export interface AutoMemo { course: number | null; steer: number | null; route: Route | null; age: number }
export const newAutoMemo = (): AutoMemo => ({ course: null, steer: null, route: null, age: 0 });
/** How much of the way to a newly chosen course her steering moves each step. */
const EASE = 0.15;
/** Steps between plans of the whole way (sim/route.ts). */
const REPLAN = 24;

/** Where the autopilot is going: the guide's target, and whether to fly on through it (the Jump Gate) or stop there. */
export interface AutoGoal { x: number; z: number; r: number; through: boolean }

/** How hard the helm turns per radian off the course, and how hard it checks her own turn (per radian a second). */
const GAIN = 3;
const DAMP = 0.35;
/** Full throttle inside this much off the course (radians); a trickle out to TRICKLE; none beyond, so she turns first. */
const ALIGNED = 0.45;
const TRICKLE = 1.2;
/** The fan of headings tried each step: every STEP_A either side of the goal, out to FAN. */
const STEP_A = (7 * Math.PI) / 180;
const FAN = (165 * Math.PI) / 180;
/** How far ahead she looks, in seconds at her planned speed, and never less than MIN_LOOK units. */
const LOOK_T = 3.2;
const MIN_LOOK = 60;
/** Room left round anything, on top of the two radii. */
const MARGIN = 5;
/** A course's cost: per radian off the goal, for a short sweep (squared share of the look), per radian off the last course. */
const W_OFF = 1;
const W_BLOCK = 4;
const W_STICK = 0.7;
/** Seconds her way carries her before a new course takes (the helm's ease and her turn). */
const REACT = 0.3;
/** She can stop in about this many seconds' worth of her speed with the throttle off (the hull's coasting drag). */
const STOP_T = 0.75;

/** The player took the helm: any steering, throttle, roll or break (the guns do not count). */
export function handsOn(input: InputFrame): boolean {
  return input.turn !== 0 || input.thrust > 0 || input.roll || input.brk || (!!input.aim && input.aim.mag > AIM_DEAD);
}

/** She is at the goal: inside its radius (never for a gate, which she flies through). */
export function arrived(s: ShipState, g: AutoGoal): boolean {
  return !g.through && dhypot(g.x - s.x, g.z - s.z) <= g.r;
}

/**
 * How far she can fly along (ux, uz) at `sp` before her hull meets anything, up to `look` (units). Moving things are
 * swept with her: the gap closes at their speed and hers together. Something she already touches and is leaving does
 * not count; one she touches and is closing on blocks at once.
 */
export function sweep(s: Pick<ShipState, 'x' | 'z'>, ux: number, uz: number, sp: number, look: number, obs: readonly Obstacle[]): number {
  let free = look;
  const T = look / Math.max(sp, 1);
  for (const o of obs) {
    const rx = o.x - s.x, rz = o.z - s.z, R = o.r + SHIP_R + MARGIN;
    if (Math.abs(rx) > look + R + 40 || Math.abs(rz) > look + R + 40) continue;
    // the gap's own velocity: theirs less hers
    const wx = (o.vx ?? 0) - ux * sp, wz = (o.vz ?? 0) - uz * sp;
    const b = rx * wx + rz * wz;
    // inside its room already (a tight field): only the hull itself counts, so she can still slip past it
    let c = rx * rx + rz * rz - R * R;
    if (c <= 0) {
      if (b >= 0) continue;
      const hard = o.r + SHIP_R;
      c = rx * rx + rz * rz - hard * hard;
      if (c <= 0) { free = 0; continue; }
    }
    const a = wx * wx + wz * wz;
    if (a < 1e-6 || b >= 0) continue;
    const disc = b * b - a * c;
    if (disc < 0) continue;
    const t = (-b - Math.sqrt(disc)) / a;
    if (t < 0 || t > T) continue;
    free = Math.min(free, t * sp);
  }
  return free;
}

/** The furthest point on the route within reach of her look that she can fly to in a straight line; the goal if there is no route. */
function waypoint(s: ShipState, route: Route | null, g: AutoGoal, look: number, obs: readonly Obstacle[]): { x: number; z: number } {
  if (!route || route.length < 2) return g;
  // where she is on it: the nearest point, so she never heads back along it
  let near = 0, nd = Infinity;
  for (let i = 0; i < route.length; i++) { const p = route[i]!, q = dhypot(p.x - s.x, p.z - s.z); if (q < nd) { nd = q; near = i; } }
  for (let i = route.length - 1; i > near; i--) {
    const p = route[i]!;
    if (dhypot(p.x - s.x, p.z - s.z) > look * 1.5) continue;
    if (inSight(s.x, s.z, p.x, p.z, obs)) return i === route.length - 1 ? g : p;
  }
  return route[Math.min(route.length - 1, near + 1)]! === route[route.length - 1] ? g : route[Math.min(route.length - 1, near + 1)]!;
}

/** The autopilot's hand on the controls for one step: choose a clear course toward the goal, steer onto it, then thrust. */
export function autoControls(s: ShipState, g: AutoGoal, hull: Hull, obs: readonly Obstacle[], fire: boolean, torpedo: boolean, memo: AutoMemo = newAutoMemo()): FlightControls {
  const top = topSpeed(hull);
  const d = dhypot(g.x - s.x, g.z - s.z) || 1;
  const speed = dhypot(s.vx, s.vz);
  // she plans at her speed, or half of top from a crawl, so a course that is clear now is clear once she is moving
  const sp = Math.max(speed, top * 0.5);
  const look = Math.max(MIN_LOOK, sp * LOOK_T);
  // the whole way, now and then, and the furthest point on it she can see straight to
  if (!memo.route || ++memo.age >= REPLAN) { memo.route = planRoute(s.x, s.z, g.x, g.z, g.r, obs); memo.age = 0; }
  const via = waypoint(s, memo.route, g, look, obs);
  const dx = via.x - s.x, dz = via.z - s.z;
  const goal = datan2(-dz, dx);
  // the goal counts as reached at its edge for a stop, and at its middle for a gate; a point on the way, at itself
  const reach = via !== g ? dhypot(dx, dz) : g.through ? d : Math.max(0, d - g.r * 0.6);
  // sweep the fan, then read each heading with its neighbours, so she takes the middle of a gap, not its edge
  // she cannot change course at once: her way carries her on for a moment first, so that stretch must be clear, and each
  // course is swept from where it leaves her
  const vx = speed > 1 ? s.vx / speed : dcos(s.heading), vz = speed > 1 ? s.vz / speed : -dsin(s.heading);
  const carry = speed * REACT;
  const onTrack = sweep(s, vx, vz, speed, Math.max(carry, 1), obs);
  const from = { x: s.x + vx * Math.min(carry, onTrack), z: s.z + vz * Math.min(carry, onTrack) };
  const n = Math.floor(FAN / STEP_A), frees: number[] = [];
  for (let k = -n; k <= n; k++) { const a = goal + k * STEP_A; frees.push(onTrack < carry ? Math.min(onTrack, sweep(s, dcos(a), -dsin(a), sp, look, obs)) : sweep(from, dcos(a), -dsin(a), sp, look, obs)); }
  let best = goal, bestCost = Infinity, bestFree = look;
  for (let k = -n; k <= n; k++) {
    const i = k + n, a = goal + k * STEP_A;
    const free = Math.min(frees[i]!, frees[i - 1] ?? Infinity, frees[i + 1] ?? Infinity);
    // a course clear all the way to the goal, or as far as she looks, is open
    const want = Math.min(look, reach);
    const short = free >= want - 0.01 ? 0 : 1 - free / want;
    const stick = memo.course === null ? 0 : Math.abs(angleDelta(memo.course, a));
    const cost = Math.abs(k * STEP_A) * W_OFF + short * short * W_BLOCK + stick * W_STICK + (frees[i]! < 8 ? 20 : 0);
    if (cost < bestCost) { bestCost = cost; best = a; bestFree = frees[i]!; }
  }
  memo.course = best;
  // the course she steers eases onto the one chosen, so a step of the fan is not a jerk of the helm
  const steer = memo.steer = memo.steer === null ? best : memo.steer + angleDelta(memo.steer, best) * EASE;
  // steer: lead the nose into any slide across the course, so her track, not just her nose, comes onto it
  const cx = dcos(steer), cz = -dsin(steer);
  const slide = speed > 1 ? (s.vz * cx - s.vx * cz) / Math.max(speed, top * 0.5) : 0;
  // (slide > 0 is a slide to the right of the course, so the nose leads left, to a higher heading)
  const aim = steer + clamp(slide * 0.5, -0.5, 0.5);
  const rel = angleDelta(s.heading, aim);
  // turning right lowers the heading (sim/ship.ts), so a course to the left (rel > 0) is a turn of -1; her own turn is checked
  const turn = clamp(-(rel * GAIN - s.yawRate * DAMP), -1, 1);
  const off = Math.abs(rel);
  let thrust = off < ALIGNED ? 1 : off < TRICKLE ? 0.3 : 0;
  // no faster than she can stop in before the first thing ahead...
  const room = Math.max(0, bestFree - 2);
  let cap = room / STOP_T + top * 0.15;
  // ...or than she can stop at a place she stops at
  if (!g.through) cap = Math.min(cap, Math.max(top * 0.12, (d - g.r * 0.5) / STOP_T * 0.8));
  if (speed > cap) thrust = 0;
  else if (speed > cap * 0.85) thrust = Math.min(thrust, 0.35);
  return { turn, thrust, roll: false, brk: false, rollDir: 0, fire, torpedo };
}
