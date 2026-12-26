import { DUEL_SHIPS, pickCode, pickedShip, type DuelShipId } from '../../content/duel';
import { ROOM, TRACKS, trackDef, type TrackId } from '../../content/race';
import { BitsHash } from '../../core/fingerprint';
import type { NetWorld } from '../duel/rollback';
import type { DuelControls } from '../duel/world';
import { Rng } from '../rng';
import type { RaceControls } from './drive';
import { buildTrack, type Track } from './track';
import { newRace, RaceWorld, type Entry, type RaceEvent, type RaceState } from './world';

// ── an online race room: two pilots, race after race (docs/RACE.md "Online") ──
// What the Duel's rollback plays for an online Race (sim/duel/rollback.ts). The pilots meet in the lobby: each shows a
// ship (it travels in their controls, like a Duel's pick) and says when they're ready; the first pilot in (the host)
// picks the track and the bots. When everyone in the lobby is ready, or `ROOM.wait` after the first one is, the race
// starts. A pilot who arrives during a race watches it and races the next; one who leaves hands their ship to a bot.
// After the finish the room comes back to the lobby with the next track, the results and the score between the pilots.
// The seats are the room's (0 and 1); in a race a pilot's ship is the racer of the same number, the bots come after.

export type RoomPhase = 'lobby' | 'race';

export interface RoomSeat {
  ship: DuelShipId;
  ready: boolean;
  /** In the race being run (a pilot who came in during it watches). */
  racing: boolean;
  /** Races this pilot finished ahead of the other pilot. */
  won: number;
}

export interface RoomResult { seat: number; ship: DuelShipId; bot: boolean; place: number; time: number; best: number }

export interface RoomState {
  tick: number;
  phase: RoomPhase;
  seats: Array<RoomSeat | null>;
  track: TrackId;
  bots: number;
  /** In the lobby: seconds before the race starts anyway (-1: nobody ready). In a race: -1 until it ends, then the
   *  seconds left showing the finish. */
  t: number;
  race: RaceState | null;
  /** The last race's order, for the lobby. */
  last: { track: TrackId; rows: RoomResult[] } | null;
  races: number;
  rng: number;
}

export type RoomEvent = RaceEvent | { type: 'join' | 'leave'; p: number } | { type: 'start' } | { type: 'lobby' };

/** Seats in a room (a two-seat Duel room, worker/duel.ts). */
export const ROOM_SEATS = 2;

// ── the lobby's controls ──
// In the lobby a seat's controls carry its ship (`pick`, never 0 there) and `ready`; the host's also carry the track
// (turn, as 1 + its index over 127) and the bots (thrust, as 1 + the number over 255), 0 for "no change". Race
// controls carry no pick, so the steps either side of a race never read one as the other.

/** A seat's lobby controls (the host adds a track and bots it wants; leave them out to keep the room's). */
export function lobbyControls(ship: DuelShipId, ready: boolean, track?: TrackId, bots?: number): DuelControls {
  const k = track ? TRACKS.findIndex((x) => x.id === track) + 1 : 0;
  const b = bots !== undefined && (ROOM.bots as readonly number[]).includes(bots) ? bots + 1 : 0;
  return { turn: k / 127, thrust: b / 255, roll: false, brk: false, fire: false, torpedo: false, rollDir: 0, boost: false, pick: pickCode(ship), ready };
}

/** A pilot's race controls on the wire: drift on the guns, the item on the torpedo, held back on the brake. */
export function raceToDuel(c: RaceControls): DuelControls {
  return { turn: c.turn, thrust: c.thrust, roll: false, brk: !!c.back, fire: c.drift, torpedo: c.item, rollDir: 0, boost: c.boost };
}
function duelToRace(c: DuelControls): RaceControls {
  return { turn: c.turn, thrust: c.thrust, drift: c.fire, boost: !!c.boost, item: c.torpedo, back: c.brk };
}

const tracks = new Map<TrackId, Track>();
/** Tracks are the same on every build (tests/race.test.ts): one each, kept. */
export function trackOf(id: TrackId): Track {
  let t = tracks.get(id);
  if (!t) { t = buildTrack(trackDef(id)); tracks.set(id, t); }
  return t;
}

export class RaceRoom implements NetWorld<RoomState, RoomEvent> {
  private st: RoomState;
  /** The race being run, over `st.race`. */
  private world: RaceWorld | null = null;
  events: RoomEvent[] = [];

  /** A room from its first seats (`ships[seat]`, null for empty) and the host's track and bots, or (with `state`) one
   *  handed over from a device already in it. */
  constructor(seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: RoomState, o: { track?: TrackId; bots?: number } = {}) {
    this.st = state ?? {
      tick: 0, phase: 'lobby', seats: Array.from({ length: ROOM_SEATS }, () => null),
      track: o.track ?? TRACKS[0]!.id, bots: o.bots ?? ROOM.botsAtFirst, t: -1, race: null, last: null, races: 0, rng: seed >>> 0,
    };
    if (!state) ships.forEach((s, i) => { if (s && i < ROOM_SEATS) this.join(i, s); });
    this.events.length = 0;
    this.bind();
  }

  get state(): RoomState { return this.st; }
  /** Setting the state (a rewind, or the rollback hashing a stored one) points the race at the new state's. */
  set state(s: RoomState) { this.st = s; this.bind(); }

  /** The race being run, if any (the view draws it). */
  get race(): RaceWorld | null { return this.world; }

  /** The host: the first seat with a pilot in it. */
  get host(): number { return this.st.seats.findIndex(Boolean); }

  private bind(): void {
    const r = this.st.race;
    this.world = r ? new RaceWorld(r.track, [], 0, r, trackOf(r.track)) : null;
  }

  seated(seat: number): boolean { return !!this.st.seats[seat]; }

  join(seat: number, ship: DuelShipId): void {
    if (seat < 0 || seat >= ROOM_SEATS) return;
    this.st.seats[seat] = { ship, ready: false, racing: false, won: 0 };
    this.events.push({ type: 'join', p: seat });
  }

  leave(seat: number): void {
    if (!this.st.seats[seat]) return;
    const r = this.st.race?.racers[seat];
    // their ship races on with a bot at the stick
    if (r && r.finish < 0) { r.bot = true; r.skill = ROOM.takeover; }
    this.st.seats[seat] = null;
    this.events.push({ type: 'leave', p: seat });
  }

  snapshot(): RoomState { return structuredClone(this.st); }
  restore(s: RoomState): void { this.state = structuredClone(s); }

  step(inputs: ReadonlyArray<DuelControls | null>): void {
    const st = this.st;
    st.tick++;
    if (st.phase === 'lobby') this.lobby(inputs);
    else this.racing(inputs);
  }

  private lobby(inputs: ReadonlyArray<DuelControls | null>): void {
    const st = this.st, host = this.host;
    st.seats.forEach((s, i) => {
      const c = inputs[i];
      if (!s || !c || !c.pick) return;
      const ship = pickedShip(c.pick);
      if (ship && !s.ready) s.ship = ship;
      s.ready = !!c.ready;
      if (i === host && !s.ready) {
        const k = Math.round(c.turn * 127), b = Math.round(c.thrust * 255) - 1;
        if (k >= 1 && k <= TRACKS.length) st.track = TRACKS[k - 1]!.id;
        if ((ROOM.bots as readonly number[]).includes(b)) st.bots = b;
      }
    });
    const seated = st.seats.filter((s): s is RoomSeat => !!s);
    const ready = seated.filter((s) => s.ready).length;
    if (!seated.length || !ready) { st.t = -1; return; }
    if (ready === seated.length) { this.start(); return; }
    if (st.t < 0) st.t = ROOM.wait;
    st.t -= 1 / 60;
    if (st.t <= 0) this.start();
  }

  /** The lights: every pilot in the lobby on the grid, then the bots in ships drawn for this race. */
  private start(): void {
    const st = this.st, rng = new Rng();
    rng.state = st.rng;
    const entries: Array<Entry | null> = st.seats.map((s) => (s ? { ship: s.ship, bot: false } : null));
    const others = DUEL_SHIPS.map((x) => x.id).filter((id) => !st.seats.some((s) => s?.ship === id));
    for (let k = 0; k < st.bots && others.length; k++) entries.push({ ship: others.splice(Math.floor(rng.next() * others.length), 1)[0]!, bot: true });
    const seed = Math.floor(rng.next() * 0x7fffffff);
    st.rng = rng.state;
    st.race = newRace(st.track, entries, seed, trackOf(st.track));
    for (const s of st.seats) if (s) { s.racing = true; s.ready = false; }
    st.phase = 'race';
    st.t = -1;
    st.races++;
    this.bind();
    this.events.push({ type: 'start' });
  }

  private racing(inputs: ReadonlyArray<DuelControls | null>): void {
    const st = this.st, w = this.world!;
    // a pilot who came in during the race only watches it
    const ins = w.state.racers.map((r, i) => {
      const c = i < ROOM_SEATS && st.seats[i]?.racing ? inputs[i] : null;
      return r && c && !c.pick ? duelToRace(c) : null;
    });
    w.step(ins);
    this.events.push(...w.events);
    w.events.length = 0;
    if (w.state.phase !== 'done') return;
    if (st.t < 0) st.t = ROOM.after;
    st.t -= 1 / 60;
    if (st.t <= 0) this.toLobby();
  }

  /** Back to the lobby: the order kept for the card, a race won for the pilot who beat the other, the next track. */
  private toLobby(): void {
    const st = this.st, race = st.race!;
    st.last = {
      track: race.track,
      rows: race.order.map((i) => {
        const r = race.racers[i]!;
        return { seat: i, ship: r.ship, bot: r.bot, place: r.place, time: r.finish, best: r.best };
      }),
    };
    const pilots = st.seats.flatMap((s, i) => (s?.racing && race.racers[i] && !race.racers[i]!.bot ? [i] : []));
    if (pilots.length === 2) {
      const [a, b] = pilots as [number, number];
      st.seats[race.racers[a]!.place < race.racers[b]!.place ? a : b]!.won++;
    }
    const k = TRACKS.findIndex((x) => x.id === st.track);
    st.track = TRACKS[(k + 1) % TRACKS.length]!.id;
    st.race = null;
    st.phase = 'lobby';
    st.t = -1;
    for (const s of st.seats) if (s) { s.racing = false; s.ready = false; }
    this.bind();
    this.events.push({ type: 'lobby' });
  }

  /** The state's exact bits, hashed: the lobby's, then the race's. */
  checksum(): string {
    const st = this.st, h = new BitsHash();
    h.add(st.tick).add(+(st.phase === 'race')).add(TRACKS.findIndex((x) => x.id === st.track)).add(st.bots).add(st.t).add(st.races).add(st.rng);
    for (const s of st.seats) {
      if (!s) { h.add(-1); continue; }
      h.add(pickCode(s.ship)).add(+s.ready).add(+s.racing).add(s.won);
    }
    return h.hex + (this.world ? this.world.checksum() : '');
  }
}
