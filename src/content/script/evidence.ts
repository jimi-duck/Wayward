import type { Row } from '../../sim/script';
import { ANALYST, free, radio } from './kit';

// ── the present-day evidence ──────────────────────────────────────────────
// Four Wall clues that show the Severance still running (docs/archive/STORY_DIRECTION.md
// §3): the allocation tables, the debt transfer clause, the attrition schedule,
// the sealed Survey reports. Each row sets its clue (`wall`) as it triggers;
// each answers a broadcast the player has already heard (content/wall.ts `says`).

export const EVIDENCE_ROWS: Row[] = [
  // Lantern Mile: the Survey, off the record
  radio('ev_survey', 'd_lantern', free(30), ANALYST[0], ANALYST[1], '“Off the record? The more Cyrite we dig up, the more Thren turn up. Every single year. And every report about it gets locked in a drawer.”', { wall: 'clue_survey' }),
];
