// The Duel's drawing size: a small governor of its own (the game's QualityGovernor also moves tiers, which would mean a
// new view mid-round). It watches the real time between frames while a round is flying and draws smaller when frames
// run slow, a step at a time; it climbs back only after a long steady spell, never to a size it found slow, and the
// size it settles on is kept for the next visit. No three.js here: the app reads `scale` and resizes.

/** The sizes, as shares of the tier's own pixel ratio. */
export const DUEL_SCALES = [1, 0.85, 0.75, 0.67, 0.58] as const;

/** Frames slower than this on average (seconds) are slow: under about 50 a second. */
const SLOW = 1 / 50;
/** Frames at least this quick on average are steady (the screen's own 60, give or take). */
const STEADY = 1 / 57;
/** Seconds of slow frames before a step down; of steady frames before a step back up. */
const SLOW_FOR = 2;
const STEADY_FOR = 25;
/** Seconds ignored after a move or a break (a new size, the cover, a card): the first frames are slow for their own reasons. */
const GRACE = 1.5;

export class DuelSize {
  step: number;
  /** The smallest step it may climb back to: a size found slow is not tried again this visit. */
  private top = 0;
  private avg = SLOW;
  private grace = GRACE;
  private slowFor = 0;
  private steadyFor = 0;

  constructor(start = 0) {
    this.step = Math.max(0, Math.min(DUEL_SCALES.length - 1, Math.round(start) || 0));
  }

  get scale(): number { return DUEL_SCALES[this.step]!; }

  /** Not flying (a card, the cover, a pause): the next frames are not judged until the grace has passed. */
  rest(): void { this.grace = GRACE; this.slowFor = 0; }

  /** One frame of a round in flight, `dt` real seconds after the last. Returns true when the size moved. */
  frame(dt: number): boolean {
    if (!(dt > 0) || dt > 0.25) { this.rest(); return false; } // a stall from the tab or the system, not the drawing
    if (this.grace > 0) { this.grace -= dt; this.avg = dt; return false; }
    this.avg += (dt - this.avg) * 0.08;
    if (this.avg > SLOW) { this.slowFor += dt; this.steadyFor = 0; } else { this.slowFor = 0; if (this.avg < STEADY) this.steadyFor += dt; }
    if (this.slowFor >= SLOW_FOR && this.step < DUEL_SCALES.length - 1) {
      this.top = Math.max(this.top, this.step + 1);
      this.step++;
      this.moved();
      return true;
    }
    if (this.steadyFor >= STEADY_FOR && this.step > this.top) {
      this.step--;
      this.moved();
      return true;
    }
    return false;
  }

  private moved(): void { this.slowFor = 0; this.steadyFor = 0; this.grace = GRACE; }
}
