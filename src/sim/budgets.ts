import { RATINGS, STOCK, STOCK_DRAW, WEB, type Budget } from '../content/web';
import type { Stats } from './stats';

// ── the ship's load, felt ─────────────────────────────────────────────────
// Every part adds to one Load (content/web.ts), and the ship is rated for so
// much of it; the Reactor raises the rating. The bay shows the gauge and
// what it does to the ship:
//
//   acceleration and helm · top speed · the guns' cooldown
//
// Every part nudges the ship a little, in proportion to the rating, so a ship
// that has grown handles a little differently with each part and never all
// at once. Past the rating (the warning light) the cost climbs faster. Each
// effect has a floor, so an overloaded ship is worse, never useless. The
// nudge is measured from the stock ship, which flies as it always did.

export const FEEL = {
  /** Per share of the rating drawn above the stock ship's draw: the nudge every part adds. */
  soft: { accel: 0.14, turn: 0.07, speed: 0.13, cool: 0.19 },
  /** Per share of the rating run over: what the warning light costs, on top. */
  over: { accel: 0.7, turn: 0.55, speed: 0.8, cool: 1.2 },
  /** Share of the rating the ship carries before the nudge starts: the first parts up to it cost nothing. */
  free: 0.75,
  /** The least each can fall to. */
  floor: { accel: 0.55, turn: 0.6, speed: 0.6, cool: 0.5 },
} as const;

/**
 * The Story's weight on the drive: every point of load over the rating costs this much more Cyrite
 * per jump, up to the cap. A heavy ship still flies, and still jumps; it just burns more.
 */
export const WEIGHT_FUEL = { perLoad: 1, max: 6 } as const;

/** What a build draws and what it is rated for. */
export function budgets(levels: Record<string, number>): { use: Budget; cap: Budget } {
  const use: Budget = { ...STOCK_DRAW }, cap: Budget = { ...RATINGS };
  for (const node of WEB) {
    const lv = levels[node.id] ?? 0;
    if (!lv) continue;
    use.load += (node.draw.load ?? 0) * lv;
    if (node.gives) cap.load += (node.gives.load ?? 0) * lv;
  }
  return { use, cap };
}

/** How far over the rating, as a share of it (0 when within). */
export const overBy = (use: number, cap: number) => Math.max(0, use - cap) / Math.max(1, cap);

/** Cyrite a jump costs extra for the load carried over the rating (0 within it). */
export function weightFuel(levels: Record<string, number>): number {
  const { use, cap } = budgets(levels);
  return Math.min(WEIGHT_FUEL.max, Math.ceil(Math.max(0, use.load - cap.load) * WEIGHT_FUEL.perLoad));
}

/** Whether the build runs over its rating: the warning light (for the HUD's quiet line, the chart and the bay). */
export function overloaded(levels: Record<string, number>): boolean {
  const { use, cap } = budgets(levels);
  return use.load > cap.load;
}

/** What the ship leaves with draws: the nudge counts from here, so the stock ship flies as it always did. */
const STOCK_USE: Readonly<Budget> = budgets(STOCK).use;

/** The load as a share of the rating, counted from the stock ship's draw or from `FEEL.free` of the rating, whichever is more. */
const softOf = (use: number, cap: number, stock: number) => Math.max(0, use - Math.max(stock, FEEL.free * cap)) / Math.max(1, cap);

/**
 * What a build's load does to the ship, as multipliers (1 is the stock ship): acceleration, top speed and turn
 * (lower is worse), and cooldown (higher is worse: the time the guns take to cycle).
 */
export function feel(levels: Record<string, number>): { accel: number; speed: number; turn: number; cooldown: number } {
  const { use, cap } = budgets(levels), { soft: k, over: o, floor: f } = FEEL;
  const sl = softOf(use.load, cap.load, STOCK_USE.load), ol = overBy(use.load, cap.load);
  return {
    accel: Math.max(f.accel, 1 - k.accel * sl - o.accel * ol),
    speed: Math.max(f.speed, 1 - k.speed * sl - o.speed * ol),
    turn: Math.max(f.turn, 1 - k.turn * sl - o.turn * ol),
    cooldown: 1 / Math.max(f.cool, 1 - k.cool * sl - o.cool * ol),
  };
}

/** Make the stat block feel the load. Mutates and returns it. Applied after the caps: it only ever slows things. */
export function feelBudgets(s: Stats, levels: Record<string, number>): Stats {
  const f = feel(levels);
  s.accel *= f.accel;
  s.speed *= f.speed;
  s.turn *= f.turn;
  s.bankRefill /= f.cooldown;
  s.torpReload *= f.cooldown;
  s.mineInterval *= f.cooldown;
  s.arcInterval *= f.cooldown;
  // every shot feels it a little, not only the bank
  s.laserCooldown *= 1 + (f.cooldown - 1) * 0.5;
  return s;
}
