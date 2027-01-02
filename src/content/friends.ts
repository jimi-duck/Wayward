// ── everyone she helped, at the last gate ─────────────────────────────────
// Wane Rest, before the last gate (docs/ROAD.md, "The Threshold scene"). One
// favour, one friend (the calmer story, 1 January 2027): six from the road
// (content/favours.ts) and three from the places she may have stopped at
// (content/missions.ts). Every one of them who came flies in from behind her
// and is there to see (sim/gathering.ts), and is a gun on the ring while she
// wakes the First Sentinel (sim/relaywake.ts). No more than four of them
// speak: the first four here who came (content/script/threshold.ts).

export interface Friend {
  /** The flag that says she helped them. */
  flag: string;
  /** Their row in the script, and who says it. */
  row: string;
  from: string;
  caller: string;
  line: string;
  /** What they came in, one hull each (sim/enemies.ts VARIANTS), and what the scope calls them. */
  ships: readonly string[];
  tag: string;
}

/** How many of them speak. */
export const SPEAKERS = 4;

/** The First Sentinel has called every name on the roll (sim/gathering.ts): Doris's cue. */
export const ROLL_CALLED = 'roll_called';
/** Calloway is out of it: beaten, let go or stood aside. Kept in the save, so a game closed after that opens again at what comes next. */
export const CALLOWAY_DONE = 'calloway_done';

export const FRIENDS: readonly Friend[] = [
  // the Drift families she walked to their gate (the flag goes if she took their cases since: sim/evidence.ts)
  {
    flag: 'drift_stands', row: 'th_walk', from: 'Ma Saffi', caller: 'frontier', ships: ['hauler', 'hauler', 'hauler'], tag: 'Ma Saffi · the Drift',
    line: '“Ma Saffi, with the whole Drift behind me. You walked us to our gate, love. So we’ve come to walk you to yours.”',
  },
  // any one of the three jobs for the rigs
  {
    flag: 'thread_crews_1', row: 'th_hester', from: 'Hester Vane', caller: 'miners', ships: ['barge', 'barge'], tag: 'Hester’s rigs',
    line: '“It’s Hester. Every rig you ever stood up for is here. You didn’t think we’d miss this, did you?”',
  },
  // the thing in the rocks she led away from the ferry at Lantern Mile
  {
    flag: 'friend_ossie', row: 'th_ossie', from: 'Ossie Raine', caller: 'miners', ships: ['packet'], tag: 'Ossie’s ferry',
    line: '“It’s Ossie! Every seat’s taken, and they’ve all got their faces pressed to the glass. They want to see one open.”',
  },
  // whose slow hauler she saw home in the Belt
  {
    flag: 'job_long_walk_won', row: 'th_dunne', from: 'Hauler Dunne', caller: 'miners', ships: ['hauler'], tag: 'Hauler Dunne',
    line: '“Dunne. One engine, still going. Wouldn’t miss this for the world.”',
  },
  // the clerk whose work orders she pulled out of the fire at Yard Nine
  {
    flag: 'friend_anand', row: 'th_anand', from: 'Ben Anand', caller: 'miners', ships: ['tramp'], tag: 'Ben Anand · a borrowed tug',
    line: '“Ben Anand. I’ve, er, borrowed a tug. I’ve never nicked anything in my life. I feel amazing.”',
  },
  // the shipbuilders she got out of a locked dock
  {
    flag: 'job_cradle_crew_won', row: 'th_cradle', from: 'Joss Peller', caller: 'miners', ships: ['prospector'], tag: 'The Cradle Crew',
    line: '“Joss Peller, and the whole Cradle Crew. I counted twice. You got one door open for us. Go on, do a big one.”',
  },
  // the Quiet Line, whose medicine she slipped past Kellern's patrols at Halden's Reach
  {
    flag: 'line_stands', row: 'th_ilse', from: 'Ilse Marrow', caller: 'miners', ships: ['liner', 'liner'], tag: 'Ilse · the Quiet Line',
    line: '“Ilse here. The whole Quiet Line’s turned up. So much for quiet.”',
  },
  // who cut Ada's recorder out of her wreck while she kept Custody off
  {
    flag: 'friend_dov', row: 'th_dov', from: 'Dov Kessler', caller: 'miners', ships: ['tramp', 'tramp'], tag: 'Dov Kessler’s scrappers',
    line: '“Dov Kessler. I’ve brought every scrapper in the Belt. I’ve told them nobody touches the gate. It’s not scrap yet.”',
  },
  // the ore train at Hollowforge: she got to the lifepods before the scrappers did
  {
    flag: 'friend_kestrel', row: 'th_kestrel', from: 'Ore train Kestrel · the crew', caller: 'miners', ships: ['hauler'], tag: 'The Kestrel’s crew',
    line: '“Kestrel crew here. You stopped for us when nobody else would. So we’ve stopped for you.”',
  },
];

/** The flags that bring somebody. */
export const FRIEND_FLAGS: readonly string[] = FRIENDS.map((f) => f.flag);
/** Who came. */
export const whoCame = (flags: { has(f: string): boolean }): Friend[] => FRIENDS.filter((f) => flags.has(f.flag));
