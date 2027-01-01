import { QualityGovernor, keptTier, saveTier, tierIndex, TIERS, type TierState } from '../render/quality';

// ── Race's own quality governor ────────────────────────────────────────────
// Race used to draw at one fixed tier (High on a computer, two pixels per CSS pixel on a Retina screen) with nothing
// watching the frames. It now runs the game's governor (render/quality.ts) on its own terms: each race starts where
// the last one settled on this device and tries one size better during the lights, which are a quick verdict window;
// in the race it draws smaller when frames run slow and gives up a tier only when the sizes are spent; it climbs back
// only at a quiet moment (the pause card, the results). Where the race settled is kept for the next one
// (`wayward.race.tier`; before the first race, the main game's own verdict is a better start than a guess).
// No three.js here: the app reads `tier`, `ratio` and `thirty`, and redraws when a call returns true.

export const RACE_TIER_KEY = 'wayward.race.tier';
/** The main game's kept verdict (main.ts), a starting guess before Race has one of its own. */
const GAME_TIER_KEY = 'wayward.tier';
/** Seconds not judged after a race view is built: the first frames link shaders and fill buffers. */
export const START_GRACE = 1;
/** Seconds not judged after the pause card closes. */
export const RESUME_GRACE = 2;

export interface RaceQualityOptions {
  /** A tier pinned by `?quality=` (its index), or -1. */
  pinned: number;
  /** A phone or a tablet: it starts on Phone and breathes in smaller steps. */
  touch: boolean;
  /** The screen's device pixel ratio. */
  screen: () => number;
  /** A tablet's pixel budget (render/quality.ts tabletRatio), or null. */
  tablet?: (() => number) | null;
  /** The kept verdicts, read once (tests pass their own). */
  kept?: TierState | null;
}

export class RaceQuality {
  readonly gov: QualityGovernor;
  private kept: TierState | null;
  private readonly fresh: number;
  private pinned: boolean;

  constructor(o: RaceQualityOptions) {
    this.fresh = tierIndex(o.touch ? 'phone' : 'high');
    this.pinned = o.pinned >= 0;
    this.kept = o.kept !== undefined ? o.kept : this.pinned ? null : keptTier(RACE_TIER_KEY) ?? keptTier(GAME_TIER_KEY);
    this.gov = new QualityGovernor(this.pinned ? o.pinned : this.kept?.tier ?? this.fresh, this.pinned, undefined, o.touch, o.screen, o.tablet ?? null);
    if (this.kept?.dpr) this.gov.startAt(this.kept.dpr);
    if (this.kept?.thirty) this.gov.thirty = true;
  }

  get tier() { return this.gov.tier; }
  /** Pixels per CSS pixel to draw at. */
  get ratio(): number { return this.gov.drawn; }
  /** Hold an even 30: nothing cheaper is left that pays. */
  get thirty(): boolean { return this.gov.thirty; }

  /**
   * A race is about to be built. Start from the kept verdict, and try one step better (off an even 30, or a size up, never
   * a tier up: a new tier means new shaders in the middle of the lights). Returns true when the tier, size or cap moved.
   */
  start(): boolean {
    const was = this.signature();
    if (!this.pinned && !this.gov.pinned) {
      this.gov.restore(this.kept, this.fresh);
      this.gov.quick = true;
      this.gov.probe(TIERS.indexOf(this.gov.tier));
    }
    this.gov.hold(START_GRACE);
    return this.signature() !== was;
  }

  /** One frame of the race in motion, `dt` real seconds since the last. The lights judge on the quick window. */
  frame(dt: number, lights: boolean): boolean {
    this.gov.quick = lights;
    return this.gov.sample(dt);
  }

  /** Not judged for a while (the pause card just closed, a lost tab). */
  hold(seconds: number): void { this.gov.hold(seconds); }

  /** A quiet moment (the pause card, the results): the size or tier above, if half a minute of frames earned it. */
  quiet(): boolean { return this.gov.stepUp(); }

  /** Settings: pin a tier (its index), or -1 to let the governor pick again from where this device last settled. */
  setPinned(index: number): void {
    this.pinned = index >= 0;
    this.gov.pin(this.pinned ? index : null);
    if (!this.pinned) this.gov.restore(this.kept ?? keptTier(RACE_TIER_KEY) ?? keptTier(GAME_TIER_KEY), this.fresh);
  }

  /** The race is over: keep where it settled, for the next race on this device. Nothing is kept while pinned or mid-trial. */
  keep(): TierState | null {
    if (this.pinned || this.gov.pinned || this.gov.probing) return null;
    const state: TierState = { tier: TIERS.indexOf(this.gov.tier), dpr: this.gov.drawn, ...(this.gov.thirty ? { thirty: true } : {}) };
    this.kept = state;
    saveTier(RACE_TIER_KEY, this.gov.tier.name, this.gov.drawn, this.gov.thirty);
    return state;
  }

  private signature(): string { return `${this.gov.tier.name} ${this.gov.drawn} ${this.gov.thirty}`; }
}
