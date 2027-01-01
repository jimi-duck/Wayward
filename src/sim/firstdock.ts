import { cost, quickPicks, roleOf } from './bay';
import { lockLifted } from './postjump';
import { stepOf } from './tutor';
import type { World } from './world';

// ── the first dock: supplies, a refit, then out ────────────────────────────
// The owner, 12 December 2026: the first stop needs to teach buying supplies
// and upgrading the ship. The first dock after Sam's code (Halden's fuel dock,
// or Ringhold's depot if she calls there first) is a guided visit with no card
// of its own: the dock screen lights three steps in order (fill the supplies,
// fit a first upgrade, then out: cast off, or whoever at this dock has a word
// for her on the way, content/berths.ts), each with one line that says why. Nothing is
// locked, any step can be skipped, and it happens once a journey. If her
// Cyrite will not cover a full fill and the bay's Start here part, Sam sends
// the difference. Docs: docs/ONBOARDING.md, "The first dock".

/** Set when the guided visit is over (she cast off): it never comes again. */
export const TAUGHT = 'stores_taught';
/** Set when Sam's top-up has been paid, so a load never pays it twice. */
export const GIFTED = 'sam_topup';
/** Set by the first plate the supplies patch in flight, so its notice shows once. */
export const PATCH_SEEN = 'patch_seen';
/** The most Sam sends: he is broke too (tuned on the hub pilot, docs/BALANCE-HUBS.md). */
export const GIFT_MAX = 120;

/** One guided visit: what she has done since she docked. Kept on the world while she is docked, across trips into the bay. */
export interface FirstDock {
  /** Supplies bought this visit. */
  bought: number;
  /** She opened the refit bay (a skip of the supplies step counts too). */
  bay: boolean;
  /** Parts fitted this visit. */
  fitted: number;
  /** Cyrite Sam sent as she docked. */
  gift: number;
  /** The bay's Start here part, fixed as she docked so the step and the bay agree. */
  starter: string | null;
}

export type GuideStep = 'supplies' | 'refit' | 'launch';

/** Does this dock teach? The Story, past Sam's code, out of the training, and not taught before. */
export const shouldGuide = (w: World): boolean => !!w.bk && w.mode === 'breakout' && !w.bk.def.expanse && lockLifted(w.flags) && !w.flags.has(TAUGHT) && !stepOf(w);

/** The part the bay marks Start here: the first suggestion that defends the ship (a chase is coming), else the first suggestion. */
export function starterPick(w: World): { id: string; cost: number } | null {
  const ctx = w.bayCtx(), picks = quickPicks(ctx);
  const p = picks.find((n) => roleOf(n.id) === 'defence') ?? picks[0];
  return p ? { id: p.id, cost: cost(p.id, (ctx.levels[p.id] ?? 0) + 1, false, ctx.levels) } : null;
}

/** What a full fill of the supplies costs here. */
export const fillCost = (w: World): number => Math.max(0, w.supplyMax - w.supplies) * w.prices.supplies;

/** Begin a guided visit as she docks (World.dock): pick the Start here part and pay Sam's top-up, once a journey. */
export function beginFirstDock(w: World): FirstDock | null {
  if (!shouldGuide(w)) return null;
  const start = starterPick(w);
  let gift = 0;
  if (!w.flags.has(GIFTED)) {
    gift = Math.max(0, Math.min(GIFT_MAX, Math.ceil(fillCost(w) + (start?.cost ?? 0) - w.cyrite)));
    w.flags.add(GIFTED);
    w.cyrite += gift;
  }
  return { bought: 0, bay: false, fitted: 0, gift, starter: start?.id ?? null };
}

/** The step in hand, or null when this dock does not teach. */
export function guideStep(w: World): GuideStep | null {
  const g = w.firstDock;
  if (!g || !w.docked) return null;
  if (!g.bought && !g.bay && w.supplies < w.supplyMax) return 'supplies';
  if (!g.fitted && g.starter) return 'refit';
  return 'launch';
}

/** The Start here part while the refit step is still to come, else null. */
export const startHere = (w: World): string | null => (w.firstDock && !w.firstDock.fitted ? w.firstDock.starter : null);

/** What each step says on the dock screen: the step's name, what to do, and why (English; the screen translates). */
export const STEP_COPY: Record<GuideStep, { name: string; line: string; why: string }> = {
  supplies: { name: 'Supplies', line: 'Start here · fill your supplies', why: 'They patch you up in flight and keep you going between gates.' },
  refit: { name: 'Refit', line: 'Next · fit your first upgrade', why: 'The bay marks one part Start here. You’ll be glad of it later.' },
  launch: { name: 'Cast off', line: 'Ready · cast off when you are', why: 'Every dock sells supplies and fits upgrades. Spend your Cyrite on the ship.' },
};

/** ...and what the last one says where somebody here is waiting to talk to her ({who}). */
export const MEET_COPY: { name: string; line: string; why: string } = { name: 'Meet {who}', line: 'Ready · {who} wants a word', why: 'Every dock sells supplies and fits upgrades. See who’s here on your way out.' };

/** Sam's line with his top-up, shown on the dock screen (he is on the radio, not here). */
export const GIFT_LINE = 'Sam sent {n} Cyrite · “Spend it on the ship, not on me.”';
