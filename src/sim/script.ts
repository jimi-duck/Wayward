import type { Busy } from './desk';
import { STORY_PLACES } from '../content/script/places';

/** Lines a story place waits on (a hull's hail, the line that says something is coming across): cues. They go ahead of the queue, so
 * the scene she is in is never kept waiting behind news from elsewhere (owner, 24 November 2026: voice messages out of sync). */
export const CUES: ReadonlySet<string> = new Set(STORY_PLACES.flatMap((p) => [p.hail, p.after]).filter((x): x is string => !!x));

/** Someone's word on a job she has just finished, or turned down. */
const answersJob = (r: Row | undefined): boolean => !!r && 'radio' in r.do && r.on.on === 'flag' && r.on.flag.startsWith('job_');

/** A hail's place, done: the hail leads to it, so once she is there it goes unsaid (Script.outdated). */
const HAIL_DONE = new Map(STORY_PLACES.filter((p) => p.hail).map((p) => [p.hail!, (flags: ReadonlySet<string>) => flags.has(p.done) || (p.skip ?? []).some((f) => flags.has(f))]));

// ── a stop's script ───────────────────────────────────────────────────────
// The story's lines at a stop (content/script/), played at a safe moment and
// never dropped. A row has a trigger (`on`), an optional condition on flags
// (`if`) and one output (`do`). A triggered row joins a queue and plays in
// order, one at a time:
//
//   radio, notice  · wait while the player fights or jumps, and 2 s apart
//   card           · offered to the comms desk (which waits for a clear sky); the
//                    queue holds until it has been answered
//   objective, wall, pursuit · quiet bookkeeping: done at once, in no queue
//
// A row's `wall` flag is set the moment it triggers, before any line about it
// plays: clues live in the Wall. Rows still waiting at a jump are carried
// (`Script.pending`, saved in `carry.pending`) and play at the next stop's
// first free moment. Plain data: the tests and the pilot run it headless.
//
// A stop's main beats (`main`: its card, an arrival's handshake) hold the Jump
// Gate until they have played (sim/world.ts `gateHeld`). If one still has not
// after the hold's release, `release` carries it on, so it plays first thing
// at the next stop: a beat is never dropped, and once played never returns.

export type Tone = 'teal' | 'amber' | 'red' | 'white';

export type Trigger =
  | { on: 'arrive'; delay?: number }
  /** The first free moment, `after` seconds from arriving at the least. */
  | { on: 'free'; after?: number }
  /** Drifting: slow, with a free sky. */
  | { on: 'settle' }
  /** The tank at this share (0 to 1) or more. */
  | { on: 'tank'; share: number }
  /** Within `within` units of a named site (`gate`, `port`, `audit`, or a stop's own). */
  | { on: 'near'; site: string; within: number }
  /** Another row has played, `delay` seconds ago at the least. */
  | { on: 'after'; row: string; delay?: number }
  | { on: 'flag'; flag: string }
  /** The pursuit has closed to this many days or fewer (sim/hunt.ts PURSUIT); never at a breather. */
  | { on: 'pursuit'; days: number }
  /** Near the Jump Gate. */
  | { on: 'leave' }
  /** A story place of this stop is done: held at, or taken aboard (sim/places.ts). The gate waits on it, and names it. */
  | { on: 'place'; place: string };

export type Output =
  | { radio: { from: string; caller: string; text: string; /** The message in a few words, for the flight; the whole of it goes to the log (sim/floor.ts `Weight`). */ gist?: string; /** Said in step with what she is doing (talked in to a place): it goes ahead of the gap, or not at all if it waited 6 s (sim/floor.ts). */ live?: boolean; /** One turn of a conversation: it follows the line before it as soon as that line is read, not after the radio's gap (sim/floor.ts). */ scene?: boolean; /** The row it answers, with `scene`: nothing else waiting comes between the two. */ lead?: string; /** The row it comes from (filled in by the runner), so the world can tell when it is heard. */ row?: string; /** A line a story place waits on (CUES), or a row's own `cue`: told next, ahead of the queue and its quiet. */ cue?: boolean | 'now'; /** A big moment (Row.big). */ big?: boolean; /** A main beat: the gate waits for it to be heard. */ main?: boolean; /** What someone says of a job as it ends (its row waits on a `job_` flag): it goes ahead of news from elsewhere (sim/floor.ts). */ answer?: boolean } }
  | { notice: { tone: Tone; headline: string; reason?: string; /** Raised by coming near somewhere: it says where she is, so it goes out of date like the ship's own notices. */ near?: boolean } }
  | { objective: { main?: string; quiet?: string; /** The trigger of the row that set it (filled in by the runner). */ from?: Trigger['on'] } }
  | { card: string; /** Opens in a fight (an urgent row): the gate waits on it. */ urgent?: boolean; /** Earned at a story place: it opens there and then, not when the desk next has a quiet moment (by then she has flown off). */ now?: boolean }
  | { wall: string }
  | { pursuit: string }
  /** Hunters come now (the stop's pursuit starts, its heat up): yard security after the work orders. */
  | { chase: true };

/** What a row needs of the flags: all of `has`, none of `not`, one at least of `any`, and fewer than `under` of `few.of`. `full`: only with the tank over half (true) or at half or under (false). */
export interface Cond { has?: string[]; not?: string[]; any?: string[]; few?: { of: string[]; under: number }; full?: boolean }

export interface Row {
  id: string;
  /** The stop it belongs to (content/road.ts `script`), or `*` for any stop of the road. */
  stop: string;
  on: Trigger;
  if?: Cond;
  /** A Wall flag set the moment the row triggers. */
  wall?: string;
  do: Output;
  /** A job at this stop does not ring until this row has played (the hub's beat comes before any job). */
  holdsJob?: boolean;
  /** Flavour only: seconds in the queue before it is dropped. Story rows never expire. */
  stale?: number;
  /** A main beat of its stop: the Jump Gate holds until it has played, and a release carries it to the next stop. */
  main?: boolean;
  /** Dropped unsaid if this flag is set while it waits (queued, or on the floor): a lead-up line the beat it leads to now tells (Kessel's backstory, once the council's card is up). */
  until?: string;
  /** A line for the fight itself (the Narrows' reboot): it plays while the player fights, not only in a quiet moment. */
  urgent?: boolean;
  /** Said next, ahead of the queue and a card's quiet, as the lines a story place waits on are (CUES): a gate's last words, which she would
   * otherwise fly out on, or the call that tells her where she is going (25 December 2026). `now`: over whatever is on the radio, at once
   * (sim/floor.ts NOW), for words said as she goes through the ring. */
  cue?: boolean | 'now';
  /** One of the story's big moments: nothing is said for FLOOR.big seconds after it (sim/floor.ts), so it can sink in. */
  big?: boolean;
  /** A card from somebody who has just flown in to say it, and is there to see: it opens at once, as one earned at a story place does, and not
   *  when the desk next has room for a card (the Governor, out of the Last Toll's gate). */
  inPerson?: boolean;
}

/** What the world tells the script each step. */
export interface Ctx {
  /** Run time, and when this sortie began. */
  t: number;
  arrived: number;
  busy: Busy;
  /** A free moment (sim/world.ts `scriptFree`): no hostile in range, no fire for 4 s, no card open, no job fight, not in a ring or a jump. */
  free: boolean;
  /** As `free`, and the radio is quiet: nothing queued, nothing on screen (a `free` row is colour, said in a lull). */
  lull?: boolean;
  /** Slow enough to look about. */
  slow: boolean;
  /** The tank, 0 to 1. */
  tank: number;
  /** Days until the pursuit is here, if the player stays (Infinity where none runs). */
  pursuit: number;
  /** Units to a named site (Infinity: not here). */
  dist(site: string): number;
  /** How far the gate stands from the arrival point; "leave" scales to it on short lanes. */
  lane?: number;
  flags: ReadonlySet<string>;
  /** A card has been answered (or none is open and it was seen). */
  cardDone(id: string): boolean;
  /** A story place is done (sim/places.ts). */
  placeDone?(id: string): boolean;
}

/** Seconds between two lines, and how near the gate "leave" is. */
export const GAP = 2;
/** Seconds: a radio row `after` a radio row by no more than this is the next turn of one conversation (`scene`). */
export const SCENE_GAP = 3;
export const LEAVE_R = 900;
/** "Leave" fires within this of the gate: LEAVE_R, or under half the lane on a short one. */
export function leaveR(lane?: number): number { return lane ? Math.min(LEAVE_R, lane * 0.45) : LEAVE_R; }

/** A row waiting its turn: when it fired, whether it came over a jump, whether it follows the card before it. */
export interface Queued { id: string; at: number; carried: boolean; follow?: boolean }

export class Script {
  /** Rows by id, for any stop (a carried row may belong to the last one). */
  private readonly all: Map<string, Row>;
  /** This stop's rows that wait on a place. */
  private readonly atPlace: Row[];
  private readonly mine: Row[];
  /** Triggered, waiting their turn (row ids). */
  private queue: Queued[] = [];
  /** When the last card was answered: a card set off by that answer follows it at once (a chained beat). */
  private answeredAt = -Infinity;
  /** Triggered or played this sortie, and when each was played. */
  private fired = new Set<string>();
  private playedAt: Map<string, number>;
  private last = -Infinity;
  /** A card out with the desk: nothing else plays until it is answered. */
  private holding: { row: string; card: string } | null = null;
  /** Main beats the gate let go of before they triggered: carried to the next stop. */
  private released: string[] = [];
  /** A place inside a hub system: its name is over it on the screen, so its arrival notice goes unsaid (owner, 1 January 2027). */
  private readonly inside: boolean;

  /**
   * @param rows every row of the script; those of `stop` can trigger here
   * @param seen the ids already played on the journey (`carry.seen`)
   * @param pending the ids carried over a jump (`carry.pending`)
   * @param times when each row played, shared between the scripts of one sortie (a hub system switches script as she flies from place
   *   to place, content/hubs.ts), so a row `after` another still follows it
   * @param hub in a hub system's point of interest, the hub's own script key: its rows set off by a flag or a story place play here too, as they answer
   *   what she just did there (owner, 11 December 2026: Ilse's call waited until she had flown out of Kellern's dock)
   */
  constructor(rows: readonly Row[], private readonly stop: string, private readonly seen: Set<string>, pending: readonly (string | Queued)[] = [], times = new Map<string, number>(), hub?: string) {
    this.playedAt = times;
    this.inside = !!hub && hub !== stop;
    this.all = new Map(rows.map((r) => [r.id, r]));
    this.atPlace = rows.filter((r) => r.on.on === 'place' && r.stop === stop);
    // in a hub's point of interest, the hub's own rows that wait on a flag, a place or an earlier row still play: a chain the hub began
    // (Lantern Mile's lead to Ossie Raine's ferry) runs on while she is at the dock, not only once she has left it (owner, 19 December 2026)
    this.mine = rows.filter((r) => (r.stop === stop || r.stop === '*' || (!!hub && hub !== stop && r.stop === hub && (r.on.on === 'flag' || r.on.on === 'place' || r.on.on === 'after'))) && !seen.has(r.id));
    for (const p of pending) {
      const q = typeof p === 'string' ? { id: p, at: -Infinity, carried: true } : { ...p };
      if (this.all.has(q.id) && !seen.has(q.id) && !this.fired.has(q.id)) { this.fired.add(q.id); this.queue.push(q); }
    }
  }

  /**
   * The rows waiting, as they wait, for the script that takes over within the same system (a hub's point of interest, or back out
   * of one): a line that fired a moment ago is not a line carried over a jump, so it keeps its place and does not wait for a free moment.
   */
  handOver(): Array<string | Queued> { return [...(this.holding ? [this.holding.row] : []), ...this.queue.map((q) => ({ ...q })), ...this.released]; }
  /** Row ids waiting, for the save (`answered`: whether a card has been answered; its row is heard then, though the script only counts it on its next step). */
  pending(answered: (card: string) => boolean = () => false): string[] { return [...(this.holding && !answered(this.holding.card) ? [this.holding.row] : []), ...this.queue.map((q) => q.id), ...this.released]; }
  /** The row of the card just answered, until the script counts it: a save made there must not bring the card back. */
  justAnswered(answered: (card: string) => boolean): string[] { return this.holding && answered(this.holding.card) ? [this.holding.row] : []; }
  /** A card is out with the desk, not yet answered. */
  get holdingCard(): boolean { return this.holding !== null; }
  /** Whether a story line is waiting (the radio's chatter holds back for it). */
  waiting(): boolean { return this.queue.length > 0 || this.holding !== null; }
  /**
   * Whether a story card is out: a job's call waits for it. A stop's main card no longer comes first: the job rings as soon as the
   * arrival's scan is done and the story follows it (owner, 7 November 2026, replacing docs/overhaul/BEAT_MAP.md §0.2).
   */
  holdsJob(_flags?: ReadonlySet<string>, _tank = 0): boolean {
    return this.holding !== null;
  }

  /**
   * Whether a row's trigger could still come at this stop: it waits on nothing, or the flag or earlier row it waits on has come, or
   * is itself due here (a chain of rows leading to a main card counts from its first link).
   */
  private due(r: Row, flags: ReadonlySet<string>, tank: number, depth = 0): boolean {
    if (depth > 24) return false;
    const link = (x: Row) => !this.seen.has(x.id) && this.cond(x, flags, tank) && this.due(x, flags, tank, depth + 1);
    if (r.on.on === 'flag') {
      const f = r.on.flag;
      if (flags.has(f)) return true;
      return this.mine.some((x) => (('card' in x.do && x.do.card === f) || ('wall' in x.do && x.do.wall === f) || x.wall === f) && link(x));
    }
    if (r.on.on === 'after') {
      const id = r.on.row;
      if (this.played(id) || this.fired.has(id)) return true;
      const x = this.all.get(id);
      return !!x && (x.stop === this.stop || x.stop === '*') && link(x);
    }
    if (r.on.on === 'tank') return tank >= r.on.share;
    if (r.on.on === 'pursuit') return false;
    return true;
  }

  /**
   * The main beats still owed here: those that have triggered and not yet played, and those whose trigger is due. `handshake`: one
   * of them waits on the player reaching a site (a relay mast, a story place), which no clock should let go of.
   */
  owed(flags: ReadonlySet<string>, tank = 0): { any: boolean; handshake: boolean } {
    let any = false, handshake = false;
    if (this.holding && this.all.get(this.holding.row)?.main) any = true;
    for (const r of this.mine) {
      if (!r.main || this.seen.has(r.id) || this.playedAt.has(r.id) || this.released.includes(r.id)) continue;
      const waiting = this.fired.has(r.id);
      if (!waiting && !(this.cond(r, flags, tank) && this.due(r, flags, tank))) continue;
      any = true;
      if (!waiting && (r.on.on === 'near' || r.on.on === 'place')) handshake = true;
    }
    return { any, handshake };
  }

  /** The main beat the gate waits on first (the open card, else the first owed row), for the HUD to name: who calls and what it is. */
  owedRow(flags: ReadonlySet<string>, tank = 0): Row | null {
    if (this.holding) { const h = this.all.get(this.holding.row); if (h?.main) return h; }
    for (const r of this.mine) {
      if (!r.main || this.seen.has(r.id) || this.playedAt.has(r.id) || this.released.includes(r.id)) continue;
      if (this.fired.has(r.id) || (this.cond(r, flags, tank) && this.due(r, flags, tank))) return r;
    }
    return null;
  }

  /** The story place the gate waits on (a main beat not yet triggered that waits on one), else null. */
  owedPlace(flags: ReadonlySet<string>, tank = 0): string | null {
    for (const r of this.mine) {
      if (!r.main || r.on.on !== 'place' || this.fired.has(r.id) || this.seen.has(r.id) || this.released.includes(r.id)) continue;
      if (this.cond(r, flags, tank) && this.due(r, flags, tank)) return r.on.place;
    }
    return null;
  }

  /** The gate lets go: main beats owed here that have not triggered are carried on, to play first at the next stop. */
  release(flags: ReadonlySet<string>, tank = 0): string[] {
    const out: string[] = [];
    for (const r of this.mine) {
      if (!r.main || this.fired.has(r.id) || this.seen.has(r.id) || !this.cond(r, flags, tank) || !this.due(r, flags, tank) || 'wall' in r.do || 'objective' in r.do) continue;
      this.fired.add(r.id);
      this.released.push(r.id);
      out.push(r.id);
    }
    return out;
  }
  /** Whether a main beat of this stop is still to play here (one played, carried on or let go of by the gate is done). */
  mainsLeft(flags: ReadonlySet<string>, tank = 0): boolean {
    if (this.holding && this.all.get(this.holding.row)?.main) return true;
    return this.mine.some((r) => r.main && r.stop === this.stop && !this.played(r.id) && !this.released.includes(r.id)
      && this.cond(r, flags, tank) && (this.fired.has(r.id) || this.due(r, flags, tank)));
  }

  /**
   * At the Jump Gate, as she flies through: a card of this stop already due (out with the desk, or waiting its turn) is handed over now, to
   * open before the jump, so a beat is heard where it happens and not a system later (owner, 17 December 2026). Nothing new holds the gate.
   */
  dueAtGate(t: number): string | null {
    if (this.holding) return this.holding.card;
    const i = this.queue.findIndex((q) => { const r = this.all.get(q.id); return !!r && 'card' in r.do && (r.stop === this.stop || q.carried); });
    if (i < 0) return null;
    const q = this.queue.splice(i, 1)[0]!, r = this.all.get(q.id)!;
    if (!('card' in r.do)) return null;
    this.playedAt.set(r.id, t);
    this.last = t;
    this.holding = { row: r.id, card: r.do.card };
    return r.do.card;
  }

  /**
   * Or one on its way: a main card of this stop whose line before it has been told. A hull already by the ring as the key went in was
   * through it two seconds later, so Ada's first memory came a system late and Calloway's first call never came (25 December 2026).
   */
  nextAtGate(t: number, flags: ReadonlySet<string>, tank = 0): Row | null {
    const told = (id: string) => this.playedAt.has(id) || this.fired.has(id);
    const r = this.mine.find((x) => x.main && x.stop === this.stop && 'card' in x.do && x.on.on === 'after' && told(x.on.row)
      && !this.fired.has(x.id) && !this.seen.has(x.id) && !this.released.includes(x.id) && this.cond(x, flags, tank));
    if (!r || !('card' in r.do)) return null;
    this.fired.add(r.id);
    this.playedAt.set(r.id, t);
    this.last = t;
    this.holding = { row: r.id, card: r.do.card };
    return r;
  }

  /**
   * The jump: notices and radio lines still waiting here are about here (an arrival, a council, a place she has left), so they are not
   * carried into the next system; main beats and cards are. Returns the lines dropped, for the log (World.unheard).
   */
  dropLocal(): Row[] {
    const out: Row[] = [];
    this.queue = this.queue.filter((q) => {
      const r = this.all.get(q.id);
      if (!r || r.main || r.stop === '*' || !('notice' in r.do || 'radio' in r.do)) return true;
      this.fired.add(r.id);
      this.seen.add(r.id);
      out.push(r);
      return false;
    });
    return out;
  }

  /** Whether this stop has a main beat at all (played on an earlier visit or not). */
  hasMains(): boolean { return [...this.all.values()].some((r) => r.main && r.stop === this.stop); }

  /** This stop's arrival line (its `arrive` objective), before it has played: a delayed one is shown from the first moment. */
  arrivalLine(): { main?: string; quiet?: string } | undefined {
    for (const r of this.mine) if (r.stop === this.stop && r.on.on === 'arrive' && 'objective' in r.do && !this.played(r.id)) return r.do.objective;
    return undefined;
  }

  /** This stop's line for the way out (its `leave` objective), whether or not she is near the gate yet. */
  leaveLine(flags?: ReadonlySet<string>): string | undefined {
    for (const r of this.all.values()) if (r.stop === this.stop && r.on.on === 'leave' && 'objective' in r.do && r.do.objective.main && (!flags || this.cond(r, flags))) return r.do.objective.main;
    return undefined;
  }

  played(id: string): boolean { return this.playedAt.has(id) || this.seen.has(id); }
  /** When a row played this visit (undefined if it has not, or played on an earlier visit). */
  playedTime(id: string): number | undefined { return this.playedAt.get(id); }

  /** A radio row of this stop is waiting its turn: the story is still talking. */
  get talking(): boolean { return this.queue.some((q) => { const r = this.all.get(q.id); return !!r && 'radio' in r.do; }); }

  /** A row has triggered (it is queued or has played). */
  triggered(id: string): boolean { return this.fired.has(id); }
  /** A place's beat has played, triggered or been let go: the place is not needed any more. */
  placeSpent(place: string): boolean {
    for (const r of this.atPlace) if (r.on.on === 'place' && r.on.place === place && (this.seen.has(r.id) || this.fired.has(r.id) || this.released.includes(r.id))) return true;
    return false;
  }

  /** A row queued or handed to the floor (ping id `story_<row>` and the like) overtaken by its `until` flag: it goes unsaid. */
  outdated(id: string, flags: ReadonlySet<string>): boolean {
    const r = this.all.get(id) ?? this.all.get(id.slice(id.indexOf('_') + 1));
    if (!r) return false;
    if (r.until && flags.has(r.until)) return true;
    // a hull's hail ("come to me, nice and slow") once she is already beside it: the beat it leads to has happened (owner, 14 December 2026)
    return HAIL_DONE.get(r.id)?.(flags) ?? false;
  }

  /** A line said next: one a story place waits on, or a row that asks for it (`cue`). */
  private cued(id: string): boolean { return CUES.has(id) || !!this.all.get(id)?.cue; }

  private cond(r: Row, flags: ReadonlySet<string>, tank = 0): boolean {
    const c = r.if;
    if (!c) return true;
    return (c.has ?? []).every((f) => flags.has(f)) && !(c.not ?? []).some((f) => flags.has(f))
      && (!c.any || c.any.some((f) => flags.has(f))) && (!c.few || c.few.of.filter((f) => flags.has(f)).length < c.few.under)
      && (c.full === undefined || c.full === tank > 0.5);
  }

  private fires(r: Row, c: Ctx): boolean {
    const o = r.on;
    switch (o.on) {
      case 'arrive': return c.t - c.arrived >= (o.delay ?? 0);
      // (a line for a free moment waits for the radio to be quiet too: it is colour, and nothing waits on it)
      case 'free': return (c.lull ?? c.free) && c.t - c.arrived >= (o.after ?? 0);
      case 'settle': return c.free && c.slow;
      case 'tank': return c.tank >= o.share;
      case 'near': return c.dist(o.site) <= o.within;
      // (a row heard on an earlier visit counts from this arrival: a wreck or a closed game between the two would otherwise cut the chain for good)
      case 'after': { const at = this.playedAt.get(o.row) ?? (this.seen.has(o.row) ? c.arrived : undefined); return at !== undefined && c.t - at >= (o.delay ?? 0); }
      case 'flag': return c.flags.has(o.flag);
      case 'pursuit': return c.pursuit <= o.days;
      case 'leave': return c.dist('gate') <= leaveR(c.lane);
      case 'place': return !!c.placeDone?.(o.place);
    }
  }

  /** One step: what plays now, in order. The caller carries each out. */
  step(c: Ctx): Output[] {
    const out: Output[] = [];
    const play = (id: string, keep = true) => { this.playedAt.set(id, c.t); if (keep) this.seen.add(id); };
    // triggers
    for (const r of this.mine) {
      if (this.fired.has(r.id) || !this.fires(r, c) || !this.cond(r, c.flags, c.tank)) continue;
      this.fired.add(r.id);
      if (r.wall) out.push({ wall: r.wall });
      const d = r.do;
      // an arrival's notice is never queued: the world makes it the title card's line (World.playOutput), or it is told as she arrives
      if ('notice' in d && r.on.on === 'arrive' && !r.main) { play(r.id); if (!this.inside) out.push(d); continue; }
      // a card set off by the answer to the card before it (its flag, or the row it follows) is the same scene going on: it follows at once
      // (owner, 17 December 2026: the Aster's recording played two systems after Dov cut it free)
      const follow = 'card' in d && (r.on.on === 'flag' || r.on.on === 'after') && ((!!this.holding && c.cardDone(this.holding.card)) || c.t - this.answeredAt < 1.5);
      if ('objective' in d) { out.push({ objective: { ...d.objective, from: r.on.on } }); play(r.id); } else if ('wall' in d || 'pursuit' in d || 'chase' in d) { out.push(d); play(r.id); } else this.queue.push({ id: r.id, at: c.t, carried: false, ...(follow ? { follow: true } : {}) });
    }
    // flavour that waited too long
    this.queue = this.queue.filter((q) => {
      const s = this.all.get(q.id)?.stale;
      return s === undefined || c.t - q.at < s;
    });
    // the queue, one at a time
    if (this.holding) {
      if (!c.cardDone(this.holding.card)) return out;
      const done = this.holding.row;
      this.seen.add(done); this.holding = null; this.last = c.t; this.answeredAt = c.t;
      // the card that follows it may have been queued while this one waited on the desk: it is still the same scene (the Seam: Ada's seventh
      // memory, then Sam; 25 December 2026)
      for (const q of this.queue) { const r = this.all.get(q.id); if (r && 'card' in r.do && r.on.on === 'after' && r.on.row === done && (r.on.delay ?? 0) < 1.5) q.follow = true; }
    }
    // a line overtaken by what she did while it waited (a backstory the council's card now tells) is dropped; a main beat never is
    this.queue = this.queue.filter((q) => !this.outdated(q.id, c.flags));
    // a cue goes first, without the gap; a card she has just earned at a story place goes ahead of everything (she is there, waiting for it)
    const cue = this.queue.findIndex((q) => this.cued(q.id));
    if (cue > 0) this.queue.unshift(...this.queue.splice(cue, 1));
    // people answer a job as it ends, before the news (Anka's thanks came 47 s after her lifeboat was through, behind two lines about elsewhere;
    // 25 December 2026)
    const thanks = this.queue.findIndex((q) => !q.carried && answersJob(this.all.get(q.id)));
    if (thanks > 0) this.queue.unshift(...this.queue.splice(thanks, 1));
    const won = this.queue.findIndex((q) => { const r = this.all.get(q.id); return !!r && 'card' in r.do && (((r.on.on === 'place' || !!r.inPerson) && !q.carried) || !!q.follow); });
    if (won > 0) this.queue.unshift(...this.queue.splice(won, 1));
    // a row carried from the last system waits for a free moment: this stop's own rows go past it meanwhile (news of the last Sentinel kept
    // Kessel's and Yard Nine's arrival lines waiting two to three minutes behind a job; 25 December 2026)
    if (this.queue[0]?.carried && !c.free) { const own = this.queue.findIndex((q) => !q.carried); if (own > 0) this.queue.unshift(...this.queue.splice(own, 1)); }
    const head = this.queue[0];
    if (!head || (c.t - this.last < GAP && !this.cued(head.id) && won < 0)) return out;
    const row = this.all.get(head.id);
    if (!row) { this.queue.shift(); return out; }
    const quiet = c.busy !== 'transit' && (c.busy !== 'fight' || !!row.urgent);
    // a carried row waits for a free moment, as does any card
    // (an urgent row does not wait for a free moment in a fight, which may never end; out of one, it waits like the rest)
    // a card earned at a story place opens there, at once: the player has just done the thing, and is waiting for it
    const earned = 'card' in row.do && (((row.on.on === 'place' || !!row.inPerson) && !head.carried) || !!head.follow);
    if (!quiet || ((head.carried || 'card' in row.do) && !c.free && !earned && !(row.urgent && c.busy === 'fight'))) return out;
    this.queue.shift();
    // a card counts as played once it is answered, so a jump before then carries it
    const card = 'card' in row.do ? row.do.card : null;
    play(row.id, !card);
    this.last = c.t;
    if (card) this.holding = { row: row.id, card };
    // a line that answers the one before it (a radio row `after` a radio row, within SCENE_GAP) is a turn in a conversation: it is said
    // when that line has been read, not after the radio's gap, so a moot reads as a moot and not as four calls (23 November 2026)
    const prev = row.on.on === 'after' ? this.all.get(row.on.row) : undefined;
    const scene = 'radio' in row.do && !row.do.radio.live && row.on.on === 'after' && (row.on.delay ?? 0) <= SCENE_GAP && !!prev && 'radio' in prev.do;
    out.push('card' in row.do && row.urgent ? { ...row.do, urgent: true } : earned ? { ...row.do, now: true } : 'radio' in row.do ? { radio: { ...row.do.radio, ...(scene ? { scene: true, lead: prev!.id } : {}), ...(this.cued(row.id) ? { cue: row.cue ?? true } : {}), ...(row.main ? { main: true } : {}), ...(row.big ? { big: true } : {}), ...(answersJob(row) ? { answer: true } : {}), row: row.id } } : 'notice' in row.do && row.on.on === 'near' && !row.urgent ? { notice: { ...row.do.notice, near: true } } : row.do);
    return out;
  }
}
