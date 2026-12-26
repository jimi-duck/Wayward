// A pad in a race, as the plan's controls table has it. The left stick steers, with a small dead zone and a curve so a
// light push trims the line; the d-pad steers too (input/input.ts merges it). RB drifts, LB boosts, X uses the item, Y
// looks behind, B or LT brakes, A or RT accelerates (on the lights, or always with "Hold to accelerate" on). Start
// pauses (input/input.ts). Standard mapping.

export interface RacePad {
  /** The stick's steer, -1 to 1, after the dead zone and the curve. */
  stick: number;
  /** A or RT, 0 to 1. */
  accel: number;
  brake: boolean;
  drift: boolean;
  boost: boolean;
  item: boolean;
  behind: boolean;
}

export const PAD_DEAD = 0.12;
export const PAD_CURVE = 1.5;
const NONE: RacePad = { stick: 0, accel: 0, brake: false, drift: false, boost: false, item: false, behind: false };

/** The stick's x as a steer: nothing inside the dead zone, then the curve from 0 to 1. */
export function stickTurn(x: number): number {
  const m = Math.min(1, Math.abs(x));
  if (m <= PAD_DEAD) return 0;
  return Math.sign(x) * Math.pow((m - PAD_DEAD) / (1 - PAD_DEAD), PAD_CURVE);
}

interface Button { pressed: boolean; value: number }

/** One pad's state as race controls. */
export function padRace(axes: readonly number[], buttons: readonly Button[]): RacePad {
  const on = (i: number): boolean => buttons[i]?.pressed ?? false;
  const value = (i: number): number => buttons[i]?.value ?? (on(i) ? 1 : 0);
  return {
    stick: stickTurn(axes[0] ?? 0),
    accel: Math.max(value(7), on(0) ? 1 : 0),
    brake: on(1) || value(6) > 0.3,
    drift: on(5),
    boost: on(4),
    item: on(2),
    behind: on(3),
  };
}

/** The first connected pad, read for a race (nothing when there is none). */
export function readRacePad(): RacePad {
  const pad = typeof navigator !== 'undefined' && typeof navigator.getGamepads === 'function'
    ? navigator.getGamepads().find((p) => p && p.connected)
    : null;
  return pad ? padRace(pad.axes, pad.buttons) : NONE;
}
