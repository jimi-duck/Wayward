import type { Comer } from '../../sim/gathering';
import type { Row } from '../../sim/script';
import { CPS } from './broadcasts';
import { ALLIES } from '../waves';
import { LAST_CALL } from '../calloway';
import { ANALYST, DORIS, SAM, after, arrive, flag, notice, objective, radio, relay } from './kit';

// ── the Threshold: the last stop as a scene ───────────────────────────────
// Wane Rest, before the last gate (docs/archive/STORY_DIRECTION.md, plan "The Threshold
// as a scene"). Beats in order, one voice at a time:
//   1 · approach: Thane's last broadcast, on every band
//   2 · they gather: the Thren close round the gate
//   3 · who came: every ally the player built flies in together (sim/gathering.ts), and speaks if there is room before the gate;
//       whoever did not get to is named at the last relay (sim/relaywake.ts callCover), so each is heard once
//   4 · Calloway holds the gate herself (her last card, sim/calloway.ts)
//   5 · the last relay, by the gate: woken under her guns, allies on the ring (spaceways plan, step 7)
//       (its Sentinel is the First, and it asks what Ada was afraid of: content/sentinels.ts FIRST_ASKS, sim/relaywake.ts)
//   · Ada's note 8, and Juno's answer (ui/ending.ts)
//   6 · the choice: the four endings, each a political future

const STOP = 'l_wane';
/** One who came: their own line, only if the player built them, and unsaid once Calloway calls. */
const came = (id: string, from: string, caller: string, text: string, has: string): Row =>
  radio(id, STOP, after('th_gather', 4), from, caller, text, { if: { has: [has] }, until: LAST_CALL });

export const THRESHOLD_ROWS: Row[] = [
  // 1 · approach
  radio('th_thane', STOP, arrive(4), CPS, 'office', '“This is Commissioner Thane, on every channel. If that gate opens tonight, whatever comes through it is her fault.”'),

  // 2 · they gather. On its own clock since 25 December 2026, not after a quiet moment for Thane: Calloway called four seconds after the
  // arrival, the fight never let up, and nobody who came was ever heard. The lane is longer too (content/road.ts `lane`)
  notice('th_gather', STOP, arrive(8), 'white', 'The Thren', 'gathering round the last gate'),

  // 3 · who came: their ships first, all at once, then their words, in this order, as far as there is time for them
  ...ALLIES.map((f, i): Row => ({ ...notice(`th_came_${i}`, STOP, after('th_gather', 4), 'teal', 'You’re not alone', 'they came to see it open'), if: { has: [f], not: ALLIES.slice(0, i) } })),
  came('th_hester', 'Hester Vane', 'miners', '“It’s Hester. Every rig you ever stood up for is here. You didn’t think we’d miss this, did you?”', 'thread_crews_2'),
  // the Drift she walked to the gate in the Marches (content/situations.ts drift_walk), unless she took their cases since (sim/evidence.ts)
  came('th_walk', 'Ma Saffi', 'frontier', '“Ma Saffi, with the whole Drift behind me. You walked us to our gate, love. So we’ve come to walk you to yours.”', 'drift_stands'),
  // Ilse and the Quiet Line, whose medicine she slipped past Kellern's patrols at Halden's Reach (content/favours.ts crate; it was Owen Pike's
  // line until 1 January 2027, and his jobs left the road)
  came('th_ilse', 'Ilse Marrow', 'miners', '“Ilse here. The whole Quiet Line’s turned up. So much for quiet.”', 'line_stands'),
  // and Dunne, whose slow hauler she saw home in the Belt (the job is called The Long Walk; the fleet is not hers)
  came('th_dunne', 'Hauler Dunne', 'miners', '“Dunne. One engine, still going. Wouldn’t miss this for the world.”', 'job_long_walk_won'),
  came('th_analyst', ANALYST[0], ANALYST[1], '“Survey Office. Officially, I’m off sick. Unofficially, I’ve brought every report they ever hid.”', 'thread_survey_2'),
  { id: 'th_alone', stop: STOP, on: after('th_gather', 6), if: { not: [...ALLIES] }, do: { notice: { tone: 'white', headline: 'Nobody came', reason: 'just you, and them' } } },

  // 4 · Calloway: the gate is hers
  { ...notice('th_ready', STOP, after('th_gather', 14), 'teal', 'The last gate', 'Calloway’s standing in front of it'), main: true },
  objective('th_go', STOP, after('th_ready', 0), 'Fly to the last gate', 'Wake the First Sentinel · Calloway’s in the way'),
  // Sam, let go by Calloway at the gate (sim/calloway.ts: she stands aside, or the Patience is beaten here)
  radio('th_sam_free', STOP, flag('sam_freed'), SAM[0], SAM[1], '“Juno? They’ve let me go! Stuck me in a shuttle. No guards, nothing. I’m all right. Go on. Open it!”'),
  // 5 · the last relay (spaceways plan, step 7): woken under her guns, whoever came on the ring; the gate opens on it
  { id: 'th_relay', stop: STOP, on: relay(), wall: 'relay_l_wane', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the last gate is open' } }, main: true, urgent: true },
  // the First Sentinel calls the roll (content/sentinels.ts FIRST_OPENS), and leaves out the one who has been on the air all along
  radio('th_doris', STOP, after('th_relay', 6), DORIS[0], DORIS[1], '“And Doris. Don’t anybody forget Doris.”', { urgent: true, if: { has: ['warden_note_4'] } }),
];

/** Who came, as hulls (sim/gathering.ts): they fly in together once the Thren have gathered, and line the lane to the gate. */
export const GATHERING: Comer[] = [
  { flag: 'thread_crews_2', row: 'th_hester', variant: 'barge', n: 3, tag: 'Hester’s rigs' },
  { flag: 'drift_stands', row: 'th_walk', variant: 'hauler', n: 4, tag: 'The Drift' },
  { flag: 'line_stands', row: 'th_ilse', variant: 'liner', n: 3, tag: 'The Quiet Line' },
  { flag: 'job_long_walk_won', row: 'th_dunne', variant: 'hauler', n: 1, tag: 'Hauler Dunne' },
  { flag: 'thread_survey_2', row: 'th_analyst', variant: 'liner', n: 1, tag: 'Survey Office' },
];
