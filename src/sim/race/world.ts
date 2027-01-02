import { duelShip, type DuelShipId } from '../../content/duel';
import { BLAST, BOOST, BOT, BUMP, CLASSES, FENCE, FLARE, FREIGHT, ITEM, RACE, RACE_SHIPS, RAIL, WELL, rivalDef, trackDef, type ClassId, type ItemId, type RaceStats, type RivalId, type StyleId, type TrackId } from '../../content/race';
import { datan2, dcos, dhypot, dsin } from '../../core/dmath';
import { BitsHash } from '../../core/fingerprint';
import { Rng } from '../rng';
import { newShip } from '../ship';
import { raceBot } from './bot';
import { capOf, drive, IDLE_RACE, stage, type Drive, type RaceControls } from './drive';
import { hit, items, newItemState, type ItemHost, type ItemState } from './items';
import { blastNow, buildTrack, fenceSide, flareAt, freighterAt, gap, headingAt, mirrorDef, moverAt, nearest, place, warpAt, within, type Track } from './track';

// ── a race ─────────────────────────────────────────────────────────────────
// Up to six ships on one track (docs/RACE.md): the pilots' seats first, then bots. The lights, then three laps; the
// rings round the lap make sure a lap is flown, and a racer's place is how far round it is. The lane's edges are rails:
// a brush costs some speed and turns the ship back in. Should a ship ever end up off the lane, dust holds it back and
// a marshal drone tows it back to the line. Nobody dies. The state is plain data and every step
// is the same on every device (dmath, one seeded Rng), so bots, pilots and an online race all play it alike.

export const RACE_STEP = 1 / 60;

export interface Racer extends Drive {
  ship: DuelShipId;
  /** A bot drives it (a pilot's ship is driven by a bot too once it has finished). */
  bot: boolean;
  skill: number;
  /** The rival flying it ('' none) and how they race (content/race.ts STYLES). */
  rival: RivalId | '';
  style: StyleId;
  /** The nearest sample (a search hint), distance from the line along the lap, across the lane (right +). */
  i: number;
  along: number;
  lat: number;
  /** How far round the race in all: laps and the lap so far; starts below zero, behind the line. */
  dist: number;
  /** The lap being flown (0: not over the line yet), the next ring to fly through, when this lap began. */
  lap: number;
  ring: number;
  lapAt: number;
  laps: number[];
  best: number;
  /** Seconds before a rail can cost speed again (RAIL.again): a long scrape costs once. */
  scrape: number;
  /** Seconds off the lane in a row; a tow in progress (seconds left), from where, to which sample. */
  off: number;
  tow: number;
  towX: number; towZ: number; towH: number; towI: number;
  /** In someone's slipstream this step, and riding a flare across the lane (FlareDef). */
  slip: boolean;
  ride: boolean;
  /** When thrust went down during the lights (seconds before the go; -1: not held). */
  pressAt: number;
  /** The race clock at the finish (-1: still racing), and the place now (1 first). */
  finish: number;
  place: number;
  /** The item in hand ('' none), the roll before it is ready, seconds held ready, the use control last step. */
  item: ItemId | '';
  roll: number;
  itemT: number;
  itemHeld: boolean;
  /** Seconds left of a shield, of a tow line's pull, and whose ship it is hooked to. */
  shield: number;
  tether: number;
  tetherTo: number;
  /** Uses left of the item in hand (a boost cell comes in threes at the back), and seconds left of Overdrive. */
  uses: number;
  over: number;
}

export type RacePhase = 'count' | 'race' | 'done';

export interface RaceState {
  tick: number;
  track: TrackId;
  phase: RacePhase;
  /** The lights: seconds to the go. */
  t: number;
  /** Seconds since the go. */
  clock: number;
  racers: Array<Racer | null>;
  /** Seats by place, first first. */
  order: number[];
  /** The race clock when the first racer finished (-1: nobody yet). */
  first: number;
  /** Whether the leader has started the last lap (said once). */
  final: boolean;
  rng: number;
  items: ItemState;
  /** The class: every ship's top speed and pickup times `speed`. */
  cls: ClassId;
  speed: number;
  /** The cup rival's seat and the pilot it hunts (its seekers go for them): -1 for none. */
  rival: number;
  hunt: number;
  /** A time trial: alone, no pods (sim/race/ghost.ts). */
  trial: boolean;
}

export type RaceEvent =
  | { type: 'go' }
  | { type: 'startBoost' | 'stall'; p: number }
  | { type: 'lap'; p: number; lap: number; time: number; best: boolean }
  | { type: 'final'; p: number }
  | { type: 'finish'; p: number; place: number; time: number }
  | { type: 'done' }
  | { type: 'pass'; p: number; place: number }
  | { type: 'tow'; p: number; x: number; z: number }
  | { type: 'bump'; p: number; q: number; x: number; z: number; hard: number }
  | { type: 'rock'; p: number; x: number; z: number; hard: number }
  | { type: 'rail'; p: number; x: number; z: number; hard: number }
  | { type: 'strip'; p: number }
  | { type: 'mini'; p: number; stage: number }
  | { type: 'crate'; p: number; x: number; z: number }
  | { type: 'item'; p: number; item: ItemId }
  | { type: 'use'; p: number; item: ItemId; x: number; z: number }
  | { type: 'hit'; p: number; by: number; item: ItemId | 'fence' | 'door' | 'freighter' | 'blast'; x: number; z: number }
  | { type: 'blast'; k: number; x: number; z: number }
  | { type: 'warp'; p: number; x0: number; z0: number; x1: number; z1: number }
  | { type: 'blocked'; p: number; x: number; z: number }
  | { type: 'guard'; p: number; x: number; z: number }
  | { type: 'lock'; p: number; by: number }
  | { type: 'bounce'; x: number; z: number }
  | { type: 'fizzle'; x: number; z: number }
  | { type: 'skip'; p: number; x0: number; z0: number; x1: number; z1: number };

/** Who sits in a seat: the ship, and whether a bot drives it. */
/** A seat on the grid: its ship, whether a bot drives it, and for a bot its skill and the rival flying it (if named). */
export interface Entry { ship: DuelShipId; bot: boolean; skill?: number; rival?: RivalId }
/** A race's class (every ship's speed, content/race.ts CLASSES) and the cup rival: the seat that hunts a pilot. */
export interface RaceOpts { cls?: ClassId; rival?: number; hunt?: number; trial?: boolean }

const stats = (id: DuelShipId): RaceStats => RACE_SHIPS[id];

function newRacer(e: Entry, skill: number, at: { x: number; z: number; heading: number }, i: number, along: number, dist: number): Racer {
  const s = newShip();
  s.x = at.x; s.z = at.z; s.heading = at.heading;
  return {
    s, tank: 0, boosting: false, push: 0, pushK: 1, drift: 0, charge: 0, hop: 0, spin: 0, safe: 0, stall: 0, slow: 0, murk: 0, dusty: false, cutting: false,
    ship: e.ship, bot: e.bot, skill, rival: e.rival ?? '', style: e.rival ? rivalDef(e.rival)?.style ?? 'plain' : 'plain', i, along, lat: 0, dist, lap: 0, ring: 0, lapAt: 0, laps: [], best: 0,
    scrape: 0, off: 0, tow: 0, towX: 0, towZ: 0, towH: 0, towI: 0, slip: false, ride: false, sling: 0, pressAt: -1, finish: -1, place: 1,
    item: '', roll: 0, itemT: 0, itemHeld: false, shield: 0, tether: 0, tetherTo: -1, uses: 0, over: 0,
  };
}

/** A race from the line-up: seats in order (null: empty). Bots take the front of the grid, pilots the back, so there
 *  is someone to pass from the first corner. */
export function newRace(trackId: TrackId, entries: ReadonlyArray<Entry | null>, seed: number, track: Track = buildTrack(trackDef(trackId)), opts: RaceOpts = {}): RaceState {
  const racers: Array<Racer | null> = entries.map(() => null);
  const seats = entries.map((e, i) => ({ e, i })).filter((x) => x.e);
  // front of the grid first: bots in seat order, then pilots
  const lineUp = [...seats.filter((x) => x.e!.bot), ...seats.filter((x) => !x.e!.bot)];
  let botN = 0;
  lineUp.forEach(({ e, i }, spot) => {
    const at = track.grid[Math.min(spot, track.grid.length - 1)]!;
    const on = nearest(track, at.x, at.z, 0, track.n);
    const skill = !e!.bot ? 1 : e!.skill ?? BOT.skills[Math.min(BOT.skills.length - 1, botN)]!;
    if (e!.bot) botN++;
    racers[i] = newRacer(e!, skill, at, on.i, on.along, gap(track, 0, on.along));
  });
  const cls = opts.cls ?? 'pilot';
  const st: RaceState = {
    tick: 0, track: trackId, phase: 'count', t: RACE.count, clock: 0, racers, order: [], first: -1, final: false, rng: seed >>> 0, items: newItemState(track),
    cls, speed: CLASSES[cls].speed, rival: opts.rival ?? -1, hunt: opts.hunt ?? -1, trial: !!opts.trial,
  };
  order(st);
  return st;
}

function order(st: RaceState): void {
  const seats = st.racers.map((r, i) => ({ r, i })).filter((x) => x.r) as Array<{ r: Racer; i: number }>;
  seats.sort((a, b) => {
    const fa = a.r.finish >= 0, fb = b.r.finish >= 0;
    if (fa !== fb) return fa ? -1 : 1;
    if (fa && fb && a.r.finish !== b.r.finish) return a.r.finish - b.r.finish;
    return b.r.dist - a.r.dist || a.i - b.i;
  });
  st.order = seats.map((x) => x.i);
  seats.forEach((x, k) => { x.r.place = k + 1; });
}

export class RaceWorld implements ItemHost {
  readonly track: Track;
  /** What a ship bounces off: the rock round the lane and the pillars on it. */
  private readonly solid: ReadonlyArray<{ x: number; z: number; r: number }>;
  /** The movers' discs (also in `solid`), moved to where they are each step. */
  private readonly moving: Array<{ x: number; z: number; r: number }>;
  readonly state: RaceState;
  readonly events: RaceEvent[] = [];

  /** A new race, or (with `state`) one already under way; `track` saves building the track again (it is the same). */
  constructor(trackId: TrackId, entries: ReadonlyArray<Entry | null>, seed: number, state?: RaceState, track?: Track, opts?: RaceOpts) {
    // Mirror class flies every track flipped left to right
    const def = trackDef(state?.track ?? trackId);
    this.track = track ?? buildTrack(CLASSES[state?.cls ?? opts?.cls ?? 'pilot'].mirror ? mirrorDef(def) : def);
    this.moving = this.track.movers.map((m) => ({ x: 0, z: 0, r: m.r }));
    this.solid = [...this.track.rocks, ...this.track.pillars, ...this.moving];
    this.state = state ?? newRace(trackId, entries, seed, this.track, opts);
  }

  /** Seats a pilot (not a bot) sits in. */
  pilots(): number[] { return this.state.racers.flatMap((r, i) => (r && !r.bot ? [i] : [])); }

  private rng(): Rng { const r = new Rng(); r.state = this.state.rng; return r; }

  /** The controls a seat drives with this step: its pilot's, or the bot's (a finished pilot's ship drives itself). On a
   *  tow line the line steers: the bot's hands, flat out, nothing else. */
  private controls(i: number, r: Racer, input: RaceControls | null): RaceControls {
    if (r.tether > 0) return { ...raceBot(this.state, this.track, i), thrust: 1, drift: false, boost: false, item: false };
    if (r.bot || r.finish >= 0 || this.state.phase === 'done') return raceBot(this.state, this.track, i);
    return input ?? IDLE_RACE;
  }

  /** The bots ease off a little far ahead of the pilots and push a little far behind (`BOT.band`), never more. */
  private band(r: Racer): number {
    if (!r.bot) return 1;
    let lead = -Infinity;
    for (const q of this.state.racers) if (q && !q.bot && q.finish < 0) lead = Math.max(lead, q.dist);
    if (lead === -Infinity) return 1;
    const d = r.dist - lead;
    if (d > 120) return 1 - BOT.band * Math.min(1, (d - 120) / 240);
    if (d < -120) return 1 + BOT.band * Math.min(1, (-d - 120) / 240);
    return 1;
  }

  step(inputs: ReadonlyArray<RaceControls | null>): void {
    const st = this.state, dt = RACE_STEP, t = this.track;
    st.tick++;
    if (st.phase === 'count') {
      st.t -= dt;
      st.racers.forEach((r, i) => {
        if (!r) return;
        const c = r.bot ? null : inputs[i] ?? null;
        if (c && c.thrust > 0) { if (r.pressAt < 0) r.pressAt = Math.max(0, st.t); } else if (!r.bot) r.pressAt = -1;
      });
      if (st.t <= 0) this.go();
      return;
    }
    // the clock runs on once the race is done, so the field still out finishes on its own times, not on the moment you did
    const clock0 = st.clock;
    st.clock += dt;
    const ctl = st.racers.map((r, i) => (r ? this.controls(i, r, inputs[i] ?? null) : null));
    const rng = this.rng();
    items(this, ctl, rng, dt);
    st.rng = rng.state;
    st.racers.forEach((r, i) => {
      if (!r) return;
      if (r.tow > 0) { this.towing(r); return; }
      this.slipstream(i, r);
      const base = stats(r.ship), k = this.band(r) * st.speed;
      const drifting = r.drift !== 0, charged = stage(r.charge);
      drive(r, ctl[i]!, k === 1 ? base : { ...base, top: base.top * k, accel: base.accel * k }, dt);
      if (drifting && r.drift === 0 && charged > 0 && !ctl[i]!.drift) this.events.push({ type: 'mini', p: i, stage: charged });
      this.strips(i, r);
      this.flares(r, dt);
      this.well(r, dt);
    });
    this.rocks();
    this.bumps();
    if (st.phase === 'race') this.blasts(clock0);
    st.racers.forEach((r, i) => { if (r) this.progress(i, r); });
    const was = st.order.slice();
    order(st);
    st.order.forEach((seat, k) => {
      const before = was.indexOf(seat);
      if (before > k && st.phase === 'race' && !st.racers[seat]!.bot && st.racers[seat]!.finish < 0) this.events.push({ type: 'pass', p: seat, place: k + 1 });
    });
    if (st.phase === 'race') this.closing();
  }

  /** The go: thrust held in the last moment of the lights is a start boost, too soon a stall. */
  private go(): void {
    const st = this.state, rng = this.rng();
    st.phase = 'race'; st.t = 0; st.clock = 0;
    st.racers.forEach((r, i) => {
      if (!r) return;
      if (r.bot) {
        const roll = rng.next();
        if (roll < r.skill * 0.7) r.pressAt = RACE.startWindow * 0.5;
        else if (roll > 0.97) r.pressAt = RACE.early + 0.5;
        else r.pressAt = RACE.startWindow + 0.3;
      }
      if (r.pressAt >= 0 && r.pressAt <= RACE.startWindow) {
        r.push = RACE.startBoost.t; r.pushK = RACE.startBoost.k;
        this.events.push({ type: 'startBoost', p: i });
      } else if (r.pressAt > RACE.early) {
        r.stall = RACE.stall;
        this.events.push({ type: 'stall', p: i });
      }
      r.pressAt = -1;
    });
    st.rng = rng.state;
    this.events.push({ type: 'go' });
  }

  /** Close behind another ship: its wake fills the tank. */
  private slipstream(i: number, r: Racer): void {
    r.slip = false;
    const sl = BOOST.slip;
    this.state.racers.forEach((q, j) => {
      if (!q || j === i || r.slip || q.tow > 0) return;
      const dx = r.s.x - q.s.x, dz = r.s.z - q.s.z, d = dhypot(dx, dz);
      if (d > sl.range || d < 2) return;
      // behind it: along its tail, inside the cone
      const qx = dcos(q.s.heading), qz = -dsin(q.s.heading);
      const back = -(dx * qx + dz * qz) / d;
      if (back > dcos(sl.cone)) r.slip = true;
    });
    if (r.slip) r.tank = Math.min(1, r.tank + sl.fill * RACE_STEP);
  }

  /** The blast charges that went off this step: every ship within BLAST.r spins out (a shield takes it). */
  /** The blast charges that went off since `was`: a hit on every racer in reach. */
  private blasts(was: number): void {
    const t = this.track, st = this.state;
    t.blasts.forEach((b, k) => {
      if (!blastNow(b, was, st.clock)) return;
      const at = place(t, b.i, b.lat);
      this.events.push({ type: 'blast', k, x: at.x, z: at.z });
      st.racers.forEach((r, i) => {
        if (!r || r.tow > 0) return;
        if (dhypot(r.s.x - at.x, r.s.z - at.z) < BLAST.r + duelShip(r.ship).r) hit(this, i, -1, 'blast', r.s.x, r.s.z);
      });
    });
  }

  /** In a flare's stretch while it blows: carried across the lane; carried, not fighting it nor pinned on the far
   *  rail, the tank fills. */
  private flares(r: Racer, dt: number): void {
    r.ride = false;
    const t = this.track;
    for (const f of t.flares) {
      if (!within(r.i, f.i0, f.i1) || flareAt(f, this.state.clock).now !== 'blow') continue;
      // toward +lat (the right) is (-tz, tx)
      const nx = -t.tz[r.i]! * f.dir, nz = t.tx[r.i]! * f.dir;
      r.s.x += nx * FLARE.drift * dt; r.s.z += nz * FLARE.drift * dt;
      const across = dcos(r.s.heading) * nx - dsin(r.s.heading) * nz, room = t.half[r.i]! - duelShip(r.ship).r - 0.5;
      if (across > -0.05 && r.lat * f.dir < room) { r.ride = true; r.tank = Math.min(1, r.tank + FLARE.fill * dt); }
    }
  }

  /** Round a black hole: close to the open inside edge the pull flings a ship on (faster and more thrust, the closer
   *  it flies) and leans it in; over the edge it drags it on in. The sling counts from the next step's drive. */
  private well(r: Racer, dt: number): void {
    r.sling = 0;
    const t = this.track, side = t.well[r.i]!;
    if (!side || r.tow > 0) return;
    // toward the hole (+lat, the right, is (-tz, tx))
    const nx = -t.tz[r.i]! * side, nz = t.tx[r.i]! * side, inward = r.lat * side, half = t.half[r.i]!;
    if (inward > half) { r.s.x += nx * WELL.pull * dt; r.s.z += nz * WELL.pull * dt; return; }
    const edge = half - duelShip(r.ship).r, from = (1 - WELL.band) * edge;
    const d = Math.max(0, Math.min(1, (inward - from) / (edge - from)));
    if (d <= 0) return;
    r.sling = WELL.sling * d;
    r.s.x += nx * WELL.lean * d * dt; r.s.z += nz * WELL.lean * d * dt;
  }

  /** Over a boost strip: a timed boost. */
  private strips(i: number, r: Racer): void {
    const t = this.track, S = BOOST.strip;
    for (const sp of t.strips) {
      const inside = sp.i0 <= sp.i1 ? r.i >= sp.i0 && r.i <= sp.i1 : r.i >= sp.i0 || r.i <= sp.i1;
      if (!inside || Math.abs(r.lat - sp.off) > sp.w / 2 + 0.6) continue;
      if (r.push < S.t * 0.6 || r.pushK < S.k) { const fresh = r.push < S.t * 0.6; r.push = S.t; r.pushK = Math.max(S.k, r.pushK); if (fresh) this.events.push({ type: 'strip', p: i }); }
    }
  }

  /** Rock is solid: pushed out, the speed into it lost, a little along it too. Nobody is hurt. */
  private rocks(): void {
    // the movers where they are this step
    this.track.movers.forEach((m, k) => {
      const p = place(this.track, m.i, moverAt(m, this.track.half[m.i]!, this.state.clock)), o = this.moving[k]!;
      o.x = p.x; o.z = p.z;
    });
    this.state.racers.forEach((r, i) => {
      if (!r || r.tow > 0) return;
      const rad = duelShip(r.ship).r;
      for (const k of this.solid) {
        const dx = r.s.x - k.x, dz = r.s.z - k.z, d = dhypot(dx, dz), min = k.r + rad;
        if (d >= min || d < 1e-6) continue;
        const nx = dx / d, nz = dz / d;
        r.s.x = k.x + nx * min; r.s.z = k.z + nz * min;
        const into = r.s.vx * nx + r.s.vz * nz;
        if (into < 0) {
          r.s.vx -= into * nx * 1.4; r.s.vz -= into * nz * 1.4;
          r.s.vx *= 0.8; r.s.vz *= 0.8;
          if (-into > 8) this.events.push({ type: 'rock', p: i, x: r.s.x - nx * rad, z: r.s.z - nz * rad, hard: -into });
        }
      }
    });
  }

  /** Ships push off each other by weight: the heavy shove, the light get shoved. */
  private bumps(): void {
    const rs = this.state.racers;
    for (let a = 0; a < rs.length; a++) {
      const A = rs[a];
      if (!A || A.tow > 0) continue;
      for (let b = a + 1; b < rs.length; b++) {
        const B = rs[b];
        if (!B || B.tow > 0) continue;
        const ra = duelShip(A.ship).r * BUMP.r, rb = duelShip(B.ship).r * BUMP.r;
        const dx = B.s.x - A.s.x, dz = B.s.z - A.s.z, d = dhypot(dx, dz), min = ra + rb;
        if (d >= min) continue;
        const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
        // a ship in Overdrive shoves the rest aside
        const ma = stats(A.ship).weight * (A.over > 0 ? ITEM.overdrive.weight : 1), mb = stats(B.ship).weight * (B.over > 0 ? ITEM.overdrive.weight : 1), inv = 1 / ma + 1 / mb;
        const push = (min - d) / inv;
        A.s.x -= nx * push / ma; A.s.z -= nz * push / ma;
        B.s.x += nx * push / mb; B.s.z += nz * push / mb;
        const vn = (B.s.vx - A.s.vx) * nx + (B.s.vz - A.s.vz) * nz;
        if (vn >= 0) continue;
        const j = -(1 + BUMP.bounce) * vn / inv;
        A.s.vx -= j * nx / ma; A.s.vz -= j * nz / ma;
        B.s.vx += j * nx / mb; B.s.vz += j * nz / mb;
        if (-vn > 4) this.events.push({ type: 'bump', p: a, q: b, x: A.s.x + nx * ra, z: A.s.z + nz * ra, hard: -vn });
      }
    }
  }

  /** Where the racer is on the lap: rings, laps, the finish; off the lane, dust and the tow. */
  private progress(i: number, r: Racer): void {
    const st = this.state, t = this.track;
    if (r.tow > 0) return;
    const before = r.along;
    const on = nearest(t, r.s.x, r.s.z, r.i, 4);
    // into a jump gate (on the lane where the warp starts): out of the other one, as fast, turned as it turned
    const w = warpAt(t, on.i);
    if (w && Math.abs(on.lat) <= t.half[on.i]! + 2) { this.warpThrough(i, r, w.i1, on.lat); return; }
    if (!t.warp[on.i]) this.rail(i, r, on);
    const step = gap(t, before, on.along);
    r.i = on.i; r.along = on.along; r.lat = on.lat;
    r.dist += step;
    // through a Sentinel fence or a bulkhead door: the shut half spins a ship out
    for (const f of t.fences) {
      const fa = f.i * (t.len / t.n);
      if (!(gap(t, before, fa) >= 0 && gap(t, on.along, fa) < 0)) continue;
      const side = fenceSide(f, st.clock).side;
      if (side < 0 ? on.lat < FENCE.margin : on.lat > -FENCE.margin) hit(this, i, -1, f.door ? 'door' : 'fence', r.s.x, r.s.z);
    }
    // a freighter crossing: flown into, it spins a ship out
    if (t.crossers.length) {
      const rad = duelShip(r.ship).r;
      for (const c of t.crossers) {
        const da = gap(t, on.along, c.i * (t.len / t.n));
        if (Math.abs(da) > FREIGHT.beam + rad) continue;
        const f = freighterAt(c, t.half[c.i]!, st.clock);
        if (f.moving && Math.abs(on.lat - f.lat) < FREIGHT.len / 2 + rad) hit(this, i, -1, 'freighter', r.s.x, r.s.z);
      }
    }
    // a ring flown through: it was ahead of the racer and now is behind. The search for the nearest sample moves a few
    // samples a step at most, so nobody skips across the infield to a ring further on (and far off the lane, the tow)
    const ringAt = t.rings[r.ring]! * (t.len / t.n);
    if (gap(t, before, ringAt) >= 0 && gap(t, on.along, ringAt) < 0) {
      if (r.ring === 0) this.line(i, r);
      r.ring = (r.ring + 1) % t.rings.length;
    }
    const half = t.half[on.i]!, out = Math.abs(on.lat) > half;
    // out through a shortcut's gap: the lighter dust until it's back on the lane
    if (out && !r.dusty) r.cutting = !t.well[on.i] && t.open[on.i] === (on.lat > 0 ? 1 : -1);
    if (!out) r.cutting = false;
    r.dusty = out;
    r.icy = !out && t.icy[on.i] === 1;
    r.off = r.dusty ? r.off + RACE_STEP : 0;
    if (st.phase !== 'count' && (Math.abs(on.lat) > half + RACE.towAt || r.off > RACE.towAfter)) this.startTow(i, r);
  }

  /**
   * The lane's edge is a rail (RAIL): a ship past it is put back on it, the slide into it bounces back in, a nose
   * pointing out turns back along the lane, and a fresh touch costs speed by how steeply it came in (sparks).
   */
  private rail(i: number, r: Racer, on: { i: number; lat: number }): void {
    r.scrape = Math.max(0, r.scrape - RACE_STEP);
    const t = this.track, rad = duelShip(r.ship).r, edge = t.half[on.i]! - rad;
    if (Math.abs(on.lat) <= edge) return;
    const side = on.lat > 0 ? 1 : -1, s = r.s;
    // a shortcut's open side lets a ship out onto the dust, and one already out there comes back in anywhere
    if (t.open[on.i] === side || r.dusty) return;
    const tx = t.tx[on.i]!, tz = t.tz[on.i]!, ox = -tz * side, oz = tx * side;
    // back onto the rail
    const over = Math.abs(on.lat) - edge;
    s.x -= ox * over; s.z -= oz * over;
    on.lat = side * edge;
    // the velocity along the lane and out across it
    let along = s.vx * tx + s.vz * tz, out = s.vx * ox + s.vz * oz;
    if (out > 0) {
      // a drift pressed into a rail builds nothing: the charge goes, so a rail is no free way to stage three
      if (r.drift !== 0) r.charge = 0;
      if (r.scrape === 0) {
        const ang = datan2(out, Math.max(1e-6, Math.abs(along)));
        const loss = RAIL.loss[0] + (RAIL.loss[1] - RAIL.loss[0]) * Math.min(1, ang / RAIL.angle);
        along *= 1 - loss;
        this.events.push({ type: 'rail', p: i, x: s.x + ox * rad, z: s.z + oz * rad, hard: out });
      }
      out = -Math.max(RAIL.nudge, out * RAIL.bounce);
      s.vx = tx * along + ox * out; s.vz = tz * along + oz * out;
    }
    r.scrape = RAIL.again;
    // a nose pointing out of the lane turns part of the way back along it
    const hx = dcos(s.heading), hz = -dsin(s.heading);
    if (hx * ox + hz * oz > 0) {
      const lane = datan2(-tz * (along >= 0 ? 1 : -1), tx * (along >= 0 ? 1 : -1));
      let dh = lane - s.heading;
      dh -= Math.PI * 2 * Math.round(dh / (Math.PI * 2));
      s.heading += dh * RAIL.turn;
    }
  }

  /** Over the line with every ring flown: the first time starts lap one, the last ends the race. */
  private line(i: number, r: Racer): void {
    const st = this.state;
    if (r.lap === 0) { r.lap = 1; r.lapAt = st.clock; return; }
    if (r.finish >= 0) return;
    const time = st.clock - r.lapAt;
    r.laps.push(time);
    const best = r.best === 0 || time < r.best;
    if (best) r.best = time;
    if (r.lap >= RACE.laps) {
      r.finish = st.clock;
      if (st.first < 0) st.first = st.clock;
      order(st);
      this.events.push({ type: 'finish', p: i, place: r.place, time: st.clock });
      return;
    }
    r.lap++;
    r.lapAt = st.clock;
    this.events.push({ type: 'lap', p: i, lap: r.lap, time, best });
    if (r.lap === RACE.laps && !st.final) { st.final = true; this.events.push({ type: 'final', p: i }); }
  }

  /** The marshal drone: lifts the ship back onto the line a little behind where it left it. */
  private startTow(i: number, r: Racer): void {
    const t = this.track;
    r.tow = RACE.towFor;
    r.towX = r.s.x; r.towZ = r.s.z; r.towH = r.s.heading;
    const w = warpAt(t, r.i);
    r.towI = (((w ? w.i0 : r.i) - 8) % t.n + t.n) % t.n;
    r.drift = 0; r.charge = 0; r.boosting = false; r.push = 0; r.spin = 0;
    this.events.push({ type: 'tow', p: i, x: r.s.x, z: r.s.z });
  }

  private towing(r: Racer): void {
    const t = this.track;
    r.tow = Math.max(0, r.tow - RACE_STEP);
    const k = 1 - r.tow / RACE.towFor, e = k * k * (3 - 2 * k);
    const to = place(t, r.towI, 0);
    const toH = headingAt(t, r.towI);
    let dh = toH - r.towH;
    dh = dh - Math.PI * 2 * Math.round(dh / (Math.PI * 2));
    r.s.x = r.towX + (to.x - r.towX) * e;
    r.s.z = r.towZ + (to.z - r.towZ) * e;
    r.s.heading = r.towH + dh * e;
    r.s.vx = 0; r.s.vz = 0; r.s.yawRate = 0; r.s.thrust = 0; r.s.helm = 0;
    if (r.tow === 0) {
      const top = stats(r.ship).top * 0.35;
      r.s.vx = dcos(r.s.heading) * top; r.s.vz = -dsin(r.s.heading) * top;
      const along = r.towI * (t.len / t.n);
      r.dist += gap(t, r.along, along);
      r.i = r.towI; r.along = along; r.lat = 0; r.off = 0; r.dusty = false; r.cutting = false;
    }
  }

  /** Carried along the lap to sample `toI`, `lat` across, as if flown there: rings, the line and gates count on the way
   *  (a gate on the way carries it on from the far one). */
  carry(i: number, r: Racer, toI: number, lat: number): void {
    const t = this.track, speed = dhypot(r.s.vx, r.s.vz);
    const steps = Math.ceil(((toI - r.i + t.n) % t.n) / 3);
    for (let k = 1; k <= steps; k++) {
      const j = (r.i + 3) % t.n, h = Math.max(0, t.half[j]! - 2), p = place(t, j, Math.max(-h, Math.min(h, lat)));
      r.s.x = p.x; r.s.z = p.z;
      this.progress(i, r);
    }
    r.s.heading = headingAt(t, r.i);
    r.s.vx = dcos(r.s.heading) * speed; r.s.vz = -dsin(r.s.heading) * speed;
    r.drift = 0; r.charge = 0;
  }

  /** Out of the exit gate at sample `exit`: the same speed, the same angle to the lane, the same side of it. */
  private warpThrough(i: number, r: Racer, exit: number, lat: number): void {
    const t = this.track, x0 = r.s.x, z0 = r.s.z;
    const from = headingAt(t, r.i), to = headingAt(t, exit);
    let turn = to - from;
    turn -= Math.PI * 2 * Math.round(turn / (Math.PI * 2));
    const h = Math.max(0, t.half[exit]! - 2), p = place(t, exit, Math.max(-h, Math.min(h, lat)));
    const c = dcos(turn), sn = dsin(turn), vx = r.s.vx, vz = r.s.vz;
    // turning left (heading up) turns the velocity the same way: (x, z) by the angle, with z pointing down the page
    r.s.vx = vx * c + vz * sn; r.s.vz = -vx * sn + vz * c;
    r.s.heading += turn;
    r.s.x = p.x; r.s.z = p.z;
    const along = exit * (t.len / t.n);
    r.dist += gap(t, r.along, along) < 0 ? gap(t, r.along, along) + t.len : gap(t, r.along, along);
    r.i = exit; r.along = along; r.lat = lat; r.off = 0;
    this.events.push({ type: 'warp', p: i, x0, z0, x1: r.s.x, z1: r.s.z });
  }

  /** The race ends when every pilot is home, or a while after the first racer is (`RACE.closeAfter`). */
  private closing(): void {
    const st = this.state;
    const rs = st.racers.filter((r): r is Racer => !!r);
    const pilots = rs.filter((r) => !r.bot);
    const allHome = (pilots.length ? pilots : rs).every((r) => r.finish >= 0);
    if (allHome || (st.first >= 0 && st.clock - st.first >= RACE.closeAfter)) {
      st.phase = 'done';
      this.events.push({ type: 'done' });
    }
  }

  /** A fingerprint of the whole state, for the online race's desync check and the determinism tests. */
  checksum(): string {
    const h = new BitsHash(), st = this.state;
    h.add(st.tick).add(st.t).add(st.clock).add(st.first).add(st.rng).add(+st.final).add(['count', 'race', 'done'].indexOf(st.phase)).add(st.speed).add(st.rival).add(st.hunt).add(+st.trial);
    for (const r of st.racers) {
      if (!r) { h.add(-1); continue; }
      const s = r.s;
      h.add(s.x).add(s.z).add(s.vx).add(s.vz).add(s.heading).add(s.helm);
      h.add(r.tank).add(r.push).add(r.pushK).add(r.drift).add(r.charge).add(r.hop).add(r.spin).add(r.safe).add(r.stall).add(r.slow).add(r.scrape);
      h.add(r.i).add(r.along).add(r.lat).add(r.dist).add(r.lap).add(r.ring).add(r.lapAt).add(r.best).add(r.off).add(r.tow).add(r.finish).add(r.place);
      h.add(r.item ? r.item.length + r.item.charCodeAt(0) : 0).add(r.roll).add(r.itemT).add(r.shield).add(r.tether).add(r.tetherTo).add(r.murk).add(r.uses).add(r.over);
    }
    const it = st.items;
    for (const c of it.crates) h.add(c);
    for (const list of [it.mines, it.webs, it.smokes]) { h.add(list.length); for (const m of list) h.add(m.x).add(m.z).add(m.t).add(m.by); }
    h.add(it.seekers.length);
    for (const k of it.seekers) h.add(k.along).add(k.lat).add(k.t).add(k.to);
    h.add(it.bolts.length);
    for (const b of it.bolts) h.add(b.x).add(b.z).add(b.vx).add(b.vz).add(b.t).add(b.bounces);
    return h.hex;
  }
}

/** The speed a racer is held to now (for the HUD's speed line and the camera). */
export function racerCap(r: Racer): number { return capOf(r, RACE_SHIPS[r.ship]); }
