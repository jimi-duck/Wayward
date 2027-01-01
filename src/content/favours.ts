import type { SituationDef } from './situations';

// ── favours: one job in a big system, from somebody she has just met ───────
// The owner, 1 January 2027: "often the jobs come in at weird times and don't
// often feel right when it come to what else is going on". So a job is the next
// bit of the story now, not a phone call in the middle of it. Each big system
// has one. The person it is about asks her, face to face; it lies between the
// dock and the Sentinel; it takes two or three minutes of flying; and it
// counts. The Sentinel saw it (content/board.ts SEEN), and whoever she helped
// turns up at the last gate.
//
// It is the way through, not an extra (the owner, the same evening: "maybe it
// shouldn't be optional here"). Nobody asks her for a yes or a no: a no only
// left the system empty. It is one of the things the gate needs
// (content/hubs.ts, `at: 'favour'`), so the Sentinel waits for it, and as soon
// as it is next the world sets the scene up at its place and starts it
// (sim/world.ts stepFavour): no call, no card, no notice. How it goes is up to
// her. Lost, the story goes on without that friend; a wreck or a closed game
// leaves it still to do. The scenes are rows like any other
// (content/situations.ts), flown by sim/stage.ts and sim/mission.ts.
//
// The other jobs are at places she can fly to (content/road.ts): whoever is
// there says what is wrong when she flies in. Nobody rings.

/** A spot in a hub: a share of the way to the Jump Gate, and units off it (+ starboard). */
export interface Spot { along: number; off: number }

export interface Favour {
  /** The hub it belongs to (content/hubs.ts). */
  stop: string;
  /** Who asks. */
  who: string;
  /** Its scene. */
  sit: string;
  /** It starts as she comes in sight of it, by this flag, whenever that is. Absent: as soon as it is the next thing the gate needs. */
  sight?: string;
  /** Set once it is over, whichever way it went. */
  over: string;
  /** Set when it went well: the friend it made her. */
  friend: string;
  /** Where it stands: the hub's meeting point, one of its places by script, or a spot of its own. */
  at: 'meet' | { area: string } | Spot;
  /** Where the thing that follows her is led (lure). */
  to?: Spot;
}

/** What a favour pays against its written row (a job at a place pays JOB_PAY, 2.5): there are fewer of them, and they are longer. */
export const FAVOUR_PAY = 5;

export const FAVOURS: Favour[] = [
  { stop: 'halden', who: 'Adam Brook', sit: 'crate', over: 'crate_over', friend: 'friend_ilse', at: 'meet' },
  { stop: 'm_kessel', who: 'Ma Saffi', sit: 'drift_walk', over: 'drift_walk_over', friend: 'friend_drift', at: { area: 'm_walk' } },
  { stop: 'b_kessler', who: 'Dov Kessler', sit: 'recorder', over: 'recorder_over', friend: 'friend_dov', at: 'meet' },
  // (led from the rocks by her way to the gate out to the worked-out rig, where the Thren feed: content/hubs.ts dl_eaten)
  { stop: 'd_lantern', who: 'Ossie Raine', sit: 'warm', over: 'warm_over', friend: 'friend_ossie', at: { along: 0.5, off: -280 }, to: { along: 0.62, off: 620 } },
  { stop: 'y_nine', who: 'Ben Anand', sit: 'orders', over: 'orders_over', friend: 'friend_anand', at: { area: 'f_mirren' } },
  { stop: 'h_forge', who: 'the Kestrel’s crew', sit: 'kestrel', sight: 'sight_hf_kestrel', over: 'kestrel_over', friend: 'friend_kestrel', at: { along: 0.6, off: 440 } },
];

export const FAVOUR_BY_SIT: ReadonlyMap<string, Favour> = new Map(FAVOURS.map((f) => [f.sit, f]));
export const favourOf = (stop: string): Favour | undefined => FAVOURS.find((f) => f.stop === stop);

/** The favours' scenes (the Drift's walk has its own row, content/situations.ts drift_walk). None is ever dealt by the chart. */
export const FAVOUR_SCENES: SituationDef[] = [
  {
    // Halden's Reach: Brook's crate. Kellern took the money for it and never sent it; its own patrols are between the dock and Ilse, with
    // searchlights. Under one she stops dead and passes for scrap. Seen, that ship comes after her, and the crate can still get there
    id: 'crate', name: 'Nothing to Declare', blurb: 'Medicine for the hospice, and three patrol ships in the way.', group: 'frontier',
    kinds: ['port'], regions: [0, 0], weight: 0,
    actors: [{ variant: 'picket', n: 1, act: 'hold', temper: 'meek', tag: 'Kellern patrol', foe: true }],
    at: 0, hail: -1,
    goal: { kind: 'slip', hold: 0, limit: 0, line: 'Sneak the medicine out to Ilse', until: 'ilse_met', posts: [0.26, 0.53, 0.8] },
    win: { text: 'The hospice has its medicine', chits: 130, standing: { miners: 1 } },
  },
  {
    // Kessler's Wreck: Ada's own ship, the recorder still running, and a Custody crew on its way to wipe it. Get there first, then keep them
    // off Dov while he cuts. He gets the recorder out whatever happens to his tug: the story never hangs on a fight
    id: 'recorder', name: 'The Wreck That Remembered', blurb: 'Ada’s old ship, its recorder still running, and Custody on the way to wipe it.', group: 'corporate',
    kinds: ['contested'], regions: [2, 2], weight: 0,
    actors: [{ variant: 'tramp', n: 1, act: 'hold', temper: 'meek', tag: 'Dov’s tug', target: true, civil: true, hp: 2.6, from: 'site', ring: 24 }],
    at: 0, hail: -1,
    goal: { kind: 'defend', hold: 45, limit: 0, race: 75, line: 'Get to Ada’s old ship before Custody', then: 'Keep Custody off Dov while he cuts' },
    // (counted from when she gets there, or from when the crew does if she is late: sim/mission.ts defend)
    waves: [
      { variant: 'picket', n: 2, at: 8, say: '“That’s Custody’s crew. Keep them off Dov.”' },
      { variant: 'picket', n: 2, at: 26, say: '“More of them. Dov’s nearly through.”' },
    ],
    win: { text: 'Dov’s cut the recorder free', chits: 150, standing: { miners: 1 }, flag: 'recorder_cut' },
    lose: { text: 'Dov’s lost his tug, but he got the recorder out', flag: 'recorder_cut' },
  },
  {
    // Lantern Mile: the warm thing in the rock, singing over the top of Walter. It likes her Cyrite, so it follows her; led out to the old rig
    // it stops there, where there's dust to eat, and the Sentinel can hear (sim/relaywake.ts: no more static)
    id: 'warm', name: 'The Warm Thing', blurb: 'Something warm in the rocks, drowning out the Sentinel.', group: 'unknown',
    kinds: ['mining'], regions: [3, 3], weight: 0, prop: 'object',
    at: 0, hail: -1,
    goal: { kind: 'lure', hold: 0, limit: 0, line: 'Get the warm thing to follow you', then: 'Lead it out to the old rig' },
    waves: [{ variant: 'scout', n: 2, at: 22, say: '“Raiders. Mind it doesn’t wander off.”' }],
    win: { text: 'The warm thing’s found the old rig', chits: 160, flag: 'saw_object' },
  },
  {
    // Yard Nine: the other four work orders, thrown out to burn, strung along her way to Mirren's Pier; and three Custody ships sitting outside it
    id: 'orders', name: 'Out of the Fire', blurb: 'Four work orders on their way to the fire, and Custody at the pier.', group: 'corporate',
    kinds: ['port'], regions: [4, 4], weight: 0,
    actors: [{ variant: 'picket', n: 3, act: 'hold', temper: 'meek', tag: 'Custody ship', foe: true, ring: 110 }],
    at: 0, hail: -1,
    goal: { kind: 'gather', hold: 0, limit: 0, line: 'Save Ben’s work orders', until: 'orders_all', flags: ['order_1', 'order_2', 'order_3', 'order_4'], alarm: '“Custody, by the pier. They’ve seen us.”' },
    win: { text: 'Every work order saved', chits: 150 },
  },
  {
    // Hollowforge: the Kestrel, an ore train the Thren broke open for its Cyrite, its crew in lifepods, and scrappers after the pods
    id: 'kestrel', name: 'Race for the Wreck', blurb: 'An ore train, torn open, and people still alive round it.', group: 'frontier',
    kinds: ['mining'], regions: [6, 6], weight: 0,
    actors: [{ variant: 'prospector', n: 1, act: 'pass', temper: 'meek', tag: 'Scrapper', hp: 0.5, pace: 1.5, rival: true }],
    at: 0, hail: -1,
    // (one scrapper since 1 January 2027: against two, the pilot saved three of the seven, one short, in half its flights)
    goal: { kind: 'recover', hold: 0, limit: 0, caches: 7, rivals: 1, need: 4, line: 'Get to the lifepods before the scrappers' },
    waves: [{ variant: 'scout', n: 2, at: 18, say: '“The scrappers have brought friends.”' }],
    win: { text: 'The Kestrel’s crew are safe', chits: 180, standing: { miners: 1 } },
    lose: { text: 'The scrappers got to most of them first' },
  },
];
