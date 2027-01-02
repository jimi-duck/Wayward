import type { Row } from '../../sim/script';
import { arrive, DORIS, radio } from './kit';

// ── spreading the truth (owner, 29 November 2026) ────────────────────────
// The road is about three things: open the gates, learn why they were shut,
// and carry the truth further. Each of Ada's memories goes out down every
// relay Juno has woken. Until 1 January 2027 a notice said so every time, and
// somebody she had met rang to say they had heard it. Now the one who matters
// does: Doris.

export const TRUTH_ROWS: Row[] = [
  // Doris, who has been telling everyone, tells Juno who she is: the Slow Door's one new thing, and the first thing said there, while it is
  // quiet (after Ada's note it was said over the jump; 1 January 2027). ADA-1 answers (script/core.ts sd_core_doris), and then it is left to
  // sink in. What the Sentinels promised, and she kept, is the page on the way out
  radio('sd_heard', 'slowdoor', arrive(6), DORIS[0], DORIS[1], '“Juno? It’s Doris. Can you keep a secret? That night, they told me to shut my gate. I said no. So they switched me off. Missed a bit, didn’t they?”', { cue: true }),
  // (the Seam's memory goes out in Sam's own card: content/legs.ts seam_sam)
];
