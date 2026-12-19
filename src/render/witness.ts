// ── the Sentinel's wake shot ──────────────────────────────────────────────
// When a Sentinel she has convinced opens (sim/relaywake.ts: its trust phase, or its relay's flag lighting), the chase camera
// stands back and low behind her and turns toward the mast, so the runs climbing to the top are seen past her hull. The ship
// flies as normal under it, as under an arrival's sweep. A fight in range, a pop-up or reduced motion cuts it short or skips it.
// No Three.js here, so the timing is tested headless (tests/witness.test.ts).

/** Seconds to turn toward the mast, the least it holds, the most it holds while the Sentinel is still waking, and the way back. */
export const WITNESS_IN = 0.9;
export const WITNESS_HOLD = 1.8;
export const WITNESS_MAX = 5;
export const WITNESS_OUT = 1.1;

export interface WitnessInput {
  /** The Sentinel is waking now: convinced and climbing, or its relay just lit (not forced). */
  waking: boolean;
  /** No hostile gun can reach her. */
  calm: boolean;
  /** A pop-up or a menu holds the game. */
  paused: boolean;
  reduced: boolean;
}

const smooth = (x: number): number => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };

export class WitnessShot {
  private was = false;
  private t = -1;
  private release = -1;
  private from = 0;

  /** A new world or system: nothing playing, and a Sentinel already awake is not news. */
  reset(): void { this.was = true; this.t = -1; this.release = -1; }

  get active(): boolean { return this.t >= 0; }

  /** The shot's weight, 0 (the usual chase) to 1 (turned to the mast). */
  update(i: WitnessInput, dt: number): number {
    const rise = i.waking && !this.was;
    this.was = i.waking;
    if (rise && !i.reduced && i.calm && this.t < 0) { this.t = 0; this.release = -1; }
    if (this.t < 0) return 0;
    if (!i.paused) this.t += dt;
    const k = smooth(this.t / WITNESS_IN);
    const done = !i.calm || i.reduced || this.t >= WITNESS_MAX || (this.t >= WITNESS_IN + WITNESS_HOLD && !i.waking);
    if (done && this.release < 0) { this.release = 0; this.from = k; }
    if (this.release >= 0) {
      if (!i.paused) this.release += dt * (i.calm ? 1 : 3);
      if (this.release >= WITNESS_OUT) { this.t = -1; return 0; }
      return this.from * (1 - smooth(this.release / WITNESS_OUT));
    }
    return k;
  }
}
