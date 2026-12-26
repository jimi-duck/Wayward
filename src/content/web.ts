import { MODS_OF, markId, type PartSystem } from './parts';

// ── the refit bay's web ───────────────────────────────────────────────────
// Every part the Wayward can fit, laid out for the bay: a tab per system
// (content/parts.ts), read left to right. Column 1 is the system's Mark
// ladder (Mk I to V, and on past V in the Story); column 2 its slot A mods,
// open at Mk II; column 3 its slot B mods, open at Mk IV. One mod per slot.
// The Hull tab also holds the Reactor, the one part that raises the ship's
// Load rating; the Signals tab (the Story only) holds the yard's quiet kit
// and the people you know (content/modules.ts), which the cards and the
// endings read.
//
// Every part adds to one Load (sim/budgets.ts; the bay calls it Power). Past
// the rating the ship gets slower off the mark, slower at the top and slower
// to fire, never useless; the Reactor brings it back into trim, and never
// for free.
// Nothing comes out once it is in, so the bay shows what an install leaves.

export type Tab = 'guns' | 'ordnance' | 'drive' | 'defence' | 'hull' | 'rig' | 'signals';

/** A tab's name (the system it holds, in a word) and three plain words for what is in it. */
export interface TabDef { name: string; sub: string; }

export const TABS: Record<Tab, TabDef> = {
  guns: { name: 'Lasers', sub: 'Damage · fire rate · range' },
  ordnance: { name: 'Torpedoes', sub: 'Blasts · homing · mines' },
  drive: { name: 'Engines', sub: 'Speed · turning · plasma' },
  defence: { name: 'Shields', sub: 'Shield · flak · lightning' },
  hull: { name: 'Hull', sub: 'Plates · rams · reactor' },
  rig: { name: 'Utility', sub: 'Tractor · finds · tricks' },
  signals: { name: 'Signals', sub: 'Stealth · sensors · contacts' },
};
export const TAB_ORDER = Object.keys(TABS) as Tab[];

/** The ship's one load: what its parts draw, against what it is rated for. */
export interface Budget { load: number; }

/** The stock ship's rating, before the Reactor raises it. */
export const RATINGS: Readonly<Budget> = Object.freeze({ load: 24 });
/** What the stock ship draws before anything is fitted: the lasers and the shield. */
export const STOCK_DRAW: Readonly<Budget> = Object.freeze({ load: 5 });
/** Fitted on every ship from the start: the torpedo bay. */
export const STOCK: Readonly<Record<string, number>> = Object.freeze({ tp_bay: 1 });

/**
 * The Story's prices, in Cyrite (sim/bay.ts `cost`). A Mark costs `mark` by its level (past Mk V, `beyond` times the one
 * before); a slot A mod `modA`, a slot B mod `modB`; the Reactor starts at `fitting` and climbs by `fittingGrowth`. Every
 * level already fitted on the ship adds `ship` to every price, so a bigger ship is dearer to grow. The yard's kit (the
 * Signals tab) costs `kit` by its column. The torpedo bay, which the opening's work bay fits on the company's account, costs `bay`.
 */
export const STORY_PRICE = { bay: 20, mark: [0, 30, 45, 65, 95, 135], beyond: 1.4, modA: 70, modB: 120, ship: 0.04, fitting: 25, fittingGrowth: 1.15, kit: [0, 30, 45, 60] } as const;
/** The Arcade mode's one price, in Krail, for every level of every part, and the Krail at which its bay opens by itself (the owner's call, BALANCE.md). */
export const ARCADE_PRICE = 30;

export interface WebNode {
  id: string;
  tab: Tab;
  /** Column, 1 to 3: the Mark, slot A, slot B. */
  tier: number;
  /** Lane within the tab, 0 at the top, for the bay's layout. */
  row: number;
  /** Any one of these fitted opens it. None: open from the start. */
  from?: string[];
  /** What each level adds to the ship's load. */
  draw: Partial<Budget>;
  /** What each level adds to the ship's rating (the Reactor). */
  gives?: Partial<Budget>;
  /** Story mode only. */
  story?: boolean;
}

/** Nodes of the bay's own, with no upgrade behind them: they raise the rating. */
export interface Fitting { id: string; name: string; text: string; max: number; }

export const FITTINGS: Fitting[] = [
  { id: 'rx_core', name: 'Reactor', text: 'More power for your parts.', max: 3 },
];
export const FITTING: Record<string, Fitting> = Object.fromEntries(FITTINGS.map((f) => [f.id, f]));

const n = (id: string, tab: Tab, tier: number, row: number, from: string[] | null, load: number, more: Partial<WebNode> = {}): WebNode =>
  ({ id, tab, tier, row, ...(from ? { from } : {}), draw: { load }, ...more });

/** A system's column: its Mark, then its two slots of three mods, each slot opened by the Mark. */
function system(tab: PartSystem, extra: WebNode[] = [], markRow = 1): WebNode[] {
  const mk = markId(tab);
  return [
    n(mk, tab, 1, markRow, null, 1),
    ...MODS_OF(tab, 'a').map((id, i) => n(id, tab, 2, i, [mk], 2)),
    ...MODS_OF(tab, 'b').map((id, i) => n(id, tab, 3, i, [mk], 2)),
    ...extra,
  ];
}

export const WEB: WebNode[] = [
  ...system('guns'),
  // where the column holds a second part, the Mark stands two rows from it so their names never touch
  ...system('ordnance', [n('tp_bay', 'ordnance', 1, 0, null, 2)], 2),
  ...system('drive'),
  ...system('defence'),
  ...system('hull', [n('rx_core', 'hull', 1, 2, null, 0, { gives: { load: 5 } })], 0),
  ...system('rig'),

  // ── signals: the yard's quiet kit and the people you know (the Story mode) ──
  n('md_baffles', 'signals', 1, 0, null, 1, { story: true }),
  n('md_array', 'signals', 1, 1, null, 1, { story: true }),
  n('md_spoofer', 'signals', 2, 0, ['md_baffles'], 1, { story: true }),
  n('md_jammer', 'signals', 2, 1, ['md_array'], 1, { story: true }),
  n('md_ghost', 'signals', 3, 0, ['md_spoofer', 'md_jammer'], 1, { story: true }),
  n('md_ledger', 'signals', 1, 2, null, 0, { story: true }),
  n('md_names', 'signals', 2, 2, ['md_ledger'], 0, { story: true }),
  n('md_dock', 'signals', 3, 2, ['md_ledger'], 0, { story: true }),
];

export const NODE: Record<string, WebNode> = Object.fromEntries(WEB.map((w) => [w.id, w]));
