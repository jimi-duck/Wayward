// ── Tips on the start-up screen (owner, 29 November 2026) ──────────────────────────────────────────────
// They turn under the gauge while the game gets ready (ui/calib.ts). Each is a rule the game really keeps, checked against
// the code it names: never a tip the sim does not back. `cat` is the onboard computer's heading for it; `key` is the
// keyboard key shown as a cap and `pad` the controller button (input/gamepad.ts); `touch` is the line a touch screen reads
// instead (null: the tip is skipped there), and `pad: null` skips it on a controller; `mode` keeps a tip to the Arcade or
// the Story.

export interface TipDef {
  cat: string;
  key?: string;
  /** The controller button, or null to skip the tip on a controller. Left out: no button for it. */
  pad?: string | null;
  text: string;
  /** A touch screen's line, or null to skip the tip there. Left out: `text` serves both. */
  touch?: string | null;
  mode?: 'arcade' | 'breakout';
}

export const TIPS: readonly TipDef[] = [
  // the roll's moment of invulnerability (sim/tuning.ts ROLL_IFRAMES); B or RB on a pad
  { cat: 'Flight tip // Evasion', key: 'Shift', pad: 'B', text: 'Barrel roll: for a moment, nothing can hit you.', touch: 'Roll: for a moment, nothing can hit you.' },
  // the break and reverse (sim/ship.ts breakT); L3 or the d-pad's down on a pad
  { cat: 'Flight tip // Manoeuvre', key: 'S', pad: 'L3', text: 'Flip round to face whatever is chasing you.', touch: 'Reverse flips you round to face a chaser.' },
  // cruisers leave when their time is up (sim/enemies.ts HULLS ttl)
  { cat: 'Tactical // Pursuit', text: 'Keep running: cruisers give up the chase in the end.' },
  // a wave that drags on breaks off (sim/pacing.ts PACING.maxLength)
  { cat: 'Tactical // Waves', text: 'A wave that drags on breaks off. Sometimes lasting is enough.' },
  // self-repair after a quiet spell (sim/repair.ts, the Arcade only)
  { cat: 'Ship systems // Hull', text: 'Keep clear of the fight and the hull mends a plate.', mode: 'arcade' },
  { cat: 'Weapons // Torpedoes', key: 'F', pad: 'X', text: 'Torpedoes. Save them for the big ships.', touch: 'Save your torpedoes for the big ships.' },
  // the Wanted bar (sim/world.ts heatRate): it climbs in a fight and while she lingers; told here, not on the HUD (owner, 4 December 2026)
  { cat: 'Tactical // Wanted', text: 'Wanted rises while you fight or linger. Keep moving.', mode: 'breakout' },
  // the Navigation screen (ui/nav.ts)
  { cat: 'Ship systems // Navigation', key: 'M', pad: null, text: 'Pick where you are going on the Navigation screen.', touch: 'Pick where you are going: Navigation, on the pause menu.', mode: 'breakout' },
  // the camera has no pad button
  { cat: 'Ship systems // View', key: 'Tab', pad: null, text: 'Change the camera.', touch: null },
];
