import { MODULE_BY_ID } from '../content/modules';
import { UPGRADE, upgradeText } from '../content/upgrades';
import { ARCADE_PRICE, FITTING, NODE, STOCK, STORY_PRICE, WEB, type WebNode } from '../content/web';
import { budgets, overBy } from './budgets';
import { available, branchLevels, computeStats, gains, type Levels } from './build';
import { WAY, bump, isWay, markOfWay, waysOf, type PartSystem } from '../content/parts';
import { dpow } from '../core/dmath';

// ── the refit bay: what can be fitted, what it costs, what it leaves ──────
// The rules over content/web.ts. Building happens only in the bay: in the Arcade mode it opens by itself once a price of Krail is aboard
// and the alert is clear, and every level costs the same; in the Story mode
// you open it (in flight when the alert is clear, and always at a port) and
// the price is the tier's, raised by every level already on the ship. You pay
// Cyrite and fit one level at a time. In the Story mode every install is
// fitted only while docked, and the ladders go on without end (`limitOf`).
// Nothing comes out again. This module only answers questions about a
// build; the world keeps the Krail and the levels and calls `install`.

export interface BayCtx {
  levels: Levels;
  /** Long-term unlocks (locked upgrades need them). */
  unlocked: ReadonlySet<string>;
  /** Factions whose capital ship was destroyed this run: their tech can be fitted. */
  techs: ReadonlySet<string>;
  /** The arcade (its own modules) or the Story mode (its own, and the yard's). */
  arcade: boolean;
  /** Story: docked at a work bay, where every install is fitted. */
  docked?: boolean;
  /** Cyrite aboard to pay with. */
  krail: number;
  /** The Arcade: how many times the bay has shut this run, so each opening deals a little differently (the same opening always deals the same). */
  deal?: number;
  /** The Arcade: cards dealt at the last opening and not taken, which come round again less readily. */
  passed?: readonly string[];
  /** The training: the one node the bay offers. */
  only?: string;
}

/** Why a node cannot be fitted now, first reason first. */
export type Block =
  | 'full' // every level fitted, or (an endless ladder) a further level would change nothing
  | 'mode' // not in this mode
  | 'locked' // needs a long-term unlock
  | 'tech' // needs her capital ship destroyed
  | 'path' // nothing it comes from is fitted
  | 'needs' // the upgrade's own rules: what it requires, a specialisation taken, a branch not deep enough
  | 'yard' // fitted only at a port
  | 'krail'; // not enough Cyrite

/** The levels a node was written with: the Arcade's limit, and where the Story's ladder starts to fade (`overhaul`, sim/build.ts). */
export const maxLevel = (id: string): number => UPGRADE[id]?.max ?? FITTING[id]?.max ?? MODULE_BY_ID[id]?.max ?? 0;

/** Does the Story keep this node's ladder going past its written top? The Marks, the yard modules that change the stat block, and the Reactor. */
export const endless = (id: string): boolean => FITTING[id] !== undefined || UPGRADE[id]?.kind === 'stat' || !!MODULE_BY_ID[id]?.stats;

/**
 * The most levels of a node this mode lets you fit: no end in the Story where the ladder is endless; as written in the
 * Arcade, except the Reactor, which never runs out, so a long run can always buy
 * back the speed and cooldown its parts cost.
 */
export const limitOf = (id: string, arcade: boolean): number => ((arcade ? FITTING[id] !== undefined : endless(id)) ? Infinity : maxLevel(id));

/** A node's name, and what its level `lv` does, in English (the caller translates). A way goes by its own ("Harder hits"). */
export const nodeName = (id: string): string => UPGRADE[id]?.name ?? FITTING[id]?.name ?? MODULE_BY_ID[id]?.name ?? WAY[id]?.name ?? id;
export const nodeText = (id: string, lv: number): string => (UPGRADE[id] ? upgradeText(UPGRADE[id]!, lv) : FITTING[id]?.text ?? MODULE_BY_ID[id]?.text ?? WAY[id]?.text ?? '');

/** Whether a fitting is yard work: in the Story every install is, so it needs a work bay (a port). */
const yardWork = (id: string, _lv: number, arcade: boolean): boolean => !arcade && NODE[id] !== undefined;

/** Levels fitted beyond what the ship left with: every price rises with them. */
export function built(levels: Levels): number {
  let n = 0;
  // a way is a level of its Mark, counted there already
  for (const [id, lv] of Object.entries(levels)) if (!isWay(id)) n += Math.max(0, lv - (STOCK[id] ?? 0));
  return n;
}

/**
 * Cyrite for level `lv` (1 up) of a node: ARCADE_PRICE in the Arcade mode. In the Story a Mark costs its level's
 * price, a mod its slot's, the Reactor and the yard's kit their own climb, all dearer by `ship` for every level fitted
 * on the whole ship (STORY_PRICE, content/web.ts). The yard's work is in the price.
 */
export function cost(id: string, lv: number, arcade: boolean, levels: Levels = {}): number {
  // a way costs its Mark's next level, whatever `lv` says (its own count is not the Mark's)
  if (isWay(id)) { const mk = markOfWay(id); return cost(mk, (levels[mk] ?? 0) + 1, arcade, levels); }
  const node = NODE[id];
  if (!node) return Infinity;
  if (arcade) return ARCADE_PRICE;
  const P = STORY_PRICE, u = UPGRADE[id];
  let base: number;
  if (id === 'tp_bay') base = P.bay;
  else if (FITTING[id]) base = P.fitting * dpow(P.fittingGrowth, lv - 1);
  else if (node.tab === 'signals' || !u) base = P.kit[Math.min(node.tier, P.kit.length - 1)]! * dpow(1.25, lv - 1);
  else if (u.kind === 'stat') base = lv < P.mark.length ? P.mark[lv]! : P.mark[P.mark.length - 1]! * dpow(P.beyond, lv - P.mark.length + 1);
  else base = node.tier >= 3 ? P.modB : P.modA;
  return Math.max(5, Math.round((base * (1 + P.ship * built(levels))) / 5) * 5);
}

export { budgets, overBy } from './budgets';

/** Why `id` cannot be fitted now, or null if it can. A way answers for its Mark, and is full on its own where its step would change nothing. */
export function blockOf(id: string, ctx: BayCtx): Block | null {
  if (isWay(id)) {
    const mk = markOfWay(id);
    if ((ctx.levels[mk] ?? 0) >= limitOf(mk, ctx.arcade)) return 'full';
    if (wayFull(ctx.levels, id)) return 'full';
    return blockRest(mk, ctx, cost(id, 0, ctx.arcade, ctx.levels));
  }
  const node = NODE[id];
  if (!node) return 'mode';
  const lv = ctx.levels[id] ?? 0;
  if (lv >= limitOf(id, ctx.arcade)) return 'full';
  // an endless ladder ends where a further level would change nothing (a physical limit, like the plates or the shield charges)
  if (lv >= maxLevel(id) && !FITTING[id] && !ctx.arcade && !gains(ctx.levels, id) && !wayLeft(id, ctx.levels)) return 'full';
  return blockRest(id, ctx, cost(id, lv + 1, ctx.arcade, ctx.levels));
}

/** Would one more step of a way give nothing it promises: its key figure held by the caps, or (with none) nothing at all? */
function wayFull(levels: Levels, id: string): boolean {
  const key = WAY[id]!.key;
  return key ? computeStats(levels)[key] === computeStats(bump(levels, id))[key] : !gains(levels, id);
}

/** Would one of a Mark's ways still change the ship? */
const wayLeft = (id: string, levels: Levels): boolean => id.startsWith('mk_') && NODE[id] !== undefined && NODE[id]!.tab !== 'signals' && waysOf(NODE[id]!.tab as PartSystem).some((y) => !wayFull(levels, y.id));

/**
 * The way a Mark's next level goes when nobody chooses (the pilot): the open way with the fewest steps, so the levels
 * spread; null if none is open.
 */
export function wayFor(markId: string, ctx: BayCtx): string | null {
  const node = NODE[markId];
  if (!node || node.tab === 'signals') return null;
  const open = waysOf(node.tab as PartSystem).filter((y) => { const b = blockOf(y.id, ctx); return b === null || b === 'krail'; });
  return open.sort((a, b) => (ctx.levels[a.id] ?? 0) - (ctx.levels[b.id] ?? 0))[0]?.id ?? null;
}

/** The reasons after "full": the mode, the unlocks, the path, the rules, the yard, the price. */
function blockRest(id: string, ctx: BayCtx, price: number): Block | null {
  const node = NODE[id]!, lv = ctx.levels[id] ?? 0;
  const u = UPGRADE[id];
  if ((u?.arcade && !ctx.arcade) || (node.story && ctx.arcade)) return 'mode';
  if (u?.locked && !ctx.unlocked.has(id)) return 'locked';
  if (u?.tech && !ctx.techs.has(u.tech)) return 'tech';
  if (lv === 0 && node.from && !node.from.some((f) => (ctx.levels[f] ?? 0) > 0)) return 'path';
  if (u && !available(u, ctx.levels, ctx.unlocked, !ctx.arcade && endless(id))) return 'needs';
  if (yardWork(id, lv + 1, ctx.arcade) && !ctx.docked) return 'yard';
  return ctx.krail < price ? 'krail' : null;
}

/** Fit one more level of `id`: the new levels and what it cost, or why not. */
export function install(id: string, ctx: BayCtx): { levels: Levels; cost: number } | Block {
  const why = blockOf(id, ctx);
  if (why) return why;
  const lv = ctx.levels[id] ?? 0;
  return { levels: bump(ctx.levels, id), cost: cost(id, lv + 1, ctx.arcade, ctx.levels) };
}

/** The nodes of a tab that could be fitted were there Krail enough: what the bay lights as available. */
export function reachable(ctx: BayCtx, nodes: readonly WebNode[] = WEB): WebNode[] {
  const rich = { ...ctx, krail: Infinity };
  return nodes.filter((w) => {
    const b = blockOf(w.id, rich);
    return b === null;
  });
}

/** How many modules could be fitted right now, price and place all met: what the port tells of its bay. */
export function affordable(ctx: BayCtx): number {
  return WEB.filter((w) => (!ctx.only || w.id === ctx.only) && blockOf(w.id, ctx) === null).length;
}

/** A new ship's levels: the stock fit. */
export const stockLevels = (): Levels => ({ ...STOCK });

/** The cheapest module that only wants Krail to be fitted: what the HUD counts toward. Null when nothing is in reach. */
export function cheapest(ctx: BayCtx): { id: string; cost: number } | null {
  let best: { id: string; cost: number } | null = null;
  for (const w of WEB) {
    const b = blockOf(w.id, ctx);
    if (b !== null && b !== 'krail') continue;
    const c = cost(w.id, (ctx.levels[w.id] ?? 0) + 1, ctx.arcade, ctx.levels);
    if (!best || c < best.cost) best = { id: w.id, cost: c };
  }
  return best;
}

// ── suggestions ───────────────────────────────────────────────────────────
// What the bay puts first, and what Auto-refit fits: a few modules that suit
// the ship as it is, so a player who does not want to plan never has to read
// the web. Deterministic (no dice), so the same ship gets the same picks.

/** How many suggestions the bay shows. */
export const PICKS = 3;

/** How much a module suits this build: leaning to what is fitted, a system early, and a fitting when its budget is short. */
function suits(id: string, ctx: BayCtx, affinity: Map<string, number>, systems: number): number {
  const { use, cap } = budgets(ctx.levels);
  const node = NODE[id]!;
  if (FITTING[id]) return use.load >= cap.load - 1 ? 9 : 0.2;
  const u = UPGRADE[id];
  // a yard module (the Story mode): each changes how a system plays
  if (!u) return MODULE_BY_ID[id] ? 1.6 : 0.2;
  let v = 1 + u.tags.reduce((a, t) => a + Math.min(4, affinity.get(t) ?? 0), 0) * 0.6;
  if (u.kind === 'system' && systems < 2) v += 1.2;
  if (u.kind === 'spec' || u.kind === 'synergy' || u.kind === 'tech') v += 2.5;
  // a module that would run the ship over a rating (the warning lights) counts for less
  if (use.load + (node.draw.load ?? 0) > cap.load) v *= 0.45;
  return v;
}

/**
 * The bay's suggestions: up to PICKS modules that can be fitted now or want
 * only Krail, best first, each from a different tab where it can.
 */
export function quickPicks(ctx: BayCtx, n = PICKS): WebNode[] {
  if (ctx.only) return WEB.filter((w) => w.id === ctx.only);
  if (ctx.arcade && n === PICKS) return arcadePicks(ctx);
  const affinity = new Map<string, number>();
  for (const [id, lv] of Object.entries(ctx.levels)) for (const t of UPGRADE[id]?.tags ?? []) affinity.set(t, (affinity.get(t) ?? 0) + lv);
  const systems = Object.keys(ctx.levels).filter((id) => UPGRADE[id]?.kind === 'system' && (ctx.levels[id] ?? 0) > 0).length;
  const scored = WEB
    .filter((w) => { const b = blockOf(w.id, ctx); return b === null || b === 'krail'; })
    .map((w) => ({ w, v: suits(w.id, ctx, affinity, systems) / Math.sqrt(cost(w.id, (ctx.levels[w.id] ?? 0) + 1, ctx.arcade, ctx.levels) / 40) }))
    .sort((a, b) => b.v - a.v || a.w.id.localeCompare(b.w.id));
  // a spread: different tabs, and no more than one new system at a time
  const out: WebNode[] = [];
  const isNew = (w: WebNode) => UPGRADE[w.id]?.kind === 'system' && !(ctx.levels[w.id] ?? 0);
  const fits = (w: WebNode, spread: boolean) => !out.includes(w) && (!isNew(w) || !out.some(isNew)) && (!spread || !out.some((o) => o.tab === w.tab));
  for (const { w } of scored) if (out.length < n && fits(w, true)) out.push(w);
  for (const { w } of scored) if (out.length < n && fits(w, false)) out.push(w);
  for (const { w } of scored) if (out.length < n && !out.includes(w)) out.push(w);
  return out;
}

// ── the Arcade's three picks ──────────────────────────────────────────────
// Always one of each: a gun, a defence, a part of the ship, in that order, so
// the cards read the same every time and nothing is a mystery. Each is the
// module that suits the ship best in its role (what it already leans to, a
// basic early, what its budgets need), nudged by a deterministic shuffle of
// the opening so the same ship is not dealt the same cards twice. One slot
// in three, in turn, is an explorer: it prefers a part of the ship you have
// not touched, so a run can wander off its first idea. The Reactor is not
// a pick: it comes only when the ship runs near or over its Load rating,
// as the one card in the ship's slot.

/** Branches the ship leaves with already (lasers, and the torpedo bay): never new. */
const STOCK_BRANCH: ReadonlySet<string> = new Set(['laser', 'torpedo']);

export type PickRole = 'weapons' | 'defence' | 'ship';
const PICK_ROLES: readonly PickRole[] = ['weapons', 'defence', 'ship'];

/** Which of the three a node is: its upgrade's category, and the ship's for a fitting. */
export const roleOf = (id: string): PickRole => UPGRADE[isWay(id) ? markOfWay(id) : id]?.cat ?? 'ship';

/** A steady number from 0 to 1 for a card at an opening: nothing random about it, so the bay and the HUD agree. */
function shuffle(id: string, deal: number, progress: number): number {
  let h = 2166136261;
  for (const c of `${id}:${deal}:${progress}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000;
}

/** How far over a rating (a share of it) before its fitting is offered at every opening in the Arcade. */
export const SAG = 0.25;

/** The fitting a ship has run short of, if any: it takes the ship's slot, being the thing that stops the rest. */
function shortOf(ctx: BayCtx): string | null {
  const { use, cap } = budgets(ctx.levels);
  // A ship run well over (a quarter past its rating, where the guns and the drive are felt to sag) is offered the Reactor at
  // every opening, passed over or not: the late run must never be left slow with no way out. Near the rating it asks
  // every other opening, and one passed over waits a few openings before it asks again.
  if (overBy(use.load, cap.load) >= SAG) return 'rx_core';
  const deal = ctx.deal ?? 0, asked = !ctx.passed?.includes('rx_core') || deal % 3 === 0;
  if (cap.load - use.load < 1 && deal % 2 === 0 && asked) return 'rx_core';
  return null;
}

function arcadePicks(ctx: BayCtx): WebNode[] {
  // the ship leaves with lasers and torpedoes, so those are what it starts out leaning to
  const affinity = new Map<string, number>([['laser', 1], ['torpedo', 1]]);
  for (const [id, lv] of Object.entries(ctx.levels)) for (const t of UPGRADE[id]?.tags ?? []) affinity.set(t, (affinity.get(t) ?? 0) + lv);
  const systems = Object.keys(ctx.levels).filter((id) => UPGRADE[id]?.kind === 'system' && (ctx.levels[id] ?? 0) > 0).length;
  const progress = built(ctx.levels), early = progress < 5;
  const deal = ctx.deal ?? 0, explorer = PICK_ROLES[deal % PICK_ROLES.length]!;
  const open = WEB.filter((w) => { const b = blockOf(w.id, ctx); return b === null || b === 'krail'; });
  const need = shortOf(ctx);
  const score = (w: WebNode, role: PickRole): number => {
    let v = suits(w.id, ctx, affinity, systems);
    // a basic first, the late rungs later
    if (early) v *= w.tier <= 1 ? 1.5 : w.tier >= 3 ? 0.6 : 1;
    // and the guns the ship already has, over a new toy, until it has a few fitted
    if (early && UPGRADE[w.id]?.kind === 'stat' && (UPGRADE[w.id]!.branch === 'laser' || UPGRADE[w.id]!.branch === 'torpedo')) v *= 1.7;
    // the explorer wants something this ship has none of
    const u = UPGRADE[w.id];
    if (role === explorer && u && u.kind !== 'tech' && !STOCK_BRANCH.has(u.branch) && branchLevels(ctx.levels, u.branch) === 0) v *= 2.2;
    if (ctx.passed?.includes(w.id)) v *= 0.2;
    return v * (0.7 + 0.6 * shuffle(w.id, deal, progress));
  };
  const out: WebNode[] = [];
  for (const role of PICK_ROLES) {
    const fix = role === 'ship' ? open.find((w) => w.id === need) : undefined;
    const best = fix ?? open
      .filter((w) => !FITTING[w.id] && roleOf(w.id) === role && !out.includes(w))
      .map((w) => ({ w, v: score(w, role) }))
      .sort((a, b) => b.v - a.v || a.w.id.localeCompare(b.w.id))[0]?.w;
    // the ship's slot, with no part left to fit, offers the Reactor, which opens more
    const spare = role === 'ship' && !best ? open.find((w) => w.id === 'rx_core') : undefined;
    if (best ?? spare) out.push((best ?? spare)!);
  }
  // a role with nothing left to fit: the best of what remains
  const rest = open.filter((w) => !FITTING[w.id] && !out.includes(w)).sort((a, b) => score(b, roleOf(b.id)) - score(a, roleOf(a.id)) || a.id.localeCompare(b.id));
  for (const w of rest) if (out.length < PICKS) out.push(w);
  // a Mark is dealt as one of its ways, turned by the same shuffle, so the same ship is offered a different way next time
  return out.map((w) => wayCard(w, ctx, deal, progress));
}

/** A Mark's card as one of its ways that would still change the ship (the Arcade deals ways; the Story lays them out to choose). */
function wayCard(w: WebNode, ctx: BayCtx, deal: number, progress: number): WebNode {
  const sys = w.id.startsWith('mk_') ? w.tab : null;
  if (!sys || sys === 'signals') return w;
  const open = waysOf(sys).filter((y) => blockOf(y.id, { ...ctx, krail: Infinity }) === null);
  if (!open.length) return w;
  const pick = open.map((y) => ({ y, v: (ctx.passed?.includes(y.id) ? 0.3 : 1) * shuffle(y.id, deal, progress) })).sort((a, b) => b.v - a.v)[0]!.y;
  return { ...w, id: pick.id };
}
