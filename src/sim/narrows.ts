import { dcos, datan2, dhypot, dsin } from '../core/dmath';

// ── the Narrows: the key opens the gate ───────────────────────────────────
// Custody has locked the Narrows' Jump Gate. Ada's key at the old relay
// overrides the lock: when her note closes, the gate is open at once
// (`narrows_gate_open`, owner 28 November 2026: no more waiting to fly
// through) and the blockade (the Kind Regard and two pickets) comes for the
// Wayward. The Patience calls PATIENCE_AT seconds in: Juno and Calloway's
// first encounter. She asks who Juno is and why she carries Ada's key; nothing
// is bargained (owner, 14 November 2026). The world runs it (sim/world.ts
// `stepNarrows`); the lines are content/script/narrows.ts.

/** Seconds the gate takes to reboot under Ada's key. */
export const REBOOT = 90;
/** Seconds into the reboot that the Patience comes on the scope, and her card a moment after. */
export const PATIENCE_AT = 1;
export const PATIENCE_CARD = 1.5;
/** The card Calloway calls with. */
export const PATIENCE = 'story_calloway_narrows';
/** Set as the reboot starts, and as the gate opens. */
export const REBOOTING = 'narrows_reboot';
export const GATE_OPEN = 'narrows_gate_open';
/** The note whose closing starts the reboot. */
export const NOTE = 'warden_note_1';

/** Where the scene stands: before the note, the gate down, or over (or never: a journey that reaches the Narrows with the note already read). */
export type NarrowsState = 'idle' | 'reboot' | 'done';

// ── the Patience, in sight ────────────────────────────────────────────────
// Calloway watches the fight from her own ship (owner, 14 November 2026: "she studies, she does not bargain"). The
// Patience comes in off the gate's flank as she calls and holds there, nose on the Wayward, while the Kind Regard
// fights. It is no hull of the fight: like the ghost at Northfold (sim/ghost.ts) it lives outside `aliens`, so no
// weapon, AI or target rule touches it and a bolt passes through. Her ship is beaten at the Threshold, not here.
// Plain data; render/enemies.ts draws the hull and ui/ the blip and the pointer.

/** Units off the line from the ship to the gate, and past the gate, where the Patience holds (1 unit is 10 m). */
export const PATIENCE_SIDE = 85;
export const PATIENCE_BEYOND = 25;
/** How much further out it comes in from, and how fast (units a second). */
export const PATIENCE_IN = 160;
const PATIENCE_RATE = 16;
/** How fast it turns to keep its nose on her (radians a second). */
const PATIENCE_TURN = 0.35;

export interface Watcher {
  x: number;
  z: number;
  /** Its heading, the ship's convention (forward is (cos, -sin)). */
  face: number;
  /** Where it holds. */
  hx: number;
  hz: number;
}

const headingTo = (dx: number, dz: number) => datan2(-dz, dx);

/** It comes on the scope off the gate's flank, the side away from her heading, and further out than it will hold. */
export function spawnPatience(gate: { x: number; z: number }, ship: { x: number; z: number; heading: number }): Watcher {
  const dx = gate.x - ship.x, dz = gate.z - ship.z, d = dhypot(dx, dz) || 1;
  const ux = dx / d, uz = dz / d;
  // the flank: the side of the line she is not turning towards, so it is not where she is about to fly
  const side = dsin(ship.heading) * ux + dcos(ship.heading) * uz >= 0 ? 1 : -1;
  const px = -uz * side, pz = ux * side;
  const hx = gate.x + ux * PATIENCE_BEYOND + px * PATIENCE_SIDE, hz = gate.z + uz * PATIENCE_BEYOND + pz * PATIENCE_SIDE;
  const x = hx + px * PATIENCE_IN, z = hz + pz * PATIENCE_IN;
  return { x, z, face: headingTo(hx - x, hz - z), hx, hz };
}

/** One step: it closes on its hold, then turns its nose on her and keeps it there. */
export function stepPatience(p: Watcher, ship: { x: number; z: number }, dt: number): void {
  const dx = p.hx - p.x, dz = p.hz - p.z, d = dhypot(dx, dz);
  const move = Math.min(d, PATIENCE_RATE * dt);
  if (d > 1e-6) { p.x += (dx / d) * move; p.z += (dz / d) * move; }
  const want = d > 4 ? headingTo(dx, dz) : headingTo(ship.x - p.x, ship.z - p.z);
  let turn = want - p.face;
  turn = datan2(dsin(turn), dcos(turn));
  p.face += Math.max(-PATIENCE_TURN * dt, Math.min(PATIENCE_TURN * dt, turn));
}
