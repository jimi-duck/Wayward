// ── The jump's veil (#warp): the page goes pale teal at the end of a jump, then lifts onto the next system ─────────
// After a jump the new system is built and its shaders linked behind the veil, the world held (main.ts settle). On a
// slow device that took up to 20 s, all of it a flat pale screen: the "whiteout after the first jump". Now the hold is
// capped, a hold that runs on sinks to dark space (#warp-dim) instead of staying pale, and a veil left fully up while
// the world flies on is taken down whatever held it. Pure: main.ts steps it once a frame.

/** The longest the world is held behind the veil for a new system to load (s). Whatever is still linking then hitches in view. */
export const SETTLE_MAX = 4;
/** A hold longer than this starts to sink from pale to dark (s), over `DIM_IN`, to `DIM_TOP` opacity of dark over the pale. */
export const DIM_AT = 0.35, DIM_IN = 0.6, DIM_TOP = 0.94;
/** The veil fully up for this long while the world is flying (not held, not over) is stuck: it comes down (s). */
export const STUCK = 1.5;

export interface Veil {
  /** The world is held while the new system loads. */
  settling: boolean;
  /** When this hold began (ms, performance.now()). */
  since: number;
  /** The hold is over and the veil lifts: 1 down to 0. */
  lift: number;
  /** The pale veil's opacity, 0 to 1. */
  veil: number;
  /** The dark cover's opacity over it, 0 to DIM_TOP. */
  dim: number;
  /** Seconds the veil has been fully up with the world flying. */
  stuck: number;
  /** A stuck veil was taken down: the jump's own veil is ignored until it falls by itself. */
  cleared: boolean;
}

export const newVeil = (): Veil => ({ settling: false, since: 0, lift: 0, veil: 0, dim: 0, stuck: 0, cleared: false });

/** Hold the world behind the veil, from `now` (ms). The page also sinks the dark in by a CSS transition (#warp-dim.holding), which
 * runs on the compositor: a hold is mostly the page linking shaders, when no frame comes to step this. */
export function holdVeil(v: Veil, now: number): void {
  v.settling = true;
  v.since = now;
}

export function liftVeil(v: Veil): void {
  v.settling = false;
  v.lift = 1;
}

export interface VeilFrame {
  /** Real seconds since the last frame. */
  dt: number;
  /** The page's clock (ms, performance.now()). */
  now: number;
  /** How far the jump itself has taken the screen to pale (Sector.warpVeil). */
  warp: number;
  /** She is coming out of the wormhole: the veil lifts quickly, onto the throat. */
  exiting: boolean;
  /** The run is over (World.phase 'over'): the veil fades off the next screen. */
  over: boolean;
  /** The world is stepping (not paused, no pop-up). */
  flying: boolean;
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function stepVeil(v: Veil, f: VeilFrame): void {
  if (v.settling) {
    v.veil = 1;
    v.dim = DIM_TOP * smooth(DIM_AT, DIM_AT + DIM_IN, (f.now - v.since) / 1000);
    v.stuck = 0;
    return;
  }
  if (v.cleared && f.warp < 0.01) v.cleared = false;
  const warp = v.cleared ? 0 : f.warp;
  if (v.lift > 0) v.lift = Math.max(0, v.lift - f.dt / (f.exiting ? 0.3 : 0.7));
  v.veil = v.lift > 0 ? Math.max(v.lift, warp) : f.over ? Math.max(0, v.veil - f.dt / 0.9) : warp;
  // the dark goes with the pale, never ahead of it
  v.dim = Math.min(v.dim, DIM_TOP * v.lift);
  // the jump's own veil is fully up for its last half second; up longer with the world flying, nothing is coming to lift it
  v.stuck = v.veil >= 0.99 && f.flying && !f.over ? v.stuck + f.dt : 0;
  if (v.stuck > STUCK) { v.lift = 0; v.veil = 0; v.dim = 0; v.stuck = 0; v.cleared = true; }
}
