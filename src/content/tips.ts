// ── Tips on the start-up screen (owner, 29 November 2026) ──────────────────────────────────────────────
// One shows under the gauge each launch (ui/calib.ts). Each is a rule the game really keeps, checked against the code
// it names: never a tip the sim does not back. `key` is the keyboard key shown as a cap; `touch` is the line a touch
// screen reads instead (none: the tip is skipped there); `mode` keeps a tip to the Arcade or the Story.

export interface TipDef {
  key?: string;
  text: string;
  /** A touch screen's line, or null to skip the tip there. Left out: `text` serves both. */
  touch?: string | null;
  mode?: 'arcade' | 'breakout';
}

export const TIPS: readonly TipDef[] = [
  // the roll's moment of invulnerability (sim/tuning.ts ROLL_IFRAMES)
  { key: 'Shift', text: 'Barrel roll: for a moment, nothing can hit you.', touch: 'Roll: for a moment, nothing can hit you.' },
  // the break and reverse (sim/ship.ts breakT)
  { key: 'S', text: 'Flip round to face whatever is chasing you.', touch: 'Reverse flips you round to face a chaser.' },
  // cruisers leave when their time is up (sim/enemies.ts HULLS ttl)
  { text: 'Keep running: cruisers give up the chase in the end.' },
  // a wave that drags on breaks off (sim/pacing.ts PACING.maxLength)
  { text: 'A wave that drags on breaks off. Sometimes lasting is enough.' },
  // self-repair after a quiet spell (sim/repair.ts, the Arcade only)
  { text: 'Keep clear of the fight and the hull mends a plate.', mode: 'arcade' },
  { key: 'F', text: 'Torpedoes. Save them for the big ships.', touch: 'Save your torpedoes for the big ships.' },
  { key: 'Tab', text: 'Change the camera.', touch: null },
];
