import type { Outcome } from '../sim/comms';
import type { Spot } from './favours';
import { MISSIONS } from './missions';
import type { ActorSpec, Goal, SituationDef } from './situations';

// ── job postings: the board at the dock ───────────────────────────────────
// The owner, 2 January 2027, about the eleven jobs the calmer story took off
// the road: "add them into the supply hubs under something like job
// postings". So they are notes on a board. She reads them at a dock, takes one
// if she fancies it, and the way to it is her course as she casts off. Nobody
// rings, nothing waits on her, and a note she ignores costs her nothing.
//
// One board at the dock of each big system that has one (ROAD_POSTINGS), and one at
// every supply hub of the Expanse (EXPANSE_POSTINGS, dealt by the sector).
// Two notes at most are up at a dock; a third goes up when one is done. One
// job at a time. Lost, it is back on the board: there is no price for having
// had a go.
//
// A note is a row: who pinned it up, what it says, where it is, and its scene.
// The scenes are the missions' own (content/missions.ts, which the classic
// chart still deals as calls), with what a note changes. The rules are
// sim/postings.ts; the board is ui/port.ts.

export interface Posting {
  /** The job's id, the mission's it is. */
  id: string;
  /** What sort of work it is, in one word. */
  tag: string;
  /** Who pinned it up, and what they wrote. */
  who: string;
  note: string;
  /** Where it is, in a big system: a share of the way to the Jump Gate and units off it (+ starboard). The Expanse deals its own places. */
  at?: Spot;
  /** Which way it runs from there, in degrees off the way to the Jump Gate (+ to starboard): a race, a chase, a pilot to follow. */
  turn?: number;
  /** How far it runs (0: it stays where it is), and the room it wants on every side, in units. */
  reach: number;
  room: number;
  /** It is on once she is this near (units). */
  from: number;
  /** In the Expanse: seconds no raid comes, once it is done. */
  calm?: number;
  scene: SituationDef;
}

/** What a note changes in the mission it is. */
interface Change {
  name?: string;
  prop?: SituationDef['prop'] | null;
  actors?: ActorSpec[];
  threat?: SituationDef['threat'] | null;
  goal?: Partial<Goal>;
  win?: Partial<Outcome>;
  /** What the log says when it is lost. It is back on the board then, so nothing in it says the chance is gone. */
  lose: string;
  /** What whoever posted it says on the radio when it is done. */
  thanks: string;
}

/**
 * A mission as a note on the board has it: no call, no other answer, nothing for the chart, and nothing lost by losing it. Its win keeps the
 * pay and the good word; what it cost her elsewhere (Custody told, Wanted up) was the price of a job she had been rung up for.
 */
function scene(id: string, who: string, c: Change): SituationDef {
  const m = MISSIONS.find((x) => x.id === id)!;
  const { text, chits, supplies, standing } = m.win!;
  const prop = c.prop === undefined ? m.prop : c.prop, threat = c.threat === undefined ? m.threat : c.threat;
  return {
    id, name: c.name ?? m.name, blurb: m.blurb, group: m.group, kinds: [], regions: [0, 0], weight: 0, at: 0, hail: -1,
    ...(prop ? { prop } : {}), ...(threat ? { threat } : {}), actors: c.actors ?? m.actors ?? [],
    goal: { ...m.goal, ...c.goal },
    win: { text, chits, ...(supplies ? { supplies } : {}), ...(standing ? { standing } : {}), ...c.win },
    lose: { text: c.lose },
    say: [{ on: 'won', from: who, text: c.thanks }],
  };
}

interface Row extends Omit<Posting, 'scene'>, Change {}
const post = ({ id, tag, who, note, at, turn, reach, room, from, calm, ...c }: Row): Posting => ({
  id, tag, who, note, ...(at ? { at } : {}), ...(turn !== undefined ? { turn } : {}), reach, room, from, ...(calm ? { calm } : {}), scene: scene(id, who, c),
});

const ship = (variant: string, n: number, act: ActorSpec['act'], temper: ActorSpec['temper'], tag: string, o: Partial<ActorSpec> = {}): ActorSpec => ({ variant, n, act, temper, tag, ...o });

/** Quill flies it at this share of her top speed: a clean run beats it, and a wide corner or two does not lose it. */
const QUILL: Partial<Goal> = { pace: 0.68 };
/** Shapes of the work, the same on the road and in the Expanse. */
const RACE = { tag: 'Race', reach: 760, room: 130, from: 60 } as const;
const CHASE = { tag: 'Chase', reach: 400, room: 80, from: 300 } as const;
const DROP = { tag: 'Delivery', reach: 0, room: 60, from: 300 } as const;
const LISTEN = { tag: 'Sneak', reach: 0, room: 200, from: 330 } as const;
const SNEAK = { tag: 'Sneak', reach: 0, room: 170, from: 320 } as const;
const PICKUP = { tag: 'Pick-up', reach: 0, room: 200, from: 260 } as const;
const FETCH = { tag: 'Pick-up', reach: 0, room: 60, from: 300 } as const;
const FOLLOW = { tag: 'Follow', reach: 470, room: 110, from: 120 } as const;
const CLEAR = { tag: 'Fight', reach: 0, room: 130, from: 320 } as const;

/** Two lots of supplies, handed over while somebody tries to take them: the raiders are on her almost at once, and it takes a while to unload. */
const UNLOAD: Partial<Goal> = { hold: 10, limit: 100 };
/** Nothing at the middle of it but ships with their lamps lit: no pull and no heat, and every second in their sweep is one nearer being seen. */
const EAVESDROP: Partial<Goal> = { hush: true, hold: 4 };
/** Quick enough to get round the whole of his bend, one side and then the other, in the time she has to stay with him. */
const TARIK: ActorSpec[] = [ship('freighter', 1, 'lead', 'meek', 'Tarik’s skiff', { from: 'site', pace: 2.7, ring: 20 })];
/** The one shot that stops it never blows it up (a heavy torpedo took the docker's lad with it). */
const WHOLE: Partial<Goal> = { whole: true, spoil: undefined };

// ── the road ──────────────────────────────────────────────────────────────
const NEEDLE = 'Six beacons, one go, loads of rocks. Beat me through the last one and the prize is yours. Nobody has yet, so no pressure.';
const LAD = 'Some lowlifes have taken my lad, and they want money I haven’t got. Knock out their engines and get him off that ship. Don’t blow it up. He’s the only one I’ve got.';
const PIANO = 'Our boat broke up out there. We all got off, but four cases are still floating about: blankets, photos, Nan’s piano. Fetch them in before the scrappers help themselves?';

/** The boards on the road, by the system they are in (content/hubs.ts), in the order the notes go up. */
export const ROAD_POSTINGS: Readonly<Record<string, Posting[]>> = {
  halden: [
    post({
      ...RACE, id: 'needle', who: 'Quill · racing pilot', note: NEEDLE, at: { along: 0.144, off: 580 }, turn: 60,
      // (the first board she sees, and a race: nobody shoots at her in it)
      goal: QUILL, threat: null,
      lose: 'Quill wins, and won’t shut up about it',
      thanks: '“All right, all right. You’re quick. Don’t go telling everyone.”',
    }),
    post({
      ...DROP, id: 'one_filter', who: 'The steward · a settlement by the gate', at: { along: 0.772, off: 270 },
      note: 'Our last air filter’s packing up, and the spare parts never came. Two lots of supplies would sort it. Please be quick. We’re all trying not to breathe too much.',
      goal: UNLOAD, threat: { variant: 'scout', n: 2, after: 2, say: '“Gang scouts. They want those parts too.”' },
      lose: 'Too slow · they’re still holding their breath',
      thanks: '“It’s running! Everybody breathe in. Cheers, you’re a lifesaver. I mean that.”',
    }),
  ],
  m_kessel: [
    post({
      ...CHASE, id: 'heavy_tanker', who: 'Kessel’s council', at: { along: 0.644, off: 400 }, turn: 4,
      note: 'Kellern’s nicked our new air filters and put them on a tanker. Knock out its engines and bring the load home. Don’t blow it up. Air’s the one thing we can’t dig for.',
      goal: WHOLE,
      win: { text: 'The tanker’s stopped · Kessel gets its filters back', standing: { miners: 1 } },
      lose: 'The tanker gets away · the council’s still short of filters',
      thanks: '“That’s our filters, all of them. Kellern can whistle for it.”',
    }),
    post({
      ...LISTEN, id: 'keep_distance', who: 'Owen Pike · the Quiet Line', at: { along: 0.056, off: 520 },
      note: 'There’s a Custody checkpoint out there turning families back. Get close and record the patrol’s codes, and we can sneak people through. Don’t let them see you, and don’t shoot anyone.',
      goal: { ...EAVESDROP, line: 'Record the patrol’s codes without being seen', late: 'Too slow · the patrol’s moved on' },
      lose: 'The patrol’s seen you',
      thanks: '“Got it, clear as day. Four families are going through tonight. You’ll never meet them, but they’ll know about you.”',
    }),
  ],
  b_kessler: [
    post({
      ...CHASE, id: 'ransom_crew', who: 'One of the dockers', note: LAD, at: { along: 0.706, off: 400 }, turn: 26,
      goal: { ...WHOLE, limit: 160 },
      lose: 'They get away · and they’ve still got the boy',
      thanks: '“He’s fine. He’s asking if he can have a go of your ship. Thank you. I mean it.”',
    }),
    post({
      ...PICKUP, id: 'drift_cache', name: 'The Lost Cases', who: 'A Drift family', note: PIANO, at: { along: 0.111, off: 630 },
      goal: { line: 'Pick up the four floating cases' },
      win: { text: 'You’ve got the cases · and they weigh a ton' },
      lose: 'You run out of time · the cases are still out there',
      thanks: '“The piano made it! Nan’s playing already. Sorry in advance.”',
    }),
  ],
  d_lantern: [
    post({
      ...FOLLOW, id: 'tarik_bend', who: 'Tarik Silva · map-maker', at: { along: 0.767, off: 340 }, turn: 45,
      note: 'I draw the old routes by hand. There’s one through the rocks near here that nobody’s flown in years, and I fancy some company. Stay on my wing. There’s a bend you won’t like.',
      actors: TARIK,
      goal: { bend: 110 },
      lose: 'You lose Tarik in the bend',
      thanks: '“Told you about that bend. It’s going on the map, and I’m naming it after you.”',
    }),
    post({
      ...CHASE, id: 'missing_payroll', name: 'Stolen Wages', who: 'Three mining crews', at: { along: 0.172, off: 400 }, turn: 161,
      note: 'Kellern’s kept a month of our wages, and it’s flying them home on a courier. Stop the ship, get close and take what’s ours. Leave the pilot be. They’re only doing their job.',
      goal: WHOLE,
      win: { text: 'You’ve got the wages · three crews get paid', standing: { miners: 1 } },
      lose: 'The courier gets away with the wages',
      thanks: '“Payday at last! First round’s on us. So’s the second, probably.”',
    }),
  ],
  y_nine: [
    post({
      ...CLEAR, id: 'kill_zone', who: 'The Dust Traders · dispatch', at: { along: 0.817, off: 450 },
      note: 'Raiders are sat on the haulers’ crossing and nobody’s getting through. Not crews, not cargo, not my lunch. Clear the lot of them out and we’ll see you right.',
      lose: 'The raiders have still got the crossing',
      thanks: '“Crossing’s open, and my lunch is here. You’re a hero. I’ve had cold beans for three days.”',
    }),
    post({
      ...SNEAK, id: 'lose_prefect', who: 'A broker · no name given', at: { along: 0.106, off: 550 },
      note: 'The locked-down Sentinels get a list of ships to watch for. It’s kept at a checkpoint near here. You’re on it, and so am I. Wipe it, and don’t let the patrol see you.',
      goal: { line: 'Wipe your name off the list without being seen', late: 'Too slow · the list’s gone out with your name on it' },
      // (the flag: at the Tollgate nobody knows she is coming, content/story.ts)
      win: { text: 'You’re off the list · and so’s the broker', heat: -0.25, notice: { custody: -2 }, flag: 'relay_blind' },
      lose: 'The patrol’s seen you, and it’s turning round',
      thanks: '“Lovely. Never heard of you. Neither have they, now.”',
    }),
    post({
      ...FETCH, id: 'dead_drop', who: 'Owen Pike · the Quiet Line', at: { along: 0.606, off: 380 },
      note: 'There’s a drive hidden on an old beacon, with the name of everyone Custody’s ever taken at a checkpoint. Bring it in before somebody else finds it. Careful, though. They may be watching.',
      goal: { line: 'Get the drive off the beacon', then: 'Get clear of the beacon', clear: 420 },
      threat: { variant: 'scout', n: 3, after: 0.5, say: '“They were watching it. Three ships, coming in.”' },
      win: { text: 'You’ve got the drive · and every name on it' },
      lose: 'You run out of time · the drive’s still on the beacon',
      thanks: '“You’ve got it? Good. That’s a lot of families who’ll finally get an answer.”',
    }),
  ],
};

// ── the Expanse ───────────────────────────────────────────────────────────
// Past the last gate there is no Custody, no Kellern and no Governor: only people who've set up out here, and raiders who'd like what they've got.
const CONTROL = 'Hub Control';
const HEARD: Partial<Outcome> = { standing: undefined };

/** The Expanse's own notes: six to a sector, two at each hub (sim/postings.ts deals them). */
export const EXPANSE_POSTINGS: readonly Posting[] = [
  post({
    ...RACE, id: 'needle', who: 'Quill · racing pilot', note: NEEDLE, goal: QUILL, win: HEARD,
    lose: 'Quill wins, and won’t shut up about it',
    thanks: '“All right, all right. You’re quick. Don’t go telling everyone.”',
  }),
  post({
    ...DROP, id: 'one_filter', who: 'The steward · a settlement near here',
    note: 'Our last air filter’s packing up, and there’s nobody else for a long way. Two lots of supplies would sort it. Please be quick. We’re all trying not to breathe too much.',
    goal: UNLOAD, threat: { variant: 'scout', n: 2, after: 2, say: '“Raiders. They want those parts too.”' }, win: HEARD,
    lose: 'Too slow · they’re still holding their breath',
    thanks: '“It’s running! Everybody breathe in. Cheers, you’re a lifesaver. I mean that.”',
  }),
  post({
    ...CHASE, id: 'heavy_tanker', who: CONTROL,
    note: 'Raiders have made off with one of our tankers, and it’s full. Knock out its engines and bring the load back. Don’t blow it up, or there’ll be nothing left to bring.',
    goal: WHOLE, win: { ...HEARD, text: 'The tanker’s stopped · the hub gets its load back' },
    lose: 'The tanker gets away',
    thanks: '“That’s our tanker, and most of what was in it. Nicely done.”',
  }),
  post({
    ...LISTEN, id: 'keep_distance', who: CONTROL,
    note: 'Raiders use the same four ships to watch the way in. Get close, record what they say to each other, and we’ll know when they’re coming. Don’t let them see you.',
    prop: 'beacon', actors: [ship('scout', 4, 'patrol', 'wary', 'Raider patrol', { from: 'site', ring: 70 })],
    goal: { ...EAVESDROP, line: 'Record the raiders’ chat without being seen', late: 'Too slow · they’ve all gone off for lunch' }, win: { ...HEARD, text: 'Got every word · the hub knows when they’re coming' }, calm: 90,
    lose: 'The raiders have seen you',
    thanks: '“Got every word. Most of it’s about lunch, but the rest is very handy.”',
  }),
  post({
    ...CHASE, id: 'ransom_crew', who: 'One of the dockers', note: LAD, goal: { ...WHOLE, limit: 160 }, win: HEARD,
    lose: 'They get away · and they’ve still got the boy',
    thanks: '“He’s fine. He’s asking if he can have a go of your ship. Thank you. I mean it.”',
  }),
  post({
    ...PICKUP, id: 'drift_cache', name: 'The Lost Cases', who: 'A family of settlers', note: PIANO,
    goal: { line: 'Pick up the four floating cases' }, win: { ...HEARD, text: 'You’ve got the cases · and they weigh a ton' },
    lose: 'You run out of time · the cases are still out there',
    thanks: '“The piano made it! Nan’s playing already. Sorry in advance.”',
  }),
  post({
    ...FOLLOW, id: 'tarik_bend', who: 'Tarik Silva · map-maker',
    note: 'Nobody’s drawn this bit yet, so I’m making the first map of it. I fancy some company. Stay on my wing. There’s a bend you won’t like.',
    actors: TARIK,
    goal: { bend: 110 }, threat: { variant: 'scout', n: 2, after: 14, say: '“Raiders. They must like maps as well.”' }, win: HEARD,
    lose: 'You lose Tarik in the bend',
    thanks: '“Told you about that bend. It’s going on the map, and I’m naming it after you.”',
  }),
  post({
    ...CHASE, id: 'missing_payroll', name: 'Stolen Wages', who: 'Three mining crews',
    note: 'Raiders have run off with a month of our wages. They’ve put it all on one quick ship. Stop it, get close and take it back. There’s a drink in it for you.',
    actors: [ship('freighter', 1, 'hold', 'meek', 'Raiders’ courier', { target: true, hp: 1.5, ring: 20 })],
    goal: { ...WHOLE, line: 'Stop the courier and take the wages back' }, win: { ...HEARD, text: 'You’ve got the wages · three crews get paid' },
    lose: 'The courier gets away with the wages',
    thanks: '“Payday at last! First round’s on us. So’s the second, probably.”',
  }),
  post({
    ...CLEAR, id: 'kill_zone', who: CONTROL,
    note: 'Raiders are sat on the haulers’ crossing and nobody’s getting through. Not crews, not cargo, not my lunch. Clear the lot of them out and we’ll see you right.',
    actors: [ship('raptor', 2, 'pass', 'hostile', 'Raider', { foe: true, ring: 60 }), ship('scout', 4, 'pass', 'hostile', 'Raider crew', { foe: true, ring: 100 })],
    win: HEARD,
    lose: 'The raiders have still got the crossing',
    thanks: '“Crossing’s open, and my lunch is here. You’re a hero. I’ve had cold beans for three days.”',
  }),
  post({
    ...SNEAK, id: 'lose_prefect', name: 'Lose Your Trail', who: 'A broker · no name given',
    note: 'The raiders keep a list of ships worth robbing. You’re near the top, so well done. Wipe it, and they’ll leave you alone for a bit. Don’t let them see you.',
    prop: 'beacon', actors: [ship('scout', 3, 'patrol', 'wary', 'Raider patrol', { from: 'site', ring: 90 })],
    goal: { line: 'Wipe your name off the list without being seen', late: 'Too slow · the list’s gone out with your name on it' },
    win: { ...HEARD, text: 'You’re off the list · no raids for a while' }, calm: 150,
    lose: 'The raiders have seen you',
    thanks: '“Lovely. Never heard of you. Neither have they, now.”',
  }),
  post({
    ...FETCH, id: 'dead_drop', who: 'A surveyor',
    note: 'I left my charts on an old beacon when the raiders turned up, and I’m not going back. Fetch the drive in for me? Careful. They may still be watching.',
    goal: { line: 'Get the drive off the beacon', then: 'Get clear of the beacon', clear: 420 },
    threat: { variant: 'scout', n: 3, after: 0.5, say: '“They were watching it. Three ships, coming in.”' },
    win: { ...HEARD, text: 'You’ve got the drive · and all the charts on it' },
    lose: 'You run out of time · the drive’s still on the beacon',
    thanks: '“My charts! Two years’ work. I’ll buy a better padlock.”',
  }),
];

/** How many notes are up at once: at a dock on the road, and at each hub of the Expanse. */
export const ON_BOARD = 2;

/** The card whose picture a job shows (src/art/jobs): the one it used to ring with. */
export const postingArt = (id: string): string => MISSIONS.find((m) => m.id === id)?.card ?? '';
