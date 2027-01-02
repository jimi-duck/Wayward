import { dcos, datan2, dhypot, dsin } from '../core/dmath';

// ── the Patience, in sight ────────────────────────────────────────────────
// Governor Calloway and Juno meet four times (the calmer story, 1 January 2027:
// "when the Governor appears, it should mean something"): at the Narrows, at the
// Tollgate, on the way out of the Last Toll with Sam aboard, and at the last gate.
// Until then she was also somebody who might turn up anywhere.
//
// At the first three her ship is there to see and is never fought. Like the ghost
// at Northfold (sim/ghost.ts) it lives outside `aliens`, so no weapon, AI or target
// rule touches it and a bolt passes through. At the last gate it is the same until
// she has said her last (sim/calloway.ts): talked round, she stands aside and stays
// to watch; if it comes to a fight, the warship takes over from where this one is
// (sim/bosses.ts `summon`). Plain data; render/enemies.ts draws the hull, and ui/ the
// blip, the pointer and the name over it.

/** Units off the line from the ship to the gate, and past the gate, where the Patience holds at the Narrows (1 unit is 10 m). */
export const PATIENCE_SIDE = 85;
export const PATIENCE_BEYOND = 25;
/** How much further out it comes in from there, and how fast it comes in (units a second), unless its stand says otherwise. */
export const PATIENCE_IN = 160;
const PATIENCE_RATE = 16;
/** How fast it turns to keep its nose on her (radians a second), how fast it swings side on, and how fast when it is going. */
const PATIENCE_TURN = 0.35;
const BROAD_TURN = 0.55;
const LEAVE_TURN = 0.9;
/** Units short of its place that it starts to swing side on: it is still moving as it comes round. */
const SWING = 36;
/** How hard it goes (units a second a second), and its speed on the way out. */
const LEAVE_GAIN = 15;
const LEAVE_TOP = 46;
/** Units it flies before it jumps, where it does not go through the gate. */
const LEAVE_OUT = 220;

/** How it stands at a gate. */
export interface Stand {
  /** In off the gate's flank as she calls, out through the gate itself, or there already as Juno flies in. */
  from: 'flank' | 'gate' | 'there';
  /** Units off the line from the ship to the gate, and past the gate (less than nothing is this side of it). */
  side: number;
  beyond: number;
  /** ...or nearer the gate than that, if it would be closer than this to her. */
  near?: number;
  /** How fast it comes in (units a second). */
  pace?: number;
  /** Side on to Juno, across her way, and not nose on: the whole length of it. */
  broad?: boolean;
}
/** Units short of the gate it always leaves, whatever its stand says: room to turn back into it. */
const CLEAR = 24;
const FLANK: Stand = { from: 'flank', side: PATIENCE_SIDE, beyond: PATIENCE_BEYOND };

/**
 * Where her ship waits past the Narrows (which is a scene of its own, sim/narrows.ts), by stop: what brings it and how long after, what sends it
 * away, how it stands and how it goes, and what its pointer says.
 */
export const PATIENCE_STOPS: Readonly<Record<string, { needs: readonly string[]; wait: number; gone: string; stand: Stand; out: 'away' | 'gate'; label: string }>> = {
  // her field is what holds the Tollgate shut: she is beside it from the start, and breaks off as it drops
  tollgate: { needs: [], wait: 0, gone: 'field_dropped', stand: { from: 'there', side: 52, beyond: -12, broad: true }, out: 'away', label: 'The Patience · holding the gate shut' },
  // the Last Toll's gate opens, and the first thing through it is her, with Sam aboard. She parks across Juno's way, says her piece, and goes
  // back the way she came, ahead of her
  l_toll: { needs: ['relay_l_toll', 'sam_taken'], wait: 3, gone: 'calloway_tolled', stand: { from: 'gate', side: 16, beyond: -110, near: 46, pace: 26, broad: true }, out: 'gate', label: 'The Patience · Sam’s on board' },
  // the last gate: across the mouth of it, from the start (nothing here sends it away: it stands aside, or it fights)
  l_wane: { needs: [], wait: 0, gone: 'patience_gone', stand: { from: 'there', side: 0, beyond: -62, broad: true }, out: 'away', label: 'The Patience · across the last gate' },
};
/** Talked round at the last gate, she moves off this far to the side of it, a little way past it, and watches it open. */
const ASIDE = { side: 150, beyond: 16, pace: 15 };

export interface Watcher {
  x: number;
  z: number;
  /** Its heading, the ship's convention (forward is (cos, -sin)). */
  face: number;
  /** Where it holds, and the heading it keeps there (unset, its nose stays on her). */
  hx: number;
  hz: number;
  hold?: number;
  /** How fast it comes in (units a second). */
  pace?: number;
  /** What its pointer says (English, for t()). */
  label?: string;
  /** Talked round at the last gate: no threat now, and nothing on screen says she is one. */
  aside?: boolean;
  /** Where it is going, once it is done here, and how fast by now. */
  out?: { x: number; z: number };
  v?: number;
}

const headingTo = (dx: number, dz: number) => datan2(-dz, dx);

/** It comes on the scope: off the gate's flank, the side away from her heading, and further out than it will hold, unless its stand says otherwise. */
export function spawnPatience(gate: { x: number; z: number }, ship: { x: number; z: number; heading: number }, stand: Stand = FLANK): Watcher {
  const dx = gate.x - ship.x, dz = gate.z - ship.z, d = dhypot(dx, dz) || 1;
  const ux = dx / d, uz = dz / d;
  // the flank: the side of the line she is not turning towards, so it is not where she is about to fly
  const side = dsin(ship.heading) * ux + dcos(ship.heading) * uz >= 0 ? 1 : -1;
  const px = -uz * side, pz = ux * side;
  const beyond = stand.near === undefined ? stand.beyond : Math.max(stand.beyond, Math.min(-CLEAR, stand.near - d));
  const hx = gate.x + ux * beyond + px * stand.side, hz = gate.z + uz * beyond + pz * stand.side;
  // (side on, its nose is toward the line she flies down, which is most of the turn back to the gate already made)
  const hold = stand.broad ? headingTo(-px, -pz) : undefined;
  const at = { hx, hz, hold, pace: stand.pace };
  if (stand.from === 'there') return { x: hx, z: hz, face: hold ?? headingTo(-ux, -uz), ...at };
  if (stand.from === 'gate') return { x: gate.x, z: gate.z, face: headingTo(hx - gate.x, hz - gate.z), ...at };
  const x = hx + px * PATIENCE_IN, z = hz + pz * PATIENCE_IN;
  return { x, z, face: headingTo(hx - x, hz - z), ...at };
}

/** She stands aside: clear of the gate, on the side away from `mast` (where Juno is going), nose to the gate. */
export function standAside(p: Watcher, gate: { x: number; z: number }, from: { x: number; z: number }, mast: { x: number; z: number } | null): void {
  const dx = gate.x - from.x, dz = gate.z - from.z, d = dhypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
  const side = mast && (mast.z - gate.z) * ux - (mast.x - gate.x) * uz > 0 ? -1 : 1;
  p.hx = gate.x + ux * ASIDE.beyond - uz * side * ASIDE.side; p.hz = gate.z + uz * ASIDE.beyond + ux * side * ASIDE.side;
  p.hold = headingTo(gate.x - p.hx, gate.z - p.hz);
  p.pace = ASIDE.pace;
  p.label = 'The Patience · standing aside';
  p.aside = true;
}

/** It is done here: through the gate, or round and away from it. */
export function sendPatience(p: Watcher, gate: { x: number; z: number }, how: 'away' | 'gate'): void {
  if (how === 'gate') { p.out = { x: gate.x, z: gate.z }; return; }
  const dx = p.x - gate.x, dz = p.z - gate.z, d = dhypot(dx, dz) || 1;
  p.out = { x: p.x + (dx / d) * LEAVE_OUT, z: p.z + (dz / d) * LEAVE_OUT };
}

/** Turn its nose toward `want`, at most `by` radians. Returns what is left of the turn. */
function turnTo(p: Watcher, want: number, by: number): number {
  const turn = datan2(dsin(want - p.face), dcos(want - p.face));
  p.face += Math.max(-by, Math.min(by, turn));
  return turn;
}

/** One step: it closes on its hold, then turns its nose on her (or side on, if that is how it stands) and keeps it there; or, sent off, turns for the way out and goes. True once it has jumped. */
export function stepPatience(p: Watcher, ship: { x: number; z: number }, dt: number): boolean {
  if (p.out) {
    const dx = p.out.x - p.x, dz = p.out.z - p.z, d = dhypot(dx, dz);
    const off = turnTo(p, headingTo(dx, dz), LEAVE_TURN * dt);
    // (it goes as its nose comes round: a ship that size does not slide sideways)
    const along = Math.max(0, dcos(off));
    p.v = Math.min(LEAVE_TOP, (p.v ?? 0) + LEAVE_GAIN * along * dt);
    const move = Math.min(d, p.v * along * dt);
    if (d > 1e-6) { p.x += (dx / d) * move; p.z += (dz / d) * move; }
    return d - move < 1;
  }
  const dx = p.hx - p.x, dz = p.hz - p.z, d = dhypot(dx, dz);
  // (the brakes go on over the last of it)
  const move = Math.min(d, (p.pace ?? PATIENCE_RATE) * (p.hold === undefined ? 1 : Math.max(0.15, Math.min(1, d / SWING))) * dt);
  if (d > 1e-6) { p.x += (dx / d) * move; p.z += (dz / d) * move; }
  if (p.hold !== undefined) turnTo(p, d > SWING ? headingTo(dx, dz) : p.hold, BROAD_TURN * dt);
  else turnTo(p, d > 4 ? headingTo(dx, dz) : headingTo(ship.x - p.x, ship.z - p.z), PATIENCE_TURN * dt);
  return false;
}
