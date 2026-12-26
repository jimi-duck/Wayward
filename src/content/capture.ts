import type { CardDef } from '../sim/comms';
import { CALLOWAY_FACE, HUNCH_LINES } from './calloway';

// ── capture that continues ────────────────────────────────────────────────
// Story delivery plan, pillar 5 (owner, 4 December 2026: "sure"). In a hub
// system, a wreck with Calloway there is not the end of the journey: she takes
// Juno aboard the Patience, asks her questions, and lets her go back into the
// same system, a little poorer or with the cutter on her tail. The system starts
// again from its arrival; what she found there stays found.

/** Set on the journey by a capture (sim/journey.ts endSortie); the next sortie opens the card, and its answer clears it. */
export const HELD_FLAG = 'held_by_calloway';
/** Wanted she flies back into after saying nothing: the cutter's clock is already run (content/hubs.ts). */
export const HELD_SILENT_HEAT = 0.75;

const hunch = (k: string) => ({ if: { hunch: k }, text: HUNCH_LINES[k]! });

export const CAPTURE_CARDS: CardDef[] = [
  {
    id: 'calloway_held', kind: 'warning', caller: 'calloway', trigger: 'story', face: CALLOWAY_FACE, glass: 'red', status: 'Held',
    from: 'Governor Idris Calloway · aboard the Patience', title: 'Aboard the Patience',
    text: '“You’ve told me more than you meant to, Juno. I’m not arresting you today. I want to see where you go next.”',
    lines: ['port', 'mining', 'transit', 'contested', 'straight'].filter((k) => HUNCH_LINES[k]).map(hunch),
    choices: [
      {
        id: 'pay', label: 'Let her take the hold', tone: 'pay', hint: 'You give her all your Cyrite. She lets you go.',
        win: { text: 'She takes the Cyrite and opens the airlock', cyrite: '-all', heat: -1, unflag: HELD_FLAG },
      },
      {
        id: 'silent', label: 'Say nothing', tone: 'refuse', hint: 'Keep your Cyrite. She lets you go, then sends a ship after you.',
        win: { text: '“Then run. I’ll be watching.”', heat: HELD_SILENT_HEAT, unflag: HELD_FLAG },
      },
    ],
  },
];
