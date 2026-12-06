// ── what a Sentinel weighs ────────────────────────────────────────────────
// The owner's design (6 December 2026): a woken Sentinel decides whether Juno's account makes sense, not whether it likes her.
// It holds the records of the regions before its own (the Wall's rows, content/wall.ts) and the hub's Board, and it believes her
// if she can show at least TRUST_SHARE of them. What she found in its own region counts for her too, never against her (it can't
// ask for what lies past its own gate), and so do her right Board answers. The opening's rows (at -1) everyone holds: not weighed.
// Someone who explored is believed; someone who rushed to the gate has to force it. Plain data, no state of its own.

import { WALL } from '../content/wall';
import { boardFlag } from '../content/board';

/** The share of the records she must hold for a Sentinel to believe her. */
export const TRUST_SHARE = 0.5;

/** The records a Sentinel in `region` weighs: how many she holds, and how many it knows of. */
export function sentinelRecords(flags: ReadonlySet<string>, region: number, board: readonly string[] = []): { found: number; of: number } {
  const rows = WALL.filter((w) => w.at >= 0 && w.at <= region);
  const of = rows.filter((w) => w.at < region).length + board.length;
  const found = rows.filter((w) => flags.has(w.flag)).length + board.filter((c) => flags.has(boardFlag(c, true))).length;
  return { found: Math.min(found, of), of };
}

/** Whether it believes her. */
export const believes = (r: { found: number; of: number }): boolean => r.found >= Math.ceil(r.of * TRUST_SHARE);
