import type { Row } from '../../sim/script';
import { card, free } from './kit';

// ── Calloway and Juno, leg by leg (content/arc.ts) ────────────────────────
// After the Narrows she watches before she speaks again, and every offer she
// makes later has a reason she has found on the way.

export const ARC_ROWS: Row[] = [
  // the Free Ports: the first offer, and it is a hook (a clean name for a question owed)
  card('arc_name', 'f_saltquay', free(40), 'offer_identity'),
];
