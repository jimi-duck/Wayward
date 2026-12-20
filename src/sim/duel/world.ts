import { ARENA, ARENA_BOT_SKILL, BOT_SLOTS, CELL_ORDER, DUEL, DUEL_SHIPS, duelShip, MAX_PILOTS, SHIP_SLOTS, type CellKind, type DuelShipId } from '../../content/duel';
import { botControls } from './bot';
import { datan2, dcos, dhypot, dsin } from '../../core/dmath';
import { BitsHash } from '../../core/fingerprint';
import { angleDelta } from '../../core/math';
import type { Hull } from '../../content/hulls';
import { newSystems, stepMines, type Mine, type Systems } from '../arsenal';
import type { FlightControls } from '../controls';
import type { GameEvent } from '../events';
import { Ids, useIds } from '../ids';
import { Rng } from '../rng';
import { newShip, stepShip, type ShipState } from '../ship';
import { BASE, flightHull, type Stats } from '../stats';
import { fireWeapons, moveBolts, moveTorpedoes, newArms, type Arms, type Bolt, type Target, type Targets, type Torpedo } from '../weapons';

// ── the Duel ───────────────────────────────────────────────────────────────
// Two to six ships in a rock arena fenced by sentinels, each flown by a player
// (or the bot, sim/duel/bot.ts), every pilot against every other, until they
// leave (docs/DUEL.md). It borrows the player's own flight model and guns, and
// nothing else of the story World: the whole state is plain data
// (`DuelState`), so a copy of it is a snapshot, which is what rollback
// (sim/duel/rollback.ts) rewinds to. Every random number comes from the state's
// own generator and every id from its own sequence, so devices fed the same
// controls reach the same bits (core/dmath.ts, `checksum`).
//
// Pilots sit in seats (0 to 5, the room's): `players[seat]` is null for an
// empty seat. A pilot joins (`join`) or leaves (`leave`) between steps.

export const DUEL_STEP = 1 / 60;

export interface DuelPlayer {
  ship: DuelShipId;
  s: ShipState;
  arms: Arms;
  sys: Systems;
  bolts: Bolt[];
  torps: Torpedo[];
  hull: number;
  shield: number;
  /** Seconds since the last hit, for the shield's return. */
  quiet: number;
  alive: boolean;
  /** Seconds until the respawn while dead; seconds of protection left while alive. */
  respawn: number;
  protect: number;
  kills: number;
  deaths: number;
  /** Kills in a row, and the best run this duel. */
  streak: number;
  best: number;
  /** Seconds until another mine can drop. */
  mineT: number;
  /** Salvage cell effects, seconds left. */
  rapid: number;
  over: number;
  /** The second button last step, so a held button drops one mine. */
  held: boolean;
  /** Who hit this ship last (a seat, -1 for no one) and how long ago, for the credit of a knock-out on rock. */
  lastBy: number;
  lastByT: number;
  /** Seconds until the fence can sting again. */
  fenceT: number;
}

export interface DuelCell { kind: CellKind; x: number; z: number; life: number; }

/** Everything that changes. A structuredClone of it is a full snapshot. */
export interface DuelState {
  tick: number;
  ids: { n: number };
  rng: number;
  /** One per seat, null while the seat is empty; the pilots' seats first, then the bots' places (content/duel.ts). */
  players: Array<DuelPlayer | null>;
  /** Bots join until the arena holds this many ships, and leave as pilots arrive (0: no bots of their own). */
  fill: number;
  cell: DuelCell | null;
  /** Seconds until the next cell drop, and how many have dropped. */
  cellT: number;
  cellN: number;
}

export interface DuelRock { id: number; x: number; z: number; r: number; }
export interface DuelSpawn { x: number; z: number; heading: number; }

/** What never changes in a duel: built from the seed, the same on every device. */
export interface DuelArena { seed: number; rocks: readonly DuelRock[]; spawns: readonly DuelSpawn[]; radius: number; }

export type DuelEvent =
  | { type: 'shot'; p: number; x: number; z: number; heading: number; /** Lances fired. */ n: number }
  | { type: 'launch'; p: number; x: number; z: number; heading: number; second: 'torpedo' | 'mine' }
  | { type: 'hit'; p: number; x: number; z: number; dmg: number; shield: boolean; by: 'laser' | 'torpedo' | 'mine' | 'rock' | 'fence'; from: number }
  | { type: 'boom'; x: number; z: number; r: number; kind: 'torpedo' | 'mine' }
  | { type: 'kill'; p: number; by: number | null; x: number; z: number; streak: number }
  | { type: 'spawn'; p: number; x: number; z: number }
  | { type: 'join' | 'leave'; p: number }
  | { type: 'cell'; kind: CellKind; x: number; z: number }
  | { type: 'cellTaken'; p: number; kind: CellKind }
  | { type: 'rockHit'; x: number; z: number }
  | { type: 'fenceHit'; x: number; z: number };

const statsCache = new Map<DuelShipId, { stats: Stats; hull: Hull }>();
/** The ship's stat block and flight hull: the stock Wayward's with the roster's changes. */
export function duelBuild(id: DuelShipId): { stats: Stats; hull: Hull } {
  let b = statsCache.get(id);
  if (!b) {
    const stats: Stats = { ...BASE, ...duelShip(id).stats };
    b = { stats, hull: flightHull(stats) };
    statsCache.set(id, b);
  }
  return b;
}

/** Lay out the arena from the seed: rock in a band, spawns round a ring, every spawn kept clear. */
export function makeArena(seed: number): DuelArena {
  const rng = new Rng(seed ^ 0x5eed);
  const spawns: DuelSpawn[] = [];
  for (let i = 0; i < ARENA.spawns; i++) {
    const a = (i / ARENA.spawns) * Math.PI * 2 + 0.3;
    const x = dcos(a) * ARENA.spawnRing, z = dsin(a) * ARENA.spawnRing;
    // facing the middle
    spawns.push({ x, z, heading: datan2(z, -x) });
  }
  const rocks: DuelRock[] = [];
  let id = 1, tries = 0;
  while (rocks.length < ARENA.rocks && tries++ < 4000) {
    const a = rng.next() * Math.PI * 2;
    // even over the band's area, not bunched in the middle
    const d = Math.sqrt(ARENA.rockInner ** 2 + rng.next() * (ARENA.rockOuter ** 2 - ARENA.rockInner ** 2));
    const r = ARENA.rockMin + rng.next() * rng.next() * (ARENA.rockMax - ARENA.rockMin);
    const x = dcos(a) * d, z = dsin(a) * d;
    if (spawns.some((s) => dhypot(s.x - x, s.z - z) < ARENA.spawnClear + r)) continue;
    if (rocks.some((o) => dhypot(o.x - x, o.z - z) < o.r + r + 6)) continue;
    rocks.push({ id: id++, x, z, r });
  }
  return { seed, rocks, spawns, radius: ARENA.radius };
}

function newPlayer(ship: DuelShipId, at: DuelSpawn): DuelPlayer {
  const d = duelShip(ship), { stats } = duelBuild(ship);
  const s = newShip();
  s.x = at.x; s.z = at.z; s.heading = at.heading;
  return {
    ship, s, arms: newArms(stats), sys: newSystems(), bolts: [], torps: [],
    hull: d.hull, shield: d.shield, quiet: 0, alive: true, respawn: 0, protect: DUEL.protect,
    kills: 0, deaths: 0, streak: 0, best: 0, mineT: 0, rapid: 0, over: 0, held: false, lastBy: -1, lastByT: 0, fenceT: 0,
  };
}

/** A duel from the seed, with a ship in each seat given (null or missing: empty). Seats start spread round the ring. */
export function newDuel(seed: number, ships: ReadonlyArray<DuelShipId | null>, fill = 0): DuelState {
  const arena = makeArena(seed);
  const n = arena.spawns.length;
  const seated = ships.filter((s) => s).length;
  let k = 0;
  const players: Array<DuelPlayer | null> = [];
  for (let i = 0; i < SHIP_SLOTS; i++) {
    const ship = i < MAX_PILOTS ? ships[i] ?? null : null;
    if (!ship) { players.push(null); continue; }
    // the seated pilots spread evenly round the spawns (two start opposite each other)
    players.push(newPlayer(ship, arena.spawns[Math.floor((k++ * n) / seated) % n]!));
  }
  return { tick: 0, ids: { n: 10_000 }, rng: (seed * 2654435761) >>> 0, players, fill, cell: null, cellT: DUEL.cellFirst, cellN: 0 };
}

const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
/** A seat's ship id in the weapons' target lists (negative, clear of the state's own ids). */
const shipId = (seat: number): number => -1 - seat;

/** One duel: the arena, the state, and the step. */
export class DuelWorld {
  readonly arena: DuelArena;
  state: DuelState;
  /** What happened in the last step, for the renderer and the HUD. Drained by whoever reads it. */
  events: DuelEvent[] = [];
  private readonly ids = new Ids();
  private readonly scratch: GameEvent[] = [];

  constructor(seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: DuelState, fill = 0) {
    this.arena = makeArena(seed);
    this.state = state ?? newDuel(seed, ships, fill);
  }

  /** A place past the pilots' seats: a bot flies it. */
  static isBot(i: number): boolean { return i >= MAX_PILOTS; }

  /** Bots come and go so the arena holds `fill` ships: the newest leaves first. Runs inside the step, so every device
   *  that steps the same state agrees on it. */
  private topUp(): void {
    const st = this.state;
    if (!st.fill) return;
    let pilots = 0;
    for (let i = 0; i < MAX_PILOTS; i++) if (st.players[i]) pilots++;
    const want = Math.max(0, Math.min(BOT_SLOTS, st.fill - pilots));
    let bots = 0;
    for (let i = MAX_PILOTS; i < SHIP_SLOTS; i++) if (st.players[i]) bots++;
    for (let i = SHIP_SLOTS - 1; i >= MAX_PILOTS && bots > want; i--) if (st.players[i]) { this.leave(i); bots--; }
    for (let i = MAX_PILOTS; i < SHIP_SLOTS && bots < want; i++) {
      if (st.players[i]) continue;
      // a ship from the roster, turn and turn about with the clock
      this.join(i, DUEL_SHIPS[(st.tick + i * 3) % DUEL_SHIPS.length]!.id);
      bots++;
    }
  }

  get time(): number { return this.state.tick * DUEL_STEP; }

  /** Seats with a pilot in them. */
  get seats(): number[] { const out: number[] = []; this.state.players.forEach((p, i) => { if (p) out.push(i); }); return out; }

  /** A copy of the state to come back to. */
  snapshot(): DuelState { return structuredClone(this.state); }
  restore(s: DuelState): void { this.state = structuredClone(s); }

  /** The state's exact bits, hashed: two devices that agree here are in the same duel. */
  checksum(): string {
    const h = new BitsHash(), st = this.state;
    h.add(st.tick).add(st.rng).add(st.ids.n).add(st.cellT).add(st.cell ? st.cell.life : -1);
    for (const p of st.players) {
      if (!p) { h.add(-1); continue; }
      const s = p.s;
      h.add(s.x).add(s.z).add(s.vx).add(s.vz).add(s.heading).add(s.helm).add(s.invuln);
      h.add(p.hull).add(p.shield).add(p.kills).add(p.deaths).add(p.respawn).add(p.protect).add(p.arms.bank).add(p.arms.rack);
      for (const b of p.bolts) h.add(b.x).add(b.z).add(b.life);
      for (const t of p.torps) h.add(t.x).add(t.z).add(t.vy);
      for (const m of p.sys.mines) h.add(m.x).add(m.z).add(m.fuse);
    }
    return h.hex;
  }

  /** A pilot takes a seat, at the spawn farthest from everyone, protected for a moment. */
  join(seat: number, ship: DuelShipId): void {
    const at = this.farSpawn(seat);
    this.state.players[seat] = newPlayer(ship, at);
    this.events.push({ type: 'join', p: seat }, { type: 'spawn', p: seat, x: at.x, z: at.z });
  }

  /** A pilot leaves: their ship and everything it fired are gone. */
  leave(seat: number): void {
    if (!this.state.players[seat]) return;
    this.state.players[seat] = null;
    for (const p of this.state.players) if (p?.lastBy === seat) p.lastBy = -1;
    this.events.push({ type: 'leave', p: seat });
  }

  /** Advance one step with each seat's controls (an empty seat's are ignored). */
  step(inputs: ReadonlyArray<FlightControls | null>): void {
    const st = this.state, dt = DUEL_STEP;
    this.ids.n = st.ids.n;
    useIds(this.ids);
    st.tick++;
    this.topUp();
    const n = st.players.length;
    // the bots' controls come from the state as the step starts, on every device alike
    const ctl: Array<FlightControls | null> = [];
    for (let i = 0; i < n; i++) ctl.push(i >= MAX_PILOTS && st.players[i] ? botControls(st, this.arena, i, { skill: ARENA_BOT_SKILL }) : inputs[i] ?? null);
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.fly(i, p, ctl[i] ?? IDLE, dt); }
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.fire(i, p, ctl[i] ?? IDLE, dt); }
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.ordnance(i, p, dt); }
    this.respawns(dt);
    this.cells(dt);
    st.ids.n = this.ids.n;
  }

  private rng(): Rng { const r = new Rng(); r.state = this.state.rng; return r; }

  private fly(i: number, p: DuelPlayer, c: FlightControls, dt: number): void {
    if (!p.alive) return;
    const { hull } = duelBuild(p.ship);
    p.protect = Math.max(0, p.protect - dt);
    p.rapid = Math.max(0, p.rapid - dt);
    p.over = Math.max(0, p.over - dt);
    p.fenceT = Math.max(0, p.fenceT - dt);
    p.lastByT += dt;
    p.quiet += dt;
    const d = duelShip(p.ship);
    if (p.quiet > DUEL.shieldDelay && p.shield < d.shield) p.shield = Math.min(d.shield, p.shield + DUEL.shieldRate * dt);
    stepShip(p.s, c, hull, dt);
    // rock is solid: pushed out along the normal, the speed into it lost, a hard knock hurts
    for (const r of this.arena.rocks) {
      const dx = p.s.x - r.x, dz = p.s.z - r.z, dd = dhypot(dx, dz), min = r.r + d.r;
      if (dd >= min || dd < 1e-6) continue;
      const nx = dx / dd, nz = dz / dd;
      p.s.x = r.x + nx * min; p.s.z = r.z + nz * min;
      const into = p.s.vx * nx + p.s.vz * nz;
      if (into < 0) {
        p.s.vx -= into * nx * 1.4; p.s.vz -= into * nz * 1.4;
        if (-into > DUEL.bumpSpeed) { this.events.push({ type: 'rockHit', x: p.s.x, z: p.s.z }); this.hurt(i, p, DUEL.bumpDamage, 'rock', null); }
      }
    }
    // the fence: a wall of laser between the sentinels. Nothing passes; touching it stings and throws the ship back.
    const dd = dhypot(p.s.x, p.s.z), max = this.arena.radius - d.r;
    if (dd > max) {
      const nx = p.s.x / dd, nz = p.s.z / dd;
      p.s.x = nx * max; p.s.z = nz * max;
      const out = p.s.vx * nx + p.s.vz * nz;
      if (out > 0) { p.s.vx -= out * nx * 1.6; p.s.vz -= out * nz * 1.6; }
      if (p.fenceT === 0) {
        p.fenceT = DUEL.fenceGap;
        this.events.push({ type: 'fenceHit', x: nx * this.arena.radius, z: nz * this.arena.radius });
        this.hurt(i, p, DUEL.fenceDamage, 'fence', null);
      }
    }
  }

  /** What seat i's guns and torpedoes can lock: every other ship alive and not rolling. */
  private targets(i: number): Targets {
    const ships: Target[] = [];
    this.state.players.forEach((q, j) => {
      // a ship in a roll cannot be locked: torpedoes lose it, the gunnery computer too
      if (j === i || !q || !q.alive || q.s.invuln > 0) return;
      ships.push({ id: shipId(j), x: q.s.x, y: 0, z: q.s.z, vx: q.s.vx, vz: q.s.vz, r: duelShip(q.ship).r });
    });
    return { ships, boss: null, rocks: [] };
  }

  private fire(i: number, p: DuelPlayer, c: FlightControls, dt: number): void {
    const second = c.torpedo;
    if (!p.alive) { p.held = second; return; }
    const d = duelShip(p.ship), { stats } = duelBuild(p.ship);
    const can = p.protect === 0;
    const mods = { rapid: p.rapid > 0, damage: p.over > 0 ? DUEL.overdrive : 1, drifting: false };
    const press = second && !p.held;
    p.held = second;
    this.scratch.length = 0;
    const nb = p.bolts.length, nt = p.torps.length;
    fireWeapons(p.arms, p.s, { ...c, fire: can && c.fire, torpedo: can && d.second === 'torpedo' && press }, this.targets(i), stats, mods, p.bolts, p.torps, this.scratch, dt);
    if (p.bolts.length > nb) this.events.push({ type: 'shot', p: i, x: p.s.x, z: p.s.z, heading: p.s.heading, n: p.bolts.length - nb });
    if (p.torps.length > nt) this.events.push({ type: 'launch', p: i, x: p.s.x, z: p.s.z, heading: p.s.heading, second: 'torpedo' });
    // mines: one per press, dropped astern, armed after half a second
    p.mineT = Math.max(0, p.mineT - dt);
    if (can && d.second === 'mine' && press && p.mineT === 0 && p.sys.mines.length < stats.mineMax) {
      const hx = dcos(p.s.heading), hz = -dsin(p.s.heading);
      const m: Mine = { id: this.ids.n++, x: p.s.x - hx * (d.r + 1), z: p.s.z - hz * (d.r + 1), vx: p.s.vx * 0.15, vz: p.s.vz * 0.15, life: stats.mineLife, arm: 0.5, fuse: -1, boost: 1 };
      p.sys.mines.push(m);
      p.mineT = DUEL.mineGap;
      this.events.push({ type: 'launch', p: i, x: m.x, z: m.z, heading: p.s.heading, second: 'mine' });
    }
  }

  /** The first other ship (by seat) within `r` of a point, alive and not rolling. */
  private shipAt(i: number, x: number, z: number, pad: number): number {
    const ps = this.state.players;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (j === i || !q || !q.alive) continue;
      if (dhypot(x - q.s.x, z - q.s.z) < duelShip(q.ship).r + pad) return j;
    }
    return -1;
  }

  private ordnance(i: number, p: DuelPlayer, dt: number): void {
    const { stats } = duelBuild(p.ship);
    const targets = this.targets(i);
    const edge = this.arena.radius;
    // lances
    moveBolts(p.bolts, dt, targets);
    for (let k = p.bolts.length - 1; k >= 0; k--) {
      const b = p.bolts[k]!;
      const j = this.shipAt(i, b.x, b.z, 0.25);
      if (j >= 0) {
        const q = this.state.players[j]!;
        if (q.s.invuln > 0) continue; // rolled through it
        p.bolts.splice(k, 1);
        this.hurt(j, q, b.dmg, 'laser', i, b.x, b.z);
        continue;
      }
      if (this.inRock(b.x, b.z, 0)) { p.bolts.splice(k, 1); this.events.push({ type: 'rockHit', x: b.x, z: b.z }); }
      else if (dhypot(b.x, b.z) > edge) p.bolts.splice(k, 1);
    }
    // torpedoes: off near a hull, in rock, at the fence, or when the fuse runs out
    const spent = moveTorpedoes(p.torps, targets, dt);
    for (const t of spent) this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i);
    for (let k = p.torps.length - 1; k >= 0; k--) {
      const t = p.torps[k]!;
      const j = this.shipAt(i, t.x, t.z, DUEL.torpFuse);
      const near = j >= 0 && this.state.players[j]!.s.invuln === 0;
      if (near || this.inRock(t.x, t.z, 0.4) || dhypot(t.x, t.z) > edge) { p.torps.splice(k, 1); this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i); }
    }
    // mines
    if (p.sys.mines.length) {
      const hulls = targets.ships.map((s) => ({ id: s.id, x: s.x, y: 0, z: s.z, r: s.r }));
      for (const m of stepMines(p.sys, stats, hulls, [], dt)) this.blast(m.x, m.z, stats.mineBlast, stats.mineDamage * m.boost, 'mine', i);
    }
  }

  private inRock(x: number, z: number, pad: number): boolean {
    for (const r of this.arena.rocks) if (dhypot(x - r.x, z - r.z) < r.r + pad) return true;
    return false;
  }

  /** A blast hurts every ship in reach but its owner's. */
  private blast(x: number, z: number, r: number, dmg: number, kind: 'torpedo' | 'mine', by: number): void {
    this.events.push({ type: 'boom', x, z, r, kind });
    const ps = this.state.players;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (j === by || !q || !q.alive) continue;
      const d = dhypot(q.s.x - x, q.s.z - z) - duelShip(q.ship).r;
      if (d < r) this.hurt(j, q, dmg * (d < r * 0.5 ? 1 : 0.6), kind, by, x, z);
    }
  }

  private hurt(i: number, p: DuelPlayer, dmg: number, by: 'laser' | 'torpedo' | 'mine' | 'rock' | 'fence', from: number | null, x = p.s.x, z = p.s.z): void {
    if (!p.alive || p.protect > 0 || p.s.invuln > 0) return;
    p.quiet = 0;
    if (from !== null && from !== i) { p.lastBy = from; p.lastByT = 0; }
    const soak = Math.min(p.shield, dmg);
    p.shield -= soak;
    p.hull -= dmg - soak;
    this.events.push({ type: 'hit', p: i, x, z, dmg, shield: soak >= dmg, by, from: from ?? -1 });
    if (p.hull > 0) return;
    p.hull = 0;
    p.alive = false;
    p.respawn = DUEL.respawn;
    p.deaths++;
    p.streak = 0;
    p.bolts.length = 0;
    p.torps.length = 0;
    // knocked out on rock or the fence: the kill goes to whoever hit last, if lately
    const credit = from !== null && from !== i ? from : p.lastBy >= 0 && p.lastByT < DUEL.creditFor ? p.lastBy : null;
    const killer = credit === null ? null : this.state.players[credit];
    if (killer) {
      killer.kills++;
      killer.streak++;
      killer.best = Math.max(killer.best, killer.streak);
    }
    this.events.push({ type: 'kill', p: i, by: killer ? credit : null, x: p.s.x, z: p.s.z, streak: killer?.streak ?? 0 });
  }

  /** The spawn farthest from every other ship (its nearest one). */
  private farSpawn(seat: number): DuelSpawn {
    let best = this.arena.spawns[0]!, bd = -1;
    for (const s of this.arena.spawns) {
      let near = Infinity;
      this.state.players.forEach((q, j) => { if (q && j !== seat && q.alive) near = Math.min(near, dhypot(s.x - q.s.x, s.z - q.s.z)); });
      if (near > bd) { bd = near; best = s; }
    }
    return best;
  }

  private respawns(dt: number): void {
    const st = this.state;
    for (let i = 0; i < st.players.length; i++) {
      const p = st.players[i];
      if (!p || p.alive) continue;
      p.respawn -= dt;
      if (p.respawn > 0) continue;
      const at = this.farSpawn(i);
      const np = newPlayer(p.ship, at);
      np.kills = p.kills; np.deaths = p.deaths; np.best = p.best; np.sys.mines = p.sys.mines;
      st.players[i] = np;
      this.events.push({ type: 'spawn', p: i, x: at.x, z: at.z });
    }
  }

  private cells(dt: number): void {
    const st = this.state;
    if (st.cell) {
      st.cell.life -= dt;
      for (let i = 0; i < st.players.length; i++) {
        const p = st.players[i];
        if (!st.cell || !p || !p.alive || dhypot(p.s.x - st.cell.x, p.s.z - st.cell.z) > DUEL.cellR + duelShip(p.ship).r) continue;
        this.take(i, p, st.cell.kind);
        st.cell = null;
      }
      if (st.cell && st.cell.life <= 0) st.cell = null;
      return;
    }
    st.cellT -= dt;
    if (st.cellT > 0) return;
    const rng = this.rng();
    // near the middle, clear of rock
    let x = 0, z = 0;
    for (let k = 0; k < 20; k++) {
      const a = rng.next() * Math.PI * 2, d = rng.next() * 30;
      x = dcos(a) * d; z = dsin(a) * d;
      if (!this.inRock(x, z, 4)) break;
    }
    st.rng = rng.state;
    const kind = CELL_ORDER[st.cellN % CELL_ORDER.length]!;
    st.cell = { kind, x, z, life: DUEL.cellLife };
    st.cellN++;
    st.cellT = DUEL.cellEvery;
    this.events.push({ type: 'cell', kind, x, z });
  }

  private take(i: number, p: DuelPlayer, kind: CellKind): void {
    const d = duelShip(p.ship);
    if (kind === 'rapid') p.rapid = DUEL.rapidFor;
    else if (kind === 'overdrive') p.over = DUEL.overdriveFor;
    else if (kind === 'shield') p.shield = d.shield;
    else p.hull = Math.min(d.hull, p.hull + d.hull * 0.4);
    this.events.push({ type: 'cellTaken', p: i, kind });
  }
}

/** The angle from one ship to a point, and how far it is off the nose: shared by the bot and the HUD's edge marker. */
export function bearing(s: ShipState, x: number, z: number): { d: number; off: number } {
  const dx = x - s.x, dz = z - s.z;
  return { d: dhypot(dx, dz), off: angleDelta(s.heading, datan2(-dz, dx)) };
}
