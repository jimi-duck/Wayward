// ── the Narrows: the Governor calls, and the key opens the gate ───────────
// Custody has locked the Narrows' Jump Gate. Sam's signal goes as Juno comes
// in, and the next voice on the line is Governor Calloway's, from the Patience:
// their first encounter. Go home, she says, and have a clean name to do it with
// (the calmer story, 1 January 2027: she used to call in the middle of the
// fight, the moment Ada's note closed, and made that offer four systems on).
// Then Ada's key at the old relay overrides the lock: the gate is open at once
// (`narrows_gate_open`, owner 28 November 2026: no more waiting to fly through)
// and the blockade (the Kind Regard and two pickets) comes for the Wayward,
// whatever Juno told her. The world runs it (sim/world.ts `stepNarrows`); the
// lines are content/script/narrows.ts. Her ship, in sight off the gate while she
// watches, is sim/patience.ts.

/** Seconds after arriving that the Patience calls: Sam has just been cut off (content/script/narrows.ts nr_sam_1). */
export const PATIENCE_AT = 19;
/** ...or units from the relay, if she flies straight at it: the call comes before the key, never on top of it. */
export const PATIENCE_NEAR = 300;
/** The card Calloway calls with. */
export const PATIENCE = 'story_calloway_narrows';
/** Set as the key goes in, and the gate opens. */
export const REBOOTING = 'narrows_reboot';
export const GATE_OPEN = 'narrows_gate_open';
/** Seconds the gate's damping field is down as it restarts: no safe ring, and the blockade comes straight through it. */
export const FIELD_DOWN = 4;

/** Where the scene stands: before the key, the gate restarting, or over (or never: a journey that reaches the Narrows with the key already in). */
export type NarrowsState = 'idle' | 'reboot' | 'done';
