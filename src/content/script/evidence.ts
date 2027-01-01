import type { Row } from '../../sim/script';
import { free, wall } from './kit';

// ── the present-day evidence ──────────────────────────────────────────────
// Four Wall clues that show the Severance still running (docs/archive/STORY_DIRECTION.md
// §3): the allocation tables, the debt transfer clause, the attrition schedule,
// the sealed Survey reports. Each row sets its clue (`wall`) as it triggers;
// each answers a broadcast the player has already heard (content/wall.ts `says`).

export const EVIDENCE_ROWS: Row[] = [
  // Lantern Mile: the Survey Office's sealed reports. It goes in the file; the scientist who rang to say so is gone (owner, 1 January 2027)
  wall('ev_survey', 'd_lantern', free(30), 'clue_survey'),
];
