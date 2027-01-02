import type { Outcome } from '../sim/comms';
import type { Temper, WardAct } from '../sim/enemies';
import { FAVOUR_SCENES } from './favours';
import { MISSIONS } from './missions';
import type { Holder, SystemKind } from './systems';

// ── situations ────────────────────────────────────────────────────────────
// What is going on in a system. A system's kind (mining, port, transit,
// contested) says what it is; its situation says what is happening in it
// right now: a settlement short of food, a hauler with stock to swap, a
// checkpoint, a relay about to finish its survey, a swarm passing through a
// Cyrite field, a terminal that speaks. One major situation at most, and a
// quiet system is often without one.
//
// A situation is a row. It names the thing that stands at its site (the
// prop), the ships that are there (actors, for the traffic and the unknown;
// none of them fires unless its temper says why), the call that opens it (a
// card, content/situationCards.ts), the one goal it asks (a line of
// objective on the HUD), and what each way it can end does: to the sortie
// (an Outcome, applied where it happens) and to the chart (ChartFx, applied
// when the journey folds the sortie in). The mechanics are sim/stage.ts (the
// sortie) and sim/situations.ts (the chart); the reasons are docs/SITUATIONS.md.
//
// Three groups for the player, whatever the factions underneath:
//   corporate   Continuance, Custody, Office, Kellern
//   frontier    Holdfasts, Drifts, the Gutter, the Dust Traders, independents
//   unknown     the Thren, the Voice, whatever the old lanes keep
//
// The alien thread has its own timetable (ARC): presence from the first
// region, interaction in the middle, understanding late. The player's
// understanding waits; the presence does not.

type SitGroup = 'corporate' | 'frontier' | 'unknown';
/** How a situation ended: carried through, lost, turned down, or left behind unanswered. */
export type SitResult = 'won' | 'lost' | 'declined' | 'ignored';
/** What stands at the site, drawn in render/stage.ts. */
export type Prop = 'settlement' | 'relay' | 'wreck' | 'beacon' | 'checkpoint' | 'yard' | 'lane' | 'foundry' | 'seam' | 'object' | 'hole' | 'rig';

/** One kind of ship in a scene, and how it behaves while it is not fighting (see Ward in sim/enemies.ts). */
export interface ActorSpec {
  variant: string;
  n: number;
  act: WardAct;
  temper: Temper;
  /** Where it starts: at the site, out ahead of the ship on a line across its course, or beyond the Jump Gate side of the site. */
  from?: 'site' | 'ahead' | 'astern';
  /** The ring it keeps or guards (units); the default suits the act. */
  ring?: number;
  /** A multiplier on its pace. */
  pace?: number;
  /** The name the HUD and radio give it. */
  tag: string;
  /** Missions (sim/mission.ts): a real hostile that fights from the start of the goal, not a ward. */
  foe?: boolean;
  /** Missions: the ship the goal is about (the tanker, the wanted captain, the rig), a ward whose hull is `hp` times the usual. */
  target?: boolean;
  hp?: number;
  /** A civilian hull (the Drift's fleet): the target card reads its tag, not hostile, no bounty. */
  civil?: boolean;
  /** Missions (escort): the slow one at the back of the fleet; raiders go for it, and the walk is as good as lost with it. */
  last?: boolean;
  /** Missions (recover): it comes with the goal, after the same pods (`Goal.rivals`); it is not in the sky before. */
  rival?: boolean;
  /** Missions: when this ship goes down the rest scatter and the job is done for less (`goal.scatter`). */
  scatter?: boolean;
  /** Only when this flag is set, or only when it is not (a toll that brings more scouts when the Gutter has gone cold on you). */
  when?: string;
  unless?: string;
}

/** Whether an actor is in this scene, by its `when` and `unless` flags. */
export const cast = (a: ActorSpec, flags: ReadonlySet<string>): boolean => (!a.when || flags.has(a.when)) && (!a.unless || !flags.has(a.unless));

/** What the sortie asks of the player once the call is taken. */
export interface Goal {
  /**
   * call, reach, follow and watch are the quiet goals. The mission goals (sim/mission.ts):
   *   destroy  clear every foe (or the one that breaks the rest)
   *   strike   cripple the target, then close in and take it
   *   defend   keep the target alive until the hold is up
   *   race     the beacons in order, ahead of a rival
   *   survey   readings at rings round a hazard, as close as you dare
   *   sneak    reach the drop without the patrols reading the hold
   *   recover  drifting cases to pick up, in any order; a crew arrives after the first
   *   escort   a slow fleet makes for the Jump Gate under attack; the count is on screen and a hull lost stays lost
   * and the favours' own (content/favours.ts):
   *   slip     past patrols strung across the way to the drop: coast through their scans, drive cold
   *   lure     something that follows her, led off to where it does no harm
   *   gather   things on her way, picked up as she passes, with guards at the end of it
   */
  kind: 'call' | 'reach' | 'follow' | 'watch' | 'destroy' | 'strike' | 'defend' | 'race' | 'survey' | 'sneak' | 'recover' | 'escort' | 'slip' | 'lure' | 'gather';
  /** Seconds to hold inside the ring (reach, watch) or stay with the lead ship (follow). */
  hold: number;
  /** Seconds after taking it before it is missed. */
  limit: number;
  /** The objective line on the HUD; and the one after it, once the first half is done (she got there first, it is following her). */
  line: string;
  then?: string;
  /** What has to be handed over at the site (reach): short of it, the hold does not count. */
  give?: { supplies?: number; chits?: number; cyrite?: number };
  /** Missions: the share of the pay when the target is destroyed outright (strike), or the job is done by scattering the foes (destroy). */
  spoil?: number;
  /** Missions: how many beacons (race), and the rival's pace as a share of the ship's top speed. */
  beacons?: number;
  pace?: number;
  /** Missions: the distances of the readings, outermost first (survey); the share of the pay each earns. */
  rings?: number[];
  shares?: number[];
  /** Missions: how many cases to pick up (recover). */
  caches?: number;
  /**
   * Missions (strike): the target comes in ahead of the ship and runs for the Jump Gate, where it is out of reach; sunk, what it
   * carries is lost with it (a person aboard), so it is not won at all.
   */
  run?: { gate: true; alive: true; /** What is said when she sinks it. */ sunk?: string };
  /** Won as soon as this flag is set (Ilse reached, every work order aboard), wherever the scene stands. */
  until?: string;
  /** slip: where the patrols stand, as shares of the way to the drop. */
  posts?: number[];
  /** defend: the hold starts when she gets there, and the crew that wants it too is this many seconds behind (the first wave). */
  race?: number;
  /** lure: where it is led to, as units from its own place. */
  to?: { x: number; z: number };
  /** gather: a flag for each thing to pick up, for the count on the HUD; and what is said as the guards see her. */
  flags?: string[];
  alarm?: string;
  /** recover: this many scrappers after the same pods, and how many she has to save for it to count. */
  rivals?: number;
  need?: number;
  // ── the board's jobs (content/postings.ts)
  /** survey: it is people she is listening to. No pull and no heat; a second in a patrol's sweep is one nearer being seen, and a reading takes `hold`. */
  hush?: true;
  /** strike: the shot that stops it never blows it up, however heavy. */
  whole?: true;
  /** reach: with the hold done, it is over once she is this far off (units), on `then`'s line. The threat comes as she has it, not before. */
  clear?: number;
  /** follow: the lead flies a bend, this far to either side of its way (units). */
  bend?: number;
  /** What the log says when it is the time that ran out, where that is not how a job like this is usually lost (a sneak: she was not seen). */
  late?: string;
}

/** What a situation does to the chart when it is over. */
export interface ChartFx {
  /** A line for the journey log and the debrief. */
  text?: string;
  /** Days the Net is held out of the neighbouring systems; or pushed on into them. */
  stallNear?: number;
  pushNear?: number;
  /** Prices around move for a while: multipliers on what the ports charge in this region, and the days it lasts. */
  market?: { supplies?: number; cyrite?: number; plate?: number; days: number };
  /** What the ship knew of the Net and the Governor is lost. */
  forget?: boolean;
  /** Another situation turns up this many jumps on. */
  follow?: { id: string; jumps: number };
  /** A journey flag (the Archive and later calls read it). */
  flag?: string | string[];
  /** Days Calloway gains (positive) or loses. */
  hunt?: number;
}

/** A line on the radio during a scene: no answer, a few seconds. */
export interface Say {
  /** When: the ship comes near the site, the scene starts, the goal is won or lost. */
  on: 'start' | 'near' | 'won' | 'lost';
  from: string;
  text: string;
}

export interface SituationDef {
  id: string;
  name: string;
  /** One line for the chart, once the system is within sight. */
  blurb: string;
  group: SitGroup;
  /** Where it can be dealt. `regions` are the eight-region chart's (the short chart maps onto them: see regionIndex). */
  kinds: SystemKind[];
  regions: [number, number];
  holders?: Holder[];
  weight: number;
  /** A system the Net holds plays this one instead (the same place, tightened). */
  tight?: string;
  /** Only ever a variant: never dealt on its own. */
  variant?: boolean;
  prop?: Prop;
  actors?: ActorSpec[];
  /** The call that opens it (a card id), the seconds into the sortie before it may, and how near the ship must be (units) for it to ring. */
  card?: string;
  at: number;
  hail: number;
  /** The choices of the card that take the goal on; every other answer ends it at once (a refusal is declined, the rest won). */
  accept?: string[];
  goal: Goal;
  /** Hostiles that come once the goal is taken on: so many seconds in, from ahead (a convoy's raiders). */
  threat?: { variant: string; n: number; after: number; /** The radio line when they come (a twist); the plain "Contacts ahead" otherwise. */ say?: string };
  /** Missions: more foes in waves (defend, escort): so many seconds into the goal, from out ahead, and what the scope says. */
  waves?: Array<{ variant: string; n: number; at: number; say?: string; /** They go for the ship at the back (ActorSpec.last) until she comes for them. */ last?: true }>;
  /** Hostiles waiting on the straight line to the Jump Gate, sprung when the ship passes this far along it, unless the situation was won (the pickets the stranger led you round). */
  trap?: { variant: string; n: number; at: number; /** Sprung sooner when this flag is set (the route was sold). */ early?: { flag: string; at: number } };
  /** Plays only when this flag is set (Sable's crossing waits for her to be taken on); otherwise the stop is quiet. */
  needs?: string;
  /** Other cards that answer for `card` (a story beat told two ways, by what she did before: Brook's transport). */
  also?: string[];
  /** What it does in the sortie when the goal is carried, or missed. */
  win?: Outcome;
  lose?: Outcome;
  /** When the system is left with the call never answered or the goal never taken. */
  ignore?: Outcome;
  /** What each ending does to the chart. */
  after?: Partial<Record<SitResult, ChartFx>>;
  /** Marks the scene sets when it is met at all (what the Archive and later calls read). */
  seen?: string[];
  say?: Say[];
}

const act = (variant: string, n: number, a: WardAct, temper: Temper, tag: string, o: Partial<ActorSpec> = {}): ActorSpec => ({ variant, n, act: a, temper, tag, ...o });

/** A goal that is just the call. */
const CALL: Goal = { kind: 'call', hold: 0, limit: 0, line: '' };

export const SITUATIONS: SituationDef[] = [
  // ══ frontier ═══════════════════════════════════════════════════════════
  {
    id: 'trader', name: 'A hauler with supplies', blurb: 'A hauler with supplies to sell.', group: 'frontier',
    kinds: ['mining', 'transit', 'port', 'contested'], regions: [0, 7], weight: 1.3, tight: 'trader_gone',
    actors: [act('freighter', 1, 'hold', 'meek', 'Hauler', { from: 'site', ring: 18 })],
    card: 'sc_trader', at: 30, hail: 340, goal: CALL,
    ignore: { text: 'The hauler potters off' },
  },
  {
    id: 'trader_gone', name: 'An empty dock', blurb: 'A hauler’s dock, empty. The clerk keeps looking over their shoulder.', group: 'frontier',
    kinds: ['mining', 'transit', 'port', 'contested'], regions: [0, 7], weight: 0, variant: true,
    prop: 'settlement', card: 'sc_trader_gone', at: 30, hail: 380, goal: CALL,
    after: { won: { flag: 'missing_hauler' } },
  },
  {
    id: 'shortage', name: 'A settlement short of supplies', blurb: 'A settlement running out of supplies.', group: 'frontier',
    kinds: ['mining', 'transit', 'port', 'contested'], regions: [0, 5], holders: ['holdfast', 'none', 'guild', 'gutter', 'frontier'], weight: 1.4, tight: 'roundup',
    prop: 'settlement', card: 'sc_shortage', at: 20, hail: 520, accept: ['bring'],
    goal: { kind: 'reach', hold: 4, limit: 200, line: 'Bring supplies to the settlement', give: { supplies: 3 } },
    win: { text: 'They’ve got food · word gets round', standing: { miners: 1, frontier: 1 }, chits: 20, stall: 3, flag: 'helped_settlement' },
    lose: { text: 'Too late · they’ve stopped answering', standing: { miners: -1 } },
    ignore: { text: 'You flew on · they noticed', standing: { miners: -1 } },
    after: { lost: { market: { supplies: 1.25, days: 8 }, text: 'There’s not much food going round here' }, ignored: { market: { supplies: 1.15, days: 6 } } },
  },
  {
    id: 'roundup', name: 'A settlement under guard', blurb: 'Custody’s closed the settlement. Some people are missing.', group: 'corporate',
    kinds: ['mining', 'transit', 'port', 'contested'], regions: [0, 7], weight: 0, variant: true,
    prop: 'settlement', actors: [act('picket', 2, 'hold', 'territorial', 'Custody guard', { from: 'site', ring: 150 })],
    card: 'sc_roundup', at: 20, hail: 520, accept: ['clerk'],
    goal: { kind: 'reach', hold: 5, limit: 200, line: 'Get to the settlement’s dock', give: { chits: 30 } },
    win: { text: 'They’re back on their barge · the guard looked the other way', standing: { miners: 1, frontier: 1 }, notice: { custody: 1 }, flag: 'freed_workers' },
    lose: { text: 'The guard got there first · the barge has gone', standing: { miners: -1 } },
    ignore: { text: 'Custody takes the barge away · you flew on', standing: { miners: -1 } },
    after: { won: { stallNear: 2 }, ignored: { pushNear: 1, text: 'Custody keeps at it' } },
  },
  {
    id: 'courier', name: 'A missing courier', blurb: 'A courier’s gone missing round here.', group: 'frontier',
    kinds: ['mining', 'transit', 'contested'], regions: [0, 6], weight: 1.1,
    prop: 'beacon', actors: [act('scout', 1, 'hold', 'meek', 'Courier', { from: 'site', ring: 10 })],
    card: 'sc_courier', at: 25, hail: 600, accept: ['look'],
    goal: { kind: 'reach', hold: 4, limit: 190, line: 'Find the missing courier' },
    win: { text: 'She’s alive · her parcel’s in your hold', flag: 'news', standing: { miners: 1 }, chits: 15 },
    lose: { text: 'Her beacon goes dark', standing: { miners: -1 } },
    after: { lost: { forget: true, text: 'Whatever she knew, it’s gone' }, ignored: { forget: true } },
  },
  {
    id: 'claim', name: 'A row over a wreck', blurb: 'Two crews, one wreck.', group: 'frontier',
    kinds: ['mining', 'contested', 'transit'], regions: [1, 5], weight: 1.1,
    prop: 'wreck', actors: [act('scout', 2, 'hold', 'wary', 'Gang ship', { from: 'site', ring: 24 }), act('freighter', 1, 'hold', 'meek', 'Scrap tug', { from: 'site', ring: 30 })],
    card: 'sc_claim', at: 25, hail: 420, accept: ['cut'],
    goal: { kind: 'reach', hold: 5, limit: 150, line: 'Strip the wreck' },
    win: { text: 'Supplies and Cyrite off the wreck', supplies: 3, krail: 25, score: 600 },
    lose: { text: 'They stripped it before you did' },
    ignore: { text: 'They settle it with guns' },
  },
  {
    id: 'convoy', name: 'A convoy wants an escort', blurb: 'A convoy that could do with some guns.', group: 'frontier',
    kinds: ['port', 'mining', 'contested', 'transit'], regions: [1, 5], weight: 1, holders: ['holdfast', 'guild', 'none', 'frontier', 'gutter'],
    actors: [act('freighter', 3, 'lead', 'meek', 'Convoy', { from: 'ahead', pace: 1 })],
    card: 'sc_convoy', at: 20, hail: 9999, accept: ['escort'],
    goal: { kind: 'follow', hold: 70, limit: 170, line: 'Stay with the convoy' },
    threat: { variant: 'raptor', n: 2, after: 25 },
    win: { text: 'The convoy made it to the gate', chits: 50, standing: { guild: 1, frontier: 1 } },
    lose: { text: 'You lost the convoy', standing: { guild: -1 } },
    after: { lost: { market: { supplies: 1.15, days: 8 }, text: 'Supplies aren’t getting through · prices go up' } },
  },
  {
    id: 'smugglers', name: 'A sealed crate', blurb: 'Somebody needs a crate moved quietly.', group: 'frontier',
    kinds: ['mining', 'transit', 'contested', 'port'], regions: [1, 6], weight: 1, holders: ['gutter', 'none', 'guild', 'holdfast'],
    actors: [act('scout', 1, 'hold', 'wary', 'Runner', { from: 'site', ring: 14 })],
    card: 'sc_smugglers', at: 30, hail: 360, goal: CALL,
    ignore: { text: 'The runner hangs up' },
  },
  {
    id: 'resistance', name: 'A hidden crew', blurb: 'People Custody doesn’t know about, short of supplies.', group: 'frontier',
    kinds: ['mining', 'transit', 'contested'], regions: [1, 5], weight: 0.9, holders: ['holdfast', 'none', 'gutter'],
    prop: 'settlement', card: 'sc_resistance', at: 30, hail: 480, accept: ['supply'],
    goal: { kind: 'reach', hold: 4, limit: 190, line: 'Take supplies to the hidden crew', give: { supplies: 4 } },
    win: { text: 'They’re up and running · the next Custody scanner goes dark', standing: { miners: 1, frontier: 1 }, stall: 4, flag: 'supplied_cell' },
    lose: { text: 'They’ve gone to ground', standing: { frontier: -1 } },
    after: { won: { stallNear: 3, text: 'A hidden crew keeps Custody off your back' } },
  },

  // ══ corporate ═══════════════════════════════════════════════════════════
  {
    id: 'inspection', name: 'A Custody inspection', blurb: 'A Custody checkpoint, right on the way.', group: 'corporate',
    kinds: ['port', 'mining', 'contested', 'transit'], regions: [0, 5], weight: 1.2, tight: 'lockdown',
    prop: 'checkpoint', actors: [act('picket', 2, 'hold', 'territorial', 'Custody patrol ship', { from: 'site', ring: 120 })],
    card: 'sc_inspection', at: 20, hail: 460, goal: CALL,
    ignore: { text: 'You went round them' },
  },
  {
    id: 'lockdown', name: 'A closed route', blurb: 'Custody’s closed this route to any ship that isn’t on the list.', group: 'corporate',
    kinds: ['port', 'mining', 'contested', 'transit'], regions: [0, 7], weight: 0, variant: true,
    prop: 'checkpoint', actors: [act('picket', 3, 'hold', 'territorial', 'Custody patrol ship', { from: 'site', ring: 150 })],
    card: 'sc_lockdown', at: 20, hail: 520, goal: CALL,
    ignore: { text: 'You went round them' }, after: { ignored: { pushNear: 0.5 } },
  },
  {
    id: 'survey', name: 'A Custody scanner', blurb: 'A Custody scanner, nearly finished.', group: 'corporate',
    kinds: ['mining', 'transit', 'contested'], regions: [0, 5], weight: 1.1,
    prop: 'relay', actors: [act('picket', 1, 'hold', 'wary', 'Custody patrol ship', { from: 'site', ring: 60 })],
    card: 'sc_survey', at: 25, hail: 480, accept: ['cut', 'jam'], seen: ['relay_post'],
    goal: { kind: 'reach', hold: 8, limit: 170, line: 'Cut the scanner’s power', give: { supplies: 2 } },
    win: { text: 'The scanner’s off · Custody slows down round here', stall: 4, notice: { custody: 1 } },
    lose: { text: 'The scanner finished', stall: -3 },
    ignore: { text: 'The scanner finishes', stall: -2 },
    after: { won: { stallNear: 3 }, lost: { pushNear: 1, text: 'The scanner’s finished · Custody knows the way' }, ignored: { pushNear: 1 } },
  },
  {
    id: 'sweep', name: 'A Custody sweep', blurb: 'Patrols everywhere. Custody’s been through here.', group: 'corporate',
    kinds: ['mining', 'transit', 'contested', 'port'], regions: [0, 7], weight: 0, variant: true,
    actors: [act('picket', 3, 'orbit', 'territorial', 'Custody patrol', { from: 'ahead', ring: 130, pace: 0.8 })],
    card: 'sc_sweep', at: 25, hail: 9999, goal: CALL,
  },

  // ══ unknown: the Thren ═══════════════════════════════════════════════════
  {
    id: 'thren_pass', name: 'Something went past', blurb: 'Something crossed the scope, and it didn’t answer.', group: 'unknown',
    kinds: ['mining', 'transit', 'contested', 'port'], regions: [0, 7], weight: 0.5,
    actors: [act('mote', 5, 'pass', 'wary', 'Unknown formation', { from: 'ahead', pace: 1.2 })],
    at: 50, hail: 9999, goal: CALL, seen: ['saw_thren'],
    say: [{ on: 'start', from: 'Scope', text: '“Something just went past us. No ID signal. A lot of it.”' }],
  },
  {
    // Copperline, the Reach's last stop: Brook in a Custody transport, run down before it makes the Jump Gate (living-world plan,
    // 21 November 2026). The stop's story card is its call (content/script/reach.ts plays it); breaking him out is a chase, not a line
    id: 'brook_transport', name: 'The Custody Transport', blurb: 'A Custody transport, taking Adam Brook to a cell.', group: 'corporate',
    kinds: ['port'], regions: [0, 0], weight: 0,
    actors: [
      act('freighter', 1, 'hold', 'meek', 'Custody transport', { target: true, hp: 2.2, from: 'ahead' }),
      act('picket', 2, 'pass', 'hostile', 'Transport escort', { foe: true, from: 'ahead' }),
    ],
    card: 'story_brook_road', also: ['story_brook_declined'], at: 1e9, hail: -1, accept: ['rescue'],
    goal: { kind: 'strike', hold: 0, limit: 150, line: 'Stop Brook’s transport', run: { gate: true, alive: true, sunk: 'The transport breaks up · Custody picks up Brook’s pod' } },
    win: { text: 'Brook’s aboard · Custody saw it was you', flag: 'brook_free', standing: { custody: -1 } },
    lose: { text: 'The transport gets to the gate · Brook’s gone', flag: 'brook_taken' },
    ignore: { text: 'The transport goes on without you · Brook’s gone', flag: 'brook_taken' },
    say: [{ on: 'won', from: 'Adam Brook', text: '“I’ll make copies. They can’t arrest every one of them.”' }],
  },
  {
    // The Long Walk, the Marches' set piece (living-world plan, 21 November 2026): the Drift fleet is in sight on arrival, waiting
    // for her. Ma Saffi's card is the call (content/script/legs.ts plays it at her ship); its one answer walks the fleet to the
    // Jump Gate while Kellern security comes for it. The count is on the HUD, and a hull lost stays lost.
    id: 'drift_walk', name: 'Walk with the Drift', blurb: 'The Drift, walking to the Jump Gate, with Kellern’s guns on them.', group: 'frontier',
    kinds: ['transit'], regions: [1, 1], weight: 0,
    // Anka's lifeboat trails at the back, the slowest of them (1 January 2027: it was a job of its own at Wake). Raiders go for it, and
    // hanging back for her is keeping up (sim/mission.ts escort)
    actors: [
      act('hauler', 5, 'lead', 'meek', 'Drift ship', { target: true, civil: true, hp: 1.6, pace: 0.7, from: 'ahead' }),
      act('freighter', 1, 'lead', 'meek', 'Anka’s lifeboat', { target: true, civil: true, hp: 1.2, pace: 0.55, from: 'ahead', last: true }),
    ],
    card: 'story_drift', at: 1, hail: -1, accept: ['swap'],
    goal: { kind: 'escort', hold: 100, limit: 0, line: 'Walk the Drift to the Jump Gate' },
    waves: [
      { variant: 'picket', n: 2, at: 12, say: '“Kellern security. They want the Drift off the lane.”' },
      { variant: 'scout', n: 2, at: 34, last: true, say: '“Raiders, on Anka’s lifeboat at the back. Get them off her.”' },
      { variant: 'picket', n: 3, at: 62, say: '“More of them, up ahead. Stay with the fleet.”' },
    ],
    win: { text: 'Kellern turns back · the Drift’s way to the gate is clear', flag: 'drift_walked', standing: { miners: 1 } },
    lose: { text: 'The Drift are scattered · nobody made it to the gate', flag: 'drift_scattered' },
    ignore: { text: 'The Drift walk on without you' },
    say: [{ on: 'won', from: 'Ma Saffi', text: '“We count every ship that gets there, love. Today, we counted yours.”' }],
  },
  {
    id: 'thren_curious', name: 'It’s looking at you', blurb: 'Something’s matching your speed, and keeping its distance.', group: 'unknown',
    kinds: ['mining', 'transit', 'port', 'contested'], regions: [0, 7], weight: 0.5,
    actors: [act('weaver', 1, 'orbit', 'wary', 'Unknown contact', { from: 'ahead', ring: 55, pace: 0.8 })],
    at: 45, hail: 9999, goal: CALL, seen: ['saw_thren', 'thren_curious'],
    say: [{ on: 'near', from: 'Scope', text: '“Something’s matching our speed. It’s not saying anything. No guns that I can see.”' }],
  },
  {
    id: 'thren_swarm', name: 'A swarm in the Cyrite', blurb: 'Odd shapes moving through the Cyrite.', group: 'unknown',
    kinds: ['mining', 'contested', 'transit'], regions: [1, 7], weight: 0.5,
    actors: [act('mote', 7, 'pass', 'wary', 'Swarm', { from: 'ahead', pace: 0.7 }), act('weaver', 1, 'pass', 'wary', 'Swarm', { from: 'ahead', pace: 0.7 })],
    at: 40, hail: 9999, goal: CALL, seen: ['saw_thren', 'thren_swarm'],
  },
  {
    id: 'thren_guard', name: 'Something’s guarding it', blurb: 'A rich seam of Cyrite, with something all round it.', group: 'unknown',
    kinds: ['mining', 'contested'], regions: [1, 7], weight: 0.6,
    prop: 'seam', actors: [act('mote', 4, 'hold', 'territorial', 'Thren', { from: 'site', ring: 85 }), act('weaver', 1, 'hold', 'territorial', 'Thren', { from: 'site', ring: 85 })],
    at: 30, hail: 9999, goal: CALL, seen: ['saw_thren', 'thren_territory'],
    say: [{ on: 'near', from: 'Scope', text: '“They’re all sat round that Cyrite. And they’re all facing outwards.”' }],
  },
  {
    id: 'thren_exchange', name: 'A swap', blurb: 'A Thren, sitting next to some Cyrite. It looks like it’s waiting.', group: 'unknown',
    kinds: ['mining', 'transit', 'contested'], regions: [2, 7], weight: 0.5,
    prop: 'object', actors: [act('shard', 1, 'hold', 'drawn', 'Thren object', { from: 'site', ring: 30 })],
    card: 'sc_thren_exchange', at: 30, hail: 220, accept: [], goal: CALL, seen: ['saw_thren', 'thren_trade'],
  },
  {
    id: 'thren_hurt', name: 'A hurt Thren', blurb: 'A broken Thren, drifting on its own.', group: 'unknown',
    kinds: ['mining', 'transit', 'contested'], regions: [2, 7], weight: 0.5,
    prop: 'object', actors: [act('mote', 1, 'hold', 'meek', 'Hurt Thren', { from: 'site', ring: 10 })],
    card: 'sc_thren_hurt', at: 30, hail: 260, goal: CALL, seen: ['saw_thren', 'thren_hurt'],
  },
  {
    id: 'thren_shadow', name: 'The map goes funny', blurb: 'The map can’t make its mind up here.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [3, 7], weight: 0.5,
    actors: [act('mote', 3, 'follow', 'wary', 'Unknown contacts', { from: 'astern', ring: 120, pace: 0.9 })],
    at: 60, hail: 9999, goal: CALL, seen: ['saw_thren', 'thren_lane'],
    say: [{ on: 'start', from: 'ADA-1 · your ship', text: '“The Jump Gate’s drifting about on the map. It’s not us. Something’s messing with it.”' }],
  },
  {
    id: 'thren_watch', name: 'They’re lining up', blurb: 'Thren, all in a line, facing the way you’re going.', group: 'unknown',
    kinds: ['transit', 'contested', 'mining'], regions: [5, 7], weight: 0.5,
    prop: 'lane', actors: [act('mote', 6, 'hold', 'territorial', 'Thren', { from: 'site', ring: 60 }), act('shard', 1, 'hold', 'territorial', 'Thren', { from: 'site', ring: 60 })],
    at: 30, hail: 9999, goal: CALL, seen: ['saw_thren', 'thren_lane', 'thren_watch'],
    say: [{ on: 'near', from: 'Scope', text: '“It’s a line. A dead straight line. Nobody drew that.”' }],
  },

  // ══ unknown: the Voice ═══════════════════════════════════════════════════
  {
    id: 'voice_relay', name: 'A Sentinel wakes up', blurb: 'An old Sentinel’s talking, and nobody’s switched it on.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested', 'port'], regions: [0, 7], weight: 0.5,
    prop: 'relay', card: 'sc_voice_relay', at: 30, hail: 260, goal: CALL, seen: ['saw_voice', 'voice_heard'],
  },
  {
    id: 'voice_repair', name: 'A ship that mends things', blurb: 'A ship with nobody on it, mending another one.', group: 'unknown',
    kinds: ['mining', 'transit', 'contested'], regions: [1, 7], weight: 0.5,
    prop: 'foundry', card: 'sc_voice_repair', at: 30, hail: 240, goal: CALL, seen: ['saw_voice', 'voice_mended'],
  },
  {
    id: 'voice_knows', name: 'It knows your ship', blurb: 'Something calls the Wayward by name.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested', 'port'], regions: [2, 7], weight: 0.5,
    prop: 'relay', card: 'sc_voice_knows', at: 30, hail: 260, goal: CALL, seen: ['saw_voice', 'voice_knows'],
  },
  {
    id: 'voice_request', name: 'An errand for the Voice', blurb: 'The Voice wants something carried.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [3, 7], weight: 0.5,
    prop: 'relay', card: 'sc_voice_request', at: 30, hail: 260, goal: CALL, seen: ['saw_voice', 'voice_asked'],
  },
  {
    id: 'voice_guide', name: 'Another way round', blurb: 'A ship that knows a way that isn’t on your map.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [2, 7], weight: 0.5,
    actors: [act('probe', 1, 'lead', 'meek', 'Unknown ship', { from: 'ahead', pace: 1.1 })],
    card: 'sc_voice_guide', at: 25, hail: 9999, accept: ['follow'],
    goal: { kind: 'follow', hold: 45, limit: 160, line: 'Follow the unknown ship' },
    trap: { variant: 'whisper', n: 3, at: 0.62 },
    win: { text: 'It took you round the patrol · and left without a word', standing: {}, hunt: 0.5, flag: 'voice_led' },
    lose: { text: 'You lost it in the dark' },
    seen: ['saw_voice', 'voice_guide'],
  },
  {
    id: 'voice_direct', name: 'The Voice has a question', blurb: 'Every screen’s come on at once.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [6, 7], weight: 0.5,
    prop: 'foundry', card: 'sc_voice_direct', at: 30, hail: 280, goal: CALL, seen: ['saw_voice', 'voice_direct'],
  },

  // ══ unknown: the old lanes, and where the two stories meet ═══════════════
  {
    id: 'old_object', name: 'Something that isn’t on the map', blurb: 'Something odd. The readings don’t agree.', group: 'unknown',
    kinds: ['mining', 'transit', 'contested'], regions: [2, 7], weight: 0.5,
    prop: 'wreck', card: 'sc_old_object', at: 30, hail: 300, accept: ['look'],
    goal: { kind: 'watch', hold: 6, limit: 150, line: 'Look inside the wreck' },
    win: { text: 'Something in there liked your Cyrite', krail: 30, score: 600, flag: 'saw_object' },
    lose: { text: 'It went quiet' },
    seen: ['saw_object'],
  },
  {
    id: 'strange_ship', name: 'A ship that follows', blurb: 'Somebody’s behind you, going wherever you go.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [2, 7], weight: 0.5,
    actors: [act('probe', 1, 'follow', 'wary', 'Unknown ship', { from: 'astern', ring: 160, pace: 1 })],
    at: 55, hail: 9999, goal: CALL, seen: ['saw_unknown_ship'],
    say: [{ on: 'near', from: 'Scope', text: '“It’s been behind us for six minutes. It’s not hiding, and it’s not catching up.”' }],
  },
  {
    id: 'yard_hulk', name: 'Something in a Custody yard', blurb: 'A Custody yard, and something in the dock that isn’t a ship.', group: 'corporate',
    kinds: ['mining', 'contested', 'port'], regions: [4, 7], weight: 0.5,
    prop: 'yard', actors: [act('lancer', 1, 'hold', 'territorial', 'Custody yard guard', { from: 'site', ring: 100 }), act('shard', 1, 'hold', 'meek', 'A dead Thren, a big one', { from: 'site', ring: 8 })],
    card: 'sc_yard_hulk', at: 30, hail: 520, accept: ['cut'],
    goal: { kind: 'reach', hold: 8, limit: 180, line: 'Get to the dock', give: { supplies: 3 } },
    win: { text: 'It’s loose · it’s off into the dark', flag: ['freed_hulk', 'saw_hulk'], notice: { custody: 3, thren: -3 } },
    lose: { text: 'The yard crews were ready for you' },
    ignore: { text: 'You left it where it was' },
    seen: ['saw_hulk'],
  },
  {
    id: 'foundry_both', name: 'Machines and swarm', blurb: 'An old factory, still running, with Thren in it.', group: 'unknown',
    kinds: ['mining', 'contested', 'transit'], regions: [6, 7], weight: 0.5,
    prop: 'foundry', actors: [act('drone', 2, 'hold', 'wary', 'Factory drone', { from: 'site', ring: 40 }), act('mote', 5, 'orbit', 'wary', 'Thren', { from: 'site', ring: 50, pace: 0.5 })],
    at: 30, hail: 9999, goal: CALL, seen: ['saw_voice', 'saw_thren', 'both_seen'],
    say: [{ on: 'near', from: 'Scope', text: '“They’re not fighting each other. The drones are letting them through.”' }],
  },
  {
    id: 'lane_signal', name: 'A signal that answers', blurb: 'There’s a pattern in the static, and it changes when you listen.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested'], regions: [1, 7], weight: 0.5,
    prop: 'relay', card: 'sc_lane_signal', at: 30, hail: 280, goal: CALL, seen: ['saw_signal'],
  },
  {
    id: 'unknown_pulse', name: 'Everything goes haywire', blurb: 'For a few seconds, nothing on the dash agrees.', group: 'unknown',
    kinds: ['transit', 'mining', 'contested', 'port'], regions: [3, 7], weight: 0.5,
    at: 70, hail: 9999, goal: CALL, seen: ['saw_pulse'],
    say: [{ on: 'start', from: 'ADA-1 · your ship', text: '“That’s odd. Everything went haywire for a second there. It’s back now. No idea why.”' }],
  },
];

SITUATIONS.push(...MISSIONS, ...FAVOUR_SCENES);

export const SITUATION_BY_ID: Record<string, SituationDef> = Object.fromEntries(SITUATIONS.map((s) => [s.id, s]));


// ── the timetable ─────────────────────────────────────────────────────────
// Where a situation is promised. `col` is the column inside the region (0 the
// first after the way in); every system in that column plays it, so the
// player meets it whichever lane they take. The first thirty minutes are
// laid out here on purpose: the first trade, the first thing to decide for
// someone else, the checkpoint, and then the first thing that is not human.
// The alien thread runs through every region: presence from the first,
// interaction in the middle, understanding late.
export interface ArcRow { region: number; col: number; id: string }
export const ARC: ArcRow[] = [
  // the Reach: why are they still following me · what was that signal. The first columns carry nothing: the escape, the first
  // refit and the first port come first. Then, by the pilot's clock (about 2.5 minutes a system), the first human optional
  // situation at 15 to 20 minutes, a checkpoint at 20 to 25, and the first alien moment at 25 to 30.
  { region: 0, col: 4, id: 'trader' },
  { region: 0, col: 5, id: 'shortage' },
  { region: 0, col: 6, id: 'inspection' },
  { region: 0, col: 7, id: 'thren_pass' },
  { region: 0, col: 8, id: 'voice_relay' },
  // the Marches: who survived · why Thren near the routes
  { region: 1, col: 0, id: 'thren_curious' },
  { region: 1, col: 1, id: 'thren_swarm' },
  { region: 1, col: 3, id: 'voice_repair' },
  { region: 1, col: 5, id: 'thren_guard' },
  // the Salvage Belt: what was abandoned · why wrecks do not behave
  { region: 2, col: 2, id: 'old_object' },
  { region: 2, col: 5, id: 'strange_ship' },
  { region: 2, col: 7, id: 'thren_hurt' },
  // the Drift Deep: who knows the old routes · who has been travelling them
  { region: 3, col: 2, id: 'thren_shadow' },
  { region: 3, col: 5, id: 'voice_knows' },
  { region: 3, col: 7, id: 'lane_signal' },
  // the Breaker Yards: what was hidden · what technology was taken apart
  { region: 4, col: 2, id: 'yard_hulk' },
  { region: 4, col: 5, id: 'voice_request' },
  // the Free Ports: who to trust · who else knows
  { region: 5, col: 2, id: 'thren_exchange' },
  { region: 5, col: 5, id: 'voice_guide' },
  // the Hollows: what do they already know · what are the Thren doing
  { region: 6, col: 2, id: 'foundry_both' },
  { region: 6, col: 5, id: 'thren_watch' },
  // the Last Lanes: what to do with the truth · what the lanes connect to
  { region: 7, col: 3, id: 'voice_direct' },
  { region: 7, col: 8, id: 'unknown_pulse' },
];

/** The chance a system with no promised situation has one, by kind; a quiet one has far fewer. */
export const SIT_CHANCE: Partial<Record<SystemKind, number>> = { mining: 0.3, transit: 0.25, port: 0.2, contested: 0.35 };
export const SIT_CHANCE_QUIET = 0.05;
/** Columns at the start of the first region with nothing rolled in them: the escape, the first refit and the first port. */
export const EARLY_QUIET = 4;
/**
 * Columns of each region (eight regions) where every system carries a job: about two in three (four in the first region, which opens
 * quiet). A job rings on arrival, so this is how often a player is offered one. The roll adds more on top.
 */
export const JOB_COLS = [4, 6, 6, 6, 6, 6, 6, 8];
/** A netted system with none gets a sweep this often. */
export const SWEEP_CHANCE = 0.45;

// ── the questions ─────────────────────────────────────────────────────────
// Every region asks two things, one human and one not. The player-facing
// themes: short, and not answered by a block of text.
export const QUESTIONS: Array<{ human: string; unknown: string }> = [
  { human: 'Why’s the government still after me?', unknown: 'What was that strange signal?' },
  { human: 'Who’s still alive out here?', unknown: 'Why are the Thren so close in?' },
  { human: 'What got left behind?', unknown: 'Why do some of the wrecks still talk?' },
  { human: 'Who still knows the old routes?', unknown: 'And who’s been using them?' },
  { human: 'What was the government hiding?', unknown: 'What were they taking apart?' },
  { human: 'Who can I trust?', unknown: 'Who else knows about the old lanes?' },
  { human: 'How much does the government already know?', unknown: 'What are the Thren really doing?' },
  { human: 'What do I do with the truth?', unknown: 'What are the gates for?' },
];

// Why the player is going on, one line a region, for the chart's goal: a reminder of the quest.
// Each answers the region's human question above, in the same order.
export const WHYS: string[] = [
  'Kellern wants the ship back, and so does Custody. Get to the Narrows before they get to you.',
  'Ada’s file is on board. Cross the Marches, and find out who’s left out here.',
  'Old wrecks keep old secrets. Find what got left behind.',
  'The Drift remember the old routes. Find somebody who still knows them.',
  'The government took ships apart here to hide something. Get through with the file.',
  'Everyone trades here, and nobody asks. Find somebody you can trust with the truth.',
  'Nobody lives here. Find out how much the government already knows, and stay ahead of it.',
  'One gate left. Get the truth out before Calloway takes it back.',
];

// ── the observations ──────────────────────────────────────────────────────
// What the Archive keeps of the unknown: what you saw, and what people say
// about it. Theories contradict each other on purpose.
export interface Observation { flag: string; name: string; line: string; theory: string }
export const OBSERVATIONS: Observation[] = [
  { flag: 'saw_thren', name: 'The formation', line: 'A lot of something crossed the scope, and never said a word.', theory: 'Pirates, say the gangs. Survey drones, says the government. Neither of them looked up.' },
  { flag: 'thren_curious', name: 'The watcher', line: 'Something matched your speed, had a good look at you, and left.', theory: 'Nobody’s ever seen a Thren do that to a ship that wasn’t carrying Cyrite.' },
  { flag: 'thren_swarm', name: 'The feeding', line: 'A swarm moved through a Cyrite field and ignored everything in it.', theory: 'The miners say they eat it. Ilse says they count it.' },
  { flag: 'thren_territory', name: 'The ring', line: 'They sat round a seam of Cyrite, and every one of them faced outwards.', theory: 'Is it theirs? A nest? Or are they guarding it for somebody?' },
  { flag: 'thren_trade', name: 'The swap', line: 'A Thren gave you something back for your Cyrite.', theory: 'A swap. Or a test. Or a little one, finding out what’s good to eat.' },
  { flag: 'thren_hurt', name: 'The hurt one', line: 'A Thren, broken and drifting.', theory: 'So they can be hurt. Somebody’s been hurting them for a long time.' },
  { flag: 'thren_lane', name: 'The drifting gate', line: 'The Jump Gate drifted about on the map, and something was doing it.', theory: 'The gates are ours. What’s in between them never was.' },
  { flag: 'thren_watch', name: 'The line', line: 'The Thren, in a straight line, facing the way you were going.', theory: 'It could be a border. It could be a welcome. It could be a warning.' },
  { flag: 'saw_voice', name: 'The Sentinel', line: 'A Sentinel that should be dead answered you, by name.', theory: 'A dodgy wire, say the Dust Traders. A person, say the Drift.' },
  { flag: 'voice_mended', name: 'The mender', line: 'A factory ship fixed the Wayward, and asked for nothing.', theory: 'It was practising on you. Or it was being kind. The Voice won’t say.' },
  { flag: 'voice_knows', name: 'The tip-off', line: 'The Voice told you something only the Governor should know.', theory: 'It listens to everything. It always has.' },
  { flag: 'voice_asked', name: 'The errand', line: 'The Voice asked you to carry something.', theory: 'Why would a machine need a courier?' },
  { flag: 'voice_guide', name: 'The guide', line: 'An unknown ship led you past a trap and left.', theory: 'The Voice again, probably. It knows every way round there is.' },
  { flag: 'voice_direct', name: 'The voice', line: 'Every screen in the system talked to you at once.', theory: 'One mind, or lots of them agreeing. The Voice says “we”, and means it.' },
  { flag: 'saw_object', name: 'The warm thing', line: 'Something in a wreck, and no yard ever made it.', theory: 'The scrappers leave it alone. They say it got out of there on its own.' },
  { flag: 'saw_unknown_ship', name: 'The follower', line: 'A ship sat behind you for six minutes, and never caught up.', theory: 'It was learning how people fly.' },
  { flag: 'saw_hulk', name: 'The thing in the dock', line: 'The government was cutting up a dead Thren, a big one.', theory: 'It’s just an old wreck, say the yard crews. It isn’t, says the Voice.' },
  { flag: 'both_seen', name: 'The factory', line: 'The Voice’s machines let the Thren straight through.', theory: 'They’re not enemies. Maybe they never were.' },
  { flag: 'saw_signal', name: 'The signal', line: 'There was a pattern in the static, and it changed when you listened.', theory: 'Cyrite sings, the old miners say, if you’ve got enough of it.' },
  { flag: 'raider_den', name: 'The den', line: 'A hollowed-out rock with an amber light in it, and ships tied up outside.', theory: 'The gangs call it home. Custody calls it a clerical error.' },
  { flag: 'thren_seed', name: 'The seed', line: 'Something purple growing on a rock, with little Thren coming off it.', theory: 'Leave it alone and it grows. Nobody agrees what into.' },
  { flag: 'relay_post', name: 'The Custody lookout', line: 'A Custody listening post, with two patrol ships docked on it.', theory: 'It listens to everyone. Nobody’s ever told it to stop.' },
  { flag: 'saw_pulse', name: 'The pulse', line: 'For a few seconds, nothing on the dash agreed.', theory: 'The gate breakers are still working, somewhere.' },
];
