import { angleDelta, clamp } from '../core/math';
import type { InputFrame } from '../input/types';
import type { FlightControls } from './controls';
import { clearCourse, type Obstacle } from './recovery';
import { topSpeed, type ShipState } from './ship';
import type { Hull } from '../content/hulls';
import { AIM_DEAD } from './tuning';

// ── the autopilot ─────────────────────────────────────────────────────────
// The owner, 11 December 2026: a tap or a click on the objective switches on an autopilot that flies her
// toward the objective. It is deliberately dumb: it never fights back, it just points the nose at the
// objective (round rock in the way) and opens the throttle, through the ship's own flight model, so she
// flies as she would by hand. Any touch of the helm, the throttle, a roll or a break hands it back; the
// guns stay hers, so she can shoot while it flies. It lets go once she is there, or there is nowhere to go.

/** How hard the helm turns per radian off the nose. */
const GAIN = 2.6;
/** Full throttle inside this much off the nose (radians); a trickle out to TRICKLE; none beyond, so she turns first. */
const ALIGNED = 0.5;
const TRICKLE = 1.3;

/** Where the autopilot is going: the guide's target, and whether to fly on through it (the Jump Gate) or stop there. */
export interface AutoGoal { x: number; z: number; r: number; through: boolean }

/** The player took the helm: any steering, throttle, roll or break (the guns do not count). */
export function handsOn(input: InputFrame): boolean {
  return input.turn !== 0 || input.thrust > 0 || input.roll || input.brk || (!!input.aim && input.aim.mag > AIM_DEAD);
}

/** She is at the goal: inside its radius (never for a gate, which she flies through). */
export function arrived(s: ShipState, g: AutoGoal): boolean {
  return !g.through && Math.hypot(g.x - s.x, g.z - s.z) <= g.r;
}

/** The autopilot's hand on the controls for one step: nose round toward the goal, clear of what is ahead, then thrust. */
export function autoControls(s: ShipState, g: AutoGoal, hull: Hull, obs: readonly Obstacle[], fire: boolean, torpedo: boolean): FlightControls {
  const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz) || 1;
  const path = clearCourse(s, dx / d, dz / d, obs);
  const rel = angleDelta(s.heading, Math.atan2(-path.z, path.x));
  // turning right lowers the heading (sim/ship.ts), so a goal to the left (rel > 0) is a turn of -1
  const turn = clamp(-rel * GAIN, -1, 1);
  const off = Math.abs(rel);
  let thrust = off < ALIGNED ? 1 : off < TRICKLE ? 0.3 : 0;
  // ease off near a place she stops at, so the hull's drag brings her in rather than past it
  if (!g.through) {
    const speed = Math.hypot(s.vx, s.vz), left = d - g.r * 0.5;
    if (speed > Math.max(topSpeed(hull) * 0.2, left * 1.2)) thrust = 0;
  }
  // slow for rock close ahead
  thrust *= 1 - 0.6 * path.danger;
  return { turn, thrust, roll: false, brk: false, rollDir: 0, fire, torpedo };
}
