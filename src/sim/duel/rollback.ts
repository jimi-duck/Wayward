import { MAX_PILOTS, type BattleMode, type DuelShipId } from '../../content/duel';
import { DuelWorld, type DuelControls, type DuelState } from './world';

// ── rollback: up to six devices, one duel (docs/DUEL.md "Online") ──
// Each device runs the whole duel. Only controls cross the wire, one small number per seat per step, through the
// room (worker/duel.ts), which passes them to everyone in the same order. A device never waits for the others'
// controls: it guesses them (the last ones it heard), steps on, and when the real ones arrive and differ it goes back
// to the last state everyone agrees on and plays the steps again with the truth. Its own ship answers at once (after
// a two-step input delay, ~33 ms, which hides most small rewinds); other ships may jump a little on a rewind.
//
// Who is in the duel is part of the same stream, so every device agrees on the step it changes:
// - leaving: a seat's controls carry the QUIT bit at one step (sent by the leaver, or by the room on its behalf when
//   a device goes silent), and from the next step the seat is empty;
// - joining: the room names the step (`join`), later than any controls it has passed on, so no device can have
//   settled it yet; the newcomer is handed a confirmed state and the controls since (`handover`) by a device in it.
//
// Every second each device sends a hash of a step all have confirmed; a mismatch is a desync, said out loud.
// Controls are packed to whole numbers before *any* device uses them, so every sim sees the same values.

/** One step's controls as a whole number: turn (8 bits), thrust (8), then roll, break, fire, torpedo, roll side (2), quit;
 *  above those a Duel's pick (4 bits: the ship on show, `pickCode`) and its lock (`ready`, 1 bit). */
export function packControls(c: DuelControls): number {
  const turn = Math.round(Math.max(-1, Math.min(1, c.turn)) * 127) + 127;
  const thrust = Math.round(Math.max(0, Math.min(1, c.thrust)) * 255);
  const bits = (c.roll ? 1 : 0) | (c.brk ? 2 : 0) | (c.fire ? 4 : 0) | (c.torpedo ? 8 : 0) | ((c.rollDir + 1) << 4) | (c.boost ? 64 : 0);
  const pick = Math.max(0, Math.min(15, Math.round(c.pick ?? 0)));
  return turn | (thrust << 8) | (bits << 16) | (pick << 24) | (c.ready ? 1 << 28 : 0);
}

export function unpackControls(n: number): DuelControls {
  const bits = (n >>> 16) & 0xff;
  return {
    turn: ((n & 0xff) - 127) / 127,
    thrust: ((n >>> 8) & 0xff) / 255,
    roll: (bits & 1) !== 0, brk: (bits & 2) !== 0, fire: (bits & 4) !== 0, torpedo: (bits & 8) !== 0,
    rollDir: ((((bits >>> 4) & 3) - 1) as -1 | 0 | 1), boost: (bits & 64) !== 0,
    pick: (n >>> 24) & 15, ready: ((n >>> 28) & 1) !== 0,
  };
}

/** Idle controls, packed: turn 0, thrust 0, roll side 0. */
export const IDLE_IN = 0x7f | (1 << 20);
/** The seat leaves at this step. */
export const QUIT = 1 << 23;
/** One-shot presses: a guess repeats what is held, never a press. */
const PRESSES = (1 | 2 | 8) << 16;

/** What the rollback plays: a world stepped by every seat's controls, copied, put back and hashed. A Duel's by default
 *  (DuelWorld); the Race's rooms play their own (sim/race/room.ts) through the same netcode. */
export interface NetWorld<S = unknown, E = unknown> {
  state: S;
  events: E[];
  /** Whether a pilot sits in this seat (its controls are used). */
  seated(seat: number): boolean;
  join(seat: number, ship: DuelShipId): void;
  leave(seat: number): void;
  step(inputs: ReadonlyArray<DuelControls | null>): void;
  snapshot(): S;
  restore(s: S): void;
  checksum(): string;
}
type StateOf<W> = W extends NetWorld<infer S, unknown> ? S : never;
type EventOf<W> = W extends NetWorld<unknown, infer E> ? E : never;

/** What a device sends the others. `s` is the sender's seat; `f` is the step the first of `i` is for. */
export type NetMsg =
  | { t: 'in'; s: number; f: number; i: number[]; ack: number[]; fr: number; adv: number[]; room?: boolean }
  | { t: 'sum'; s: number; f: number; h: string }
  | { t: 'join'; seat: number; ship: DuelShipId; f: number };

export interface RollbackOptions<W extends NetWorld = DuelWorld> {
  /** Steps between pressing and the ship answering, on every device. */
  delay?: number;
  /** How far ahead of the last step everyone agrees on a device may run before it waits. */
  maxAhead?: number;
  /** Steps between desync checks. */
  sumEvery?: number;
  /** Bots keep each side at this many ships (sim/duel/world.ts topUp); 0: none. */
  fill?: number;
  /** Points that win a battle. */
  goal?: number;
  /** Gate War or a Duel. */
  mode?: BattleMode;
  /** Another world than a Duel's: new from the seed and the seats, or (with `state`) from a hand-over. */
  world?: (seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: StateOf<W>) => W;
}

/** Everything a newcomer needs to step in: a confirmed state and every control known since. */
interface Handover<S = DuelState> {
  seed: number;
  frame: number;
  state: S;
  ins: Array<[number, Array<[number, number]>]>;
  known: number[];
  joins: Array<[number, { seat: number; ship: DuelShipId }]>;
  quits: number[];
}

const NEVER = -1;

export class Rollback<W extends NetWorld = DuelWorld> {
  readonly world: W;
  readonly me: number;
  readonly delay: number;
  readonly maxAhead: number;
  readonly sumEvery: number;
  readonly seed: number;
  /** Controls by seat and step. */
  private readonly ins: Array<Map<number, number>> = [];
  /** Each seat's controls are known up to (not including) this step; Infinity for a seat not in the duel. */
  private readonly known: number[] = [];
  /** The step each seat leaves at (Infinity while in). */
  private readonly quits: number[] = [];
  /** Joins by the step they happen at. */
  private readonly joins = new Map<number, { seat: number; ship: DuelShipId }>();
  /** Guesses used at each step not yet confirmed, by seat. */
  private readonly used = new Map<number, number[]>();
  /** The state with f steps done, for every f not yet confirmed. */
  private readonly snaps = new Map<number, StateOf<W>>();
  /** Steps done on this device. */
  frame = 0;
  /** Every step before this has every seat's real controls. */
  confirmed = 0;
  /** What each other device has acknowledged of my controls, and its step count and advantage as last heard. */
  private readonly acks: number[] = [];
  private readonly theirFrame: number[] = [];
  private readonly theirAdv: number[] = [];
  private readonly mySums = new Map<number, string>();
  private readonly theirSums = new Map<number, string[]>();
  /** Set on a desync: the step where the hashes first differed. */
  desync: number | null = null;
  /** Rewinds done and the deepest, for the HUD and the tests. */
  rewinds = 0;
  deepest = 0;
  /** Events from steps done for the first time (a replayed step's events are not shown twice). */
  events: Array<EventOf<W>> = [];
  /** Sends one message to every other device (through the room). */
  send: (m: NetMsg) => void;

  /**
   * A duel that starts now with these seats filled (`ships[seat]`, null for empty), or one taken over from a device
   * already in it (`handover`, from that device's `handover()`).
   */
  constructor(seed: number, ships: ReadonlyArray<DuelShipId | null>, me: number, send: (m: NetMsg) => void, o: RollbackOptions<W> = {}, handover?: string) {
    this.me = me;
    this.send = send;
    this.delay = o.delay ?? 2;
    this.maxAhead = o.maxAhead ?? 12;
    this.sumEvery = o.sumEvery ?? 60;
    for (let s = 0; s < MAX_PILOTS; s++) {
      this.ins.push(new Map());
      this.acks.push(0); this.theirFrame.push(0); this.theirAdv.push(0);
      this.known.push(Infinity); this.quits.push(Infinity);
    }
    if (handover) {
      const h = decode(handover) as Handover<StateOf<W>>;
      this.seed = h.seed;
      this.world = o.world ? o.world(h.seed, [], h.state) : (new DuelWorld(h.seed, [], h.state as DuelState) as unknown as W);
      this.frame = this.confirmed = h.frame;
      for (const [s, rows] of h.ins) for (const [f, v] of rows) this.ins[s]!.set(f, v);
      h.known.forEach((k, s) => { this.known[s] = k === NEVER ? Infinity : k; this.theirFrame[s] = h.frame; });
      h.quits.forEach((q, s) => { this.quits[s] = q === NEVER ? Infinity : q; });
      for (const [f, j] of h.joins) this.joins.set(f, j);
      // my own controls start at my join step
      for (const [f, j] of this.joins) if (j.seat === me) {
        this.ins[me]!.clear();
        for (let k = 0; k < this.delay; k++) this.ins[me]!.set(f + k, IDLE_IN);
        this.known[me] = f + this.delay;
      }
      this.snaps.set(this.frame, this.world.snapshot() as StateOf<W>);
      return;
    }
    this.seed = seed;
    this.world = o.world ? o.world(seed, ships) : (new DuelWorld(seed, ships, undefined, o.fill ?? 0, o.goal, o.mode ?? 'war') as unknown as W);
    ships.forEach((s, seat) => {
      if (!s) return;
      this.known[seat] = this.delay;
      // the first `delay` steps have no one's controls: every device fills them idle
      for (let f = 0; f < this.delay; f++) this.ins[seat]!.set(f, IDLE_IN);
    });
    this.snaps.set(0, this.world.snapshot() as StateOf<W>);
  }

  /** The other seats in the duel (joined or joining, and not gone). */
  private get others(): number[] {
    const out: number[] = [];
    for (let s = 0; s < MAX_PILOTS; s++) if (s !== this.me && this.known[s] !== Infinity) out.push(s);
    return out;
  }

  /** How many other pilots this device is playing with now. */
  get company(): number { return this.others.length; }

  /** How far this device runs ahead of the others (as last heard from each: the trip there and back cancels out). */
  get advantage(): number {
    let a = 0;
    for (const s of this.others) a = Math.max(a, (this.frame - this.theirFrame[s]!) - this.theirAdv[s]!);
    return a;
  }

  /**
   * True when this device should sit out one step so the clocks meet: it is further ahead of another device than
   * that device is of it. Called by the loop now and then (not every step), so the pause is never felt.
   */
  get shouldWait(): boolean { return this.advantage > 2; }

  /** True while this device has run as far ahead of the others' controls as it may: it waits for them. */
  get stalled(): boolean { return this.frame - this.confirmed >= this.maxAhead; }

  /** One step of this device's clock with this player's controls. False when it must wait: try again next step. */
  tick(local: DuelControls, quit = false): boolean {
    if (this.stalled) { this.flush(); return false; }
    this.press(this.frame + this.delay, packControls(local) | (quit ? QUIT : 0));
    this.flush();
    this.stepOnce(true);
    this.settle();
    return true;
  }

  /** Records this player's controls for a step (once; the first word stands). */
  private press(at: number, v: number): void {
    const mine = this.ins[this.me]!;
    if (this.known[this.me] === Infinity || mine.has(at) || at < this.known[this.me]!) return;
    // a step skipped (this device sat out) is filled with what was held
    for (let f = this.known[this.me]!; f < at; f++) mine.set(f, (mine.get(f - 1) ?? IDLE_IN) & ~PRESSES);
    mine.set(at, v);
    this.known[this.me] = at + 1;
    if (v & QUIT) this.quits[this.me] = at;
  }

  /** Sends every control of mine some other device has not acknowledged (a lost or late message costs nothing). */
  flush(): void {
    const mine = this.ins[this.me]!, others = this.others;
    let from = Infinity;
    for (const s of others) from = Math.min(from, this.acks[s]!);
    let lo = Infinity;
    for (const f of mine.keys()) lo = Math.min(lo, f);
    if (lo === Infinity) lo = 0;
    from = from === Infinity ? Math.max(lo, (this.known[this.me] === Infinity ? 0 : this.known[this.me]!) - 1) : Math.max(lo, from);
    const i: number[] = [];
    for (let f = from; mine.has(f) && i.length < 120; f++) i.push(mine.get(f)!);
    const ack: number[] = [], adv: number[] = [];
    for (let s = 0; s < MAX_PILOTS; s++) {
      ack.push(this.known[s] === Infinity ? NEVER : this.known[s]!);
      adv.push(s === this.me || this.known[s] === Infinity ? 0 : this.frame - this.theirFrame[s]!);
    }
    this.send({ t: 'in', s: this.me, f: from, i, ack, fr: this.frame, adv });
    // mine every device has will not be asked for again
    for (const f of mine.keys()) if (f < from - 1 && f < this.confirmed - 1) mine.delete(f);
  }

  /** A message from another device (or the room). */
  receive(m: NetMsg): void {
    if (m.t === 'sum') {
      const list = this.theirSums.get(m.f) ?? [];
      list.push(m.h);
      this.theirSums.set(m.f, list);
      this.compareSums();
      return;
    }
    if (m.t === 'join') { this.addJoin(m.seat, m.ship, m.f); return; }
    const s = m.s;
    if (s === this.me || s < 0 || s >= MAX_PILOTS) return;
    if (!m.room) {
      const a = m.ack[this.me];
      if (a !== undefined && a !== NEVER) this.acks[s] = Math.max(this.acks[s]!, a);
      this.theirFrame[s] = Math.max(this.theirFrame[s]!, m.fr);
      this.theirAdv[s] = m.adv[this.me] ?? 0;
    }
    if (this.known[s] === Infinity) return; // not in the duel (yet), or gone
    let firstWrong = Infinity;
    const box = this.ins[s]!;
    for (let k = 0; k < m.i.length; k++) {
      const f = m.f + k;
      if (f < this.known[s]!) continue;
      if (f > this.known[s]!) break;
      const v = m.i[k]!;
      box.set(f, v);
      this.known[s] = f + 1;
      const guess = this.used.get(f)?.[s];
      if (guess !== undefined && guess !== v && f < firstWrong) firstWrong = f;
      if (v & QUIT) {
        this.quits[s] = f; this.known[s] = Infinity;
        // stepped past it with a guess: the seat must leave there
        if (f < this.frame && f < firstWrong) firstWrong = f;
        break;
      }
    }
    if (firstWrong < this.frame) this.rewind(firstWrong);
    this.settle();
  }

  /** The room names the step a newcomer joins at; every device adds them there. */
  private addJoin(seat: number, ship: DuelShipId, f: number): void {
    if (seat === this.me) return;
    this.joins.set(f, { seat, ship });
    this.ins[seat]!.clear();
    this.known[seat] = f;
    this.quits[seat] = Infinity;
    this.acks[seat] = 0; this.theirFrame[seat] = f; this.theirAdv[seat] = 0;
    if (f < this.frame) this.rewind(f);
  }

  /** For a device already in: what a newcomer needs, from this device's confirmed step. */
  handover(): string {
    const c = this.confirmed;
    const state = this.snaps.get(c) ?? (this.world.snapshot() as StateOf<W>);
    const ins: Array<[number, Array<[number, number]>]> = [];
    this.ins.forEach((m, s) => { const rows = [...m].filter(([f]) => f >= c - 1); if (rows.length) ins.push([s, rows]); });
    const known = this.known.map((k) => (k === Infinity ? NEVER : k));
    // a seat that leaves after the confirmed step is still in for the steps between: its controls up to the quit
    this.quits.forEach((q, s) => { if (q !== Infinity && q >= c) known[s] = q + 1; });
    const h: Handover<StateOf<W>> = {
      seed: this.seed, frame: c, state, ins, known,
      joins: [...this.joins].filter(([f]) => f >= c),
      quits: this.quits.map((q) => (q === Infinity || q < c ? NEVER : q)),
    };
    return encode(h);
  }

  /** A newcomer far behind catches up at once: as many steps as it may take with what it knows. */
  catchUp(budget = 900): void {
    let n = 0;
    while (n++ < budget && !this.stalled && this.frame + this.delay < this.leadFrame()) {
      // controls this device never pressed (it was not here yet, or catching up): idle
      this.press(this.frame + this.delay, IDLE_IN);
      this.stepOnce(true);
      this.settle();
    }
    this.flush();
  }

  /** The furthest step any other device has reached, as far as this one knows. */
  private leadFrame(): number {
    let lead = 0;
    for (const s of this.others) lead = Math.max(lead, this.known[s]!, this.theirFrame[s]!);
    return lead;
  }

  /** Back to the state before step `f`, and every step since again with what is known now. */
  private rewind(f: number): void {
    const snap = this.snaps.get(f);
    if (!snap) throw new Error(`rollback: no snapshot for step ${f}`);
    const to = this.frame;
    this.world.restore(snap);
    this.frame = f;
    this.rewinds++;
    this.deepest = Math.max(this.deepest, to - f);
    while (this.frame < to) this.stepOnce(false);
  }

  /** The controls a seat used at step f: the real ones, or a guess (whatever it last held). */
  private controlsAt(s: number, f: number, guesses: number[]): number | null {
    if (f > this.quits[s]!) return null;
    const v = this.ins[s]!.get(f);
    if (v !== undefined) return v;
    if (this.known[s] === Infinity) return null;
    const last = this.ins[s]!.get(this.known[s]! - 1) ?? IDLE_IN;
    const g = last & ~PRESSES & ~QUIT;
    guesses[s] = g;
    return g;
  }

  private stepOnce(fresh: boolean): void {
    const f = this.frame, w = this.world;
    const j = this.joins.get(f);
    if (j) w.join(j.seat, j.ship);
    const guesses: number[] = [];
    const inputs: Array<DuelControls | null> = [];
    for (let s = 0; s < MAX_PILOTS; s++) {
      const v = w.seated(s) ? this.controlsAt(s, f, guesses) : null;
      if (v !== null && v & QUIT) { w.leave(s); inputs.push(null); continue; }
      inputs.push(v === null ? null : unpackControls(v));
    }
    if (guesses.length) this.used.set(f, guesses); else this.used.delete(f);
    w.step(inputs);
    if (fresh) this.events.push(...(w.events as Array<EventOf<W>>));
    w.events.length = 0;
    this.frame = f + 1;
    this.snaps.set(this.frame, w.snapshot() as StateOf<W>);
  }

  /** Moves the confirmed line up to what everyone knows, drops what is no longer needed, and checks hashes. */
  private settle(): void {
    let top = this.frame;
    for (const s of this.others) top = Math.min(top, this.known[s]!);
    while (this.confirmed < top) {
      const f = this.confirmed;
      // its guesses matched what came (or were replayed away)
      this.used.delete(f);
      this.snaps.delete(f);
      for (const s of this.others) this.ins[s]!.delete(f - 2);
      this.confirmed = f + 1;
      if (this.confirmed % this.sumEvery === 0) {
        const st = this.snaps.get(this.confirmed);
        if (st) {
          const h = hashOf(this.world, st);
          this.mySums.set(this.confirmed, h);
          this.send({ t: 'sum', s: this.me, f: this.confirmed, h });
        }
      }
    }
    this.compareSums();
  }

  private compareSums(): void {
    for (const [f, list] of this.theirSums) {
      const mine = this.mySums.get(f);
      if (mine === undefined) { if (f < this.confirmed - 600) this.theirSums.delete(f); continue; }
      for (const h of list) if (h !== mine && this.desync === null) this.desync = f;
      this.theirSums.delete(f);
    }
    for (const f of this.mySums.keys()) if (f < this.confirmed - 600) this.mySums.delete(f);
  }
}

/** The hash of a stored state (the world's own checksum, without disturbing the state being played). */
function hashOf<S>(w: NetWorld<S>, s: S): string {
  const live = w.state;
  w.state = s;
  const h = w.checksum();
  w.state = live;
  return h;
}

// JSON keeps every finite double exactly, but not -0, NaN or the infinities: these travel as tagged strings.
export function encode(v: unknown): string {
  return JSON.stringify(v, (_k, x: unknown) => {
    if (typeof x !== 'number') return x;
    if (Object.is(x, -0)) return '~-0';
    if (!Number.isFinite(x)) return `~${x}`;
    return x;
  });
}

export function decode(s: string): unknown {
  return JSON.parse(s, (_k, x: unknown) => (typeof x === 'string' && x.startsWith('~') ? Number(x.slice(1)) : x));
}
