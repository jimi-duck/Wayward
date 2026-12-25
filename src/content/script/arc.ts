import type { Row } from '../../sim/script';
import { card, free } from './kit';

// ── Calloway and Juno, leg by leg (content/arc.ts) ────────────────────────
// After the Narrows she watches before she speaks again, and every offer she
// makes later has a reason she has found on the way.

export const ARC_ROWS: Row[] = [
  // the Slow Door: the first offer, and it is a hook (a clean name for a question owed, which she calls in at the Threshold). It was Saltquay's,
  // which is folded into Yard Nine and never flown, so nobody was made it (25 December 2026); this quiet gate has no choice of its own
  card('arc_name', 'slowdoor', free(14), 'offer_identity'),
];
