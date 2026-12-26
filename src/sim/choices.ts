import { FOLLOW_AT, GROWS, MOD_SLOT, MODS_OF, PAIR_AT, PAIRINGS, PART_SYSTEM, SLOT_AT, SYSTEMS, markId, type Pairing, type PartSystem } from '../content/parts';
import { UPGRADE } from '../content/upgrades';
import { identity, type Levels } from './build';

// ── the choices in the bay ────────────────────────────────────────────────
// Each system's Mark ladder opens two forks: at level 2 one mod of three
// (slot A), at level 4 one of three or four (slot B). Taking one closes the
// others for the journey (or the run). At level 3 two systems pair; at level 5
// the mods you took grow. The bay reads it all from here, so a choice shows
// what it closes, what it grows into and what the ship becomes before it is
// made (owner, 26 December 2026: "more like my choices are important").

export type Slot = 'a' | 'b';

export interface Fork {
  sys: PartSystem;
  slot: Slot;
  /** The Mark that opens it. */
  at: number;
  /** Its mods in this mode, in the bay's order. */
  mods: string[];
  /** The mod taken, if any. */
  chosen: string | null;
  /** The Mark is there and nothing is taken yet: the choice is waiting. */
  open: boolean;
}

/** A slot's mods in this mode: the Story leaves out the Arcade's own. */
export const slotMods = (sys: PartSystem, slot: Slot, arcade: boolean): string[] =>
  MODS_OF(sys, slot).filter((id) => arcade || !UPGRADE[id]?.arcade);

export function fork(sys: PartSystem, slot: Slot, levels: Levels, arcade: boolean): Fork {
  const mods = slotMods(sys, slot, arcade);
  const chosen = mods.find((id) => (levels[id] ?? 0) > 0) ?? null;
  return { sys, slot, at: SLOT_AT[slot], mods, chosen, open: !chosen && (levels[markId(sys)] ?? 0) >= SLOT_AT[slot] };
}

/** The fork a mod belongs to, or null for anything else. */
export function forkOf(id: string, levels: Levels, arcade: boolean): Fork | null {
  const slot = MOD_SLOT[id], sys = PART_SYSTEM[id];
  return slot && sys ? fork(sys, slot, levels, arcade) : null;
}

/** Every fork of the ship, system by system. */
export const forks = (levels: Levels, arcade: boolean): Fork[] =>
  SYSTEMS.flatMap((sys) => (['a', 'b'] as const).map((slot) => fork(sys, slot, levels, arcade)));

/** What taking this mod would close: the rest of its fork, while nothing in it is taken. */
export function closes(id: string, levels: Levels, arcade: boolean): string[] {
  const f = forkOf(id, levels, arcade);
  return f && !f.chosen ? f.mods.filter((m) => m !== id) : [];
}

/** The mod taken in this one's place, when another of its fork is fitted. */
export function closedBy(id: string, levels: Levels, arcade: boolean): string | null {
  const f = forkOf(id, levels, arcade);
  return f?.chosen && f.chosen !== id ? f.chosen : null;
}

/** What a mod grows into at level 5 of its system, in a sentence, or null. */
export const growth = (id: string): string | null => GROWS[id] ?? null;

/** The pairings a part is one half of, with the other half. */
export function pairsOf(id: string): Array<{ pairing: Pairing; other: { id: string; lv?: number } }> {
  return PAIRINGS.filter((p) => p.needs.some((n) => n.id === id)).map((p) => ({ pairing: p, other: p.needs.find((n) => n.id !== id)! }));
}

/** A step on a Mark's ladder that does more than add numbers. */
export interface Milestone {
  at: number;
  kind: 'choose' | 'pair' | 'grow';
  /** choose: the fork it opens. */
  fork?: Fork;
  /** pair: what it pairs with. */
  pairs?: Array<{ pairing: Pairing; other: { id: string; lv?: number } }>;
  /** grow: the mods taken that grow. */
  grows?: string[];
}

/** The steps of a system's ladder that open a choice, pair it or grow its mods, levels 1 to 5. */
export function milestones(sys: PartSystem, levels: Levels, arcade: boolean): Milestone[] {
  const out: Milestone[] = [];
  const a = fork(sys, 'a', levels, arcade), b = fork(sys, 'b', levels, arcade);
  out.push({ at: a.at, kind: 'choose', fork: a });
  const pairs = pairsOf(markId(sys));
  if (pairs.length) out.push({ at: PAIR_AT, kind: 'pair', pairs });
  out.push({ at: b.at, kind: 'choose', fork: b });
  const mods = [a.chosen, b.chosen].filter((m): m is string => !!m);
  const any = [...a.mods, ...b.mods].some((m) => growth(m));
  if (any) out.push({ at: FOLLOW_AT, kind: 'grow', grows: mods.filter((m) => growth(m)) });
  return out.sort((x, y) => x.at - y.at);
}

/** The ship's build name (sim/build.ts identity) after one more level of `id`, where it would change; else null. */
export function becomes(levels: Levels, id: string): string | null {
  const now = identity(levels).title, then = identity({ ...levels, [id]: (levels[id] ?? 0) + 1 }).title;
  return then !== now ? then : null;
}
