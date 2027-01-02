import type { Row } from '../../sim/script';
import { FRIEND_FLAGS, FRIENDS, ROLL_CALLED, SPEAKERS } from '../friends';
import { LAST_CALL } from '../calloway';
import { DORIS, SAM, after, arrive, flag, leave, notice, objective, radio, relay, wall } from './kit';

// ── the Threshold: the last stop as a scene ───────────────────────────────
// Wane Rest, before the last gate. Everyone she helped flies in, no more than
// four of them speak, and then it is Calloway, the First Sentinel's question
// and Juno's answer (the calmer story, 1 January 2027; docs/ROAD.md "The
// Threshold scene"). In order, one voice at a time:
//   1 · she flies in; the Patience is in sight across the gate (sim/patience.ts), and the goal says so
//   2 · who came: their ships from behind her, one friend after another (sim/gathering.ts), and a word from the first four (content/friends.ts)
//   3 · Calloway's last card, once they have had their say (sim/calloway.ts finaleCard): she stands aside, or the Patience has to be beaten
//   4 · the First Sentinel, woken by the gate, asks what the gates are for, and Winnie knows (content/sentinels.ts, sim/relaywake.ts)
//   5 · it calls the roll of every Sentinel she woke, Doris makes sure of her own, and the gate opens (sim/gathering.ts)
//   · Ada's memory 8 on the page (ui/close.ts), and then the First Sentinel's question is Juno's to answer: the choice (ui/ending.ts)
// A last broadcast from the government, the Thren who were never there, the friends' second roll call over the fight and the Survey Office's
// scientist, whose jobs left the road, went on 2 January 2027: half of it was never heard, and the rest was said twice.

const STOP = 'l_wane';
const ALL = [...FRIEND_FLAGS];

export const THRESHOLD_ROWS: Row[] = [
  // 1 · where she is going, and who is in the way; and the way out, once the First Sentinel is awake
  objective('th_go', STOP, arrive(), 'Fly to the last gate', 'Calloway’s in the way', { main: true }),
  objective('th_way', STOP, leave(), 'Fly through the last gate', undefined, { if: { has: ['relay_l_wane'] } }),

  // 2 · who came
  notice('th_came', STOP, arrive(5), 'teal', 'You’re not alone', 'they came to see it open', { if: { any: ALL } }),
  notice('th_alone', STOP, arrive(5), 'white', 'Nobody came', 'it’s just you and the Governor', { if: { not: ALL } }),
  // (each only if fewer than four of those before them are here, and once the notice has been read; what is left goes unsaid once Calloway calls)
  ...FRIENDS.map((f, i): Row => radio(f.row, STOP, after('th_came', 7), f.from, f.caller, f.line, { if: { has: [f.flag], few: { of: ALL.slice(0, i), under: SPEAKERS } }, until: LAST_CALL })),

  // 3 · Sam, let go by Calloway at the gate (sim/calloway.ts: she stands aside, or the Patience is beaten here), before anybody else has a word
  radio('th_sam_free', STOP, flag('sam_freed'), SAM[0], SAM[1], '“Juno? They’ve let me go! Stuck me in a shuttle. No guards, nothing. I’m all right. Go on. Open it!”', { urgent: true, cue: true }),

  // 5 · the last Sentinel is awake. It calls the roll, and leaves out the one who has been on the air all along
  wall('th_relay', STOP, relay(), 'relay_l_wane', { main: true, urgent: true }),
  radio('th_doris', STOP, flag(ROLL_CALLED), DORIS[0], DORIS[1], '“And Doris. Don’t anybody forget Doris.”', { urgent: true, cue: true, if: { has: ['warden_note_4'] } }),
  // ...and with every one of them named, it opens
  notice('th_open', STOP, flag('last_gate_open'), 'teal', 'Ada’s key works', 'the last gate is open', { urgent: true }),
];
