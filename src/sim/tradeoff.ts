import { WEB } from '../content/web';
import { bump } from '../content/parts';
import { blockOf, cost, type BayCtx } from './bay';
import { felt, upgradeFigures, type Fig, type Levels } from './build';
import { budgets, overloaded, weightFuel, WEIGHT_FUEL } from './budgets';

// ── the whole trade, before the button ────────────────────────────────────
// What buying one more level of a part does, in one place: what it gains, what
// the ship loses in handling and cooldown, what each jump costs in extra fluid
// and which rating it pushes past. Plain data, no sentences: the bay turns it
// into words. The numbers all come from sim/build.ts and sim/budgets.ts.

export interface TradeEntry {
  /** The figure's name (content key; the UI puts it through t()). */
  label: string;
  /** The change as a share of what it was (0.12 is +12%), or null where the figure comes from nothing. */
  change: number | null;
  /** The change in the figure's own unit, signed. */
  delta: string;
  /** Whether the ship is better for it. */
  better: boolean;
}

export interface Tradeoff {
  /** What the part gains: damage, rate, reach, shield and the rest. */
  gains: TradeEntry[];
  /** Acceleration, top speed and turn rate: the upgrade's own and the loads', net. */
  handling: TradeEntry[];
  /** How often the guns and the roll are ready: net. */
  cooldown: TradeEntry[];
  /** Cyrite of jump fluid each jump costs more (or less) after this level; 0 in the Arcade, and held at `WEIGHT_FUEL.max`. */
  jumpFluid: number;
  /** The ratings this level runs past (or deeper past). */
  overBudget: boolean;
  /** Cyrite, as the button says. */
  price: number;
}

const HANDLING = new Set(['Acceleration', 'Top speed', 'Turn rate']);
const COOLDOWN = new Set(['Roll every', 'Laser shots/sec']);

const entry = (f: Fig): TradeEntry => ({ label: f.label, change: f.change, delta: f.delta, better: !f.cost });

/** What one more level of `id` changes, from the build `levels`. Changes too small to feel are left out. */
export function tradeoff(levels: Levels, id: string, arcade: boolean): Tradeoff {
  const lv = levels[id] ?? 0, next = bump(levels, id);
  const figs = upgradeFigures(levels, id, arcade).filter((f) => !f.minor);
  const gains: TradeEntry[] = [], handling: TradeEntry[] = [], cooldown: TradeEntry[] = [];
  for (const f of figs) {
    if (f.label === 'Load rating') continue; // the Reactor's room is the gauge's business
    (HANDLING.has(f.label) ? handling : COOLDOWN.has(f.label) ? cooldown : gains).push(entry(f));
  }
  const was = budgets(levels), now = budgets(next), over0 = overloaded(levels), over1 = overloaded(next);
  return {
    gains, handling, cooldown,
    jumpFluid: arcade ? 0 : Math.min(WEIGHT_FUEL.max, weightFuel(next)) - weightFuel(levels),
    overBudget: over1 && (!over0 || now.use.load > was.use.load),
    price: cost(id, lv + 1, arcade, levels),
  };
}

// ── what lifts a stat ─────────────────────────────────────────────────────
// For the bars along the bottom of the bay: which parts would move acceleration,
// top speed or cooldown, best first, so a player who wants more speed knows what to fit.

export type FeltKey = 'accel' | 'speed' | 'cooldown';

export interface Lift {
  id: string;
  /** The stat's change as a share of what it is now (0.12 is 12% better). */
  gain: number;
  /** Fitted now (or one Cyrite short), or waiting on another part first. */
  ready: boolean;
  /** What it waits on, when it is not ready. */
  wait?: 'path' | 'needs';
}

/** The parts that would make `key` better by at least 1% with one more level, best first. Cooldown is better lower. */
export function lifters(ctx: BayCtx, key: FeltKey, limit = 3): Lift[] {
  const now = felt(ctx.levels)[key], out: Lift[] = [];
  for (const node of WEB) {
    const why = blockOf(node.id, ctx);
    if (why !== null && why !== 'krail' && why !== 'path' && why !== 'needs') continue;
    const after = felt({ ...ctx.levels, [node.id]: (ctx.levels[node.id] ?? 0) + 1 })[key];
    const gain = key === 'cooldown' ? (now - after) / now : (after - now) / now;
    if (gain >= 0.01) out.push({ id: node.id, gain, ready: why === null || why === 'krail', ...(why === 'path' || why === 'needs' ? { wait: why } : {}) });
  }
  return out.sort((a, b) => Number(b.ready) - Number(a.ready) || b.gain - a.gain).slice(0, limit);
}
