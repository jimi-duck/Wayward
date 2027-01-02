import type { Row } from '../../sim/script';
import { MEMORY } from '../sentinels';
import { after, arrive, flag, notice, objective, radio, relay, SAM, wall } from './kit';

// ── The Narrows: one scene (docs/ROAD.md) ──────────────────────────────────
// Custody has locked the Jump Gate. Sam's signal goes in the middle of his
// goodbye, and it is the Governor on the line instead (sim/narrows.ts, run by
// the world). Then Ada's key at the old relay: Winnie wakes up, the gate opens
// at once, and the blockade comes for her. What Winnie kept of Ada's is the page
// she reads as she leaves (content/memories.ts). The handshake sets
// `relay_broadcast`: from then on the hunt knows the route (sim/calloway.ts),
// and the Course screen names Calloway.
// Three people speak: Sam, Calloway and Winnie (owner, 1 January 2027: it was
// five, with two cards back to back and a fight starting behind them).

const STOP = 'narrows';

export const NARROWS_ROWS: Row[] = [
  // ── 1 · Locked ──
  notice('nr_notice', STOP, arrive(), 'amber', 'The Narrows', 'Custody has locked the Jump Gate'),
  objective('nr_objective', STOP, arrive(), 'Reach Ada’s Sentinel', 'Custody has locked the Jump Gate'),
  // the last she hears of him until Yard Nine: cut off mid-word, so nobody has to say he has gone. The Governor calls as it dies
  radio('nr_sam_1', STOP, arrive(8), SAM[0], SAM[1], '“This was your gran’s gate, Juno. Her key’ll wake the Sentinel. And this is as far as my signal goes, mate. You’ve still got the ship to talk to. Listen to h—”', { cue: true, until: 'narrows_gate_open' }),
  wall('nr_lost', STOP, after('nr_sam_1', 1), 'sam_silent'),

  // ── 2 · The key: 2 km from the mast ──
  wall('nr_answer', STOP, relay(), 'clue_relay_answered', { wall: 'relay_broadcast', main: true }),
  wall('nr_lit', STOP, relay(), 'relay_narrows'),
  // Ada's own Sentinel, awake again: what it has kept for twenty-five years. Said at once, over anything: the gate is open, and the blockade is
  // on her, so a line that waited its turn was never heard (1 January 2027)
  radio('nr_sentinel', STOP, relay(), 'Winnie · Gate Sentinel', 'sentinel', MEMORY.narrows!, { urgent: true, cue: 'now' }),

  // ── 3 · Gate open (the world opens it with the key) ──
  // (the long road's next stop: a hub journey's line names the hub it is folded into, sim/world.ts storyGoal)
  objective('nr_gate', STOP, flag('narrows_gate_open'), 'Jump to Wake', 'the gate is open'),
];
