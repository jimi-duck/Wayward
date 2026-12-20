import { ARENA, ARENA_BOT_SKILL, ARMIES, armiesOf, BATTLE, BOT_SLOTS, CELL_ORDER, DUEL, duelShip, MAX_PILOTS, SHIP_SLOTS, shipFor, SIDE_MAX, type ArmyId, type CellKind, type DuelShipId } from '../../content/duel';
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

// ── the Duel: a battle between two armies ─────────────────────────────────
// Two sides of up to seven ships in a rock arena fenced by sentinels, each flown by a player or a bot
// (sim/duel/bot.ts). A kill is a point for the killer's side; so is every spell of holding the relay in the middle.
// The first side to the goal wins, and after a short break the next battle starts (docs/DUEL.md). Points of your own
// open the bigger ships of your army as you earn them. It borrows the player's own flight model and guns, and nothing
// else of the story World: the whole state is plain data (`DuelState`), so a copy of it is a snapshot, which is what
// rollback (sim/duel/rollback.ts) rewinds to. Every random number comes from the state's own generator and every id
// from its own sequence, so devices fed the same controls reach the same bits (core/dmath.ts, `checksum`).
//
// Pilots sit in seats 0 to 7 (the room's); bots after them, three places a side. `players[seat]` is null for an empty
// seat. A pilot joins (`join`) or leaves (`leave`) between steps.

export const DUEL_STEP = 1 / 60;

export interface DuelPlayer {
  ship: DuelShipId;
  /** 0 or 1: the side, by its army (`DuelState.armies`). */
  team: number;
  /** Points this battle (kills, relay captures): they open the bigger ships (content/duel.ts UNLOCK). */
  points: number;
  /** Ghost roll: seconds left unseen. */
  ghost: number;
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
  /** Bots keep each side at this many ships, and leave as pilots arrive (0: no bots). */
  fill: number;
  /** Points that win a battle. */
  goal: number;
  cell: DuelCell | null;
  /** Seconds until the next cell drop, and how many have dropped. */
  cellT: number;
  cellN: number;
  /** The two armies, side 0 and side 1, and their points this battle. */
  armies: [ArmyId, ArmyId];
  score: [number, number];
  /** The relay: -1 side 0 holds it fully, +1 side 1 does, 0 nobody; who holds it (-1 nobody), seconds towards its next point,
   *  and who is in its reach now (-1 nobody, 0 or 1 one side, 2 both: contested). */
  relay: { bal: number; owner: number; held: number; in: number };
  /** The winning side while the break between battles runs (-1 while a battle is on), and seconds of break left. */
  won: number;
  breakT: number;
  /** Battles fought in this arena. */
  battle: number;
}

export interface DuelRock { id: number; x: number; z: number; r: number; }
export interface DuelSpawn { x: number; z: number; heading: number; }

/** What never changes in a duel: built from the seed, the same on every device. */
export interface DuelArena { seed: number; rocks: readonly DuelRock[]; /** Each side's spawns: side 0 west, side 1 east. */ spawns: readonly [readonly DuelSpawn[], readonly DuelSpawn[]]; radius: number; }

/** A step's controls: the flight controls, nothing else. */
export type DuelControls = FlightControls;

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
  | { type: 'unlock'; p: number; ship: DuelShipId }
  | { type: 'relay'; side: number; was: number }
  | { type: 'relayLost'; side: number }
  | { type: 'won'; side: number }
  | { type: 'battle'; n: number }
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

/** Lay out the arena from the seed: rock in a band, each side's spawns on its half of a ring, every spawn kept clear,
 *  and the relay's reach in the middle clear too. */
export function makeArena(seed: number): DuelArena {
  const rng = new Rng(seed ^ 0x5eed);
  const sides: [DuelSpawn[], DuelSpawn[]] = [[], []];
  for (let side = 0; side < 2; side++) {
    const home = side === 0 ? Math.PI : 0;
    for (let i = 0; i < ARENA.spawns; i++) {
      const a = home + (i / (ARENA.spawns - 1) - 0.5) * 2 * ARENA.spawnArc;
      const x = dcos(a) * ARENA.spawnRing, z = dsin(a) * ARENA.spawnRing;
      // facing the middle
      sides[side]!.push({ x, z, heading: datan2(z, -x) });
    }
  }
  const all = [...sides[0], ...sides[1]];
  const rocks: DuelRock[] = [];
  let id = 1, tries = 0;
  while (rocks.length < ARENA.rocks && tries++ < 6000) {
    const a = rng.next() * Math.PI * 2;
    // even over the band's area, not bunched in the middle
    const d = Math.sqrt(ARENA.rockInner ** 2 + rng.next() * (ARENA.rockOuter ** 2 - ARENA.rockInner ** 2));
    const r = ARENA.rockMin + rng.next() * rng.next() * (ARENA.rockMax - ARENA.rockMin);
    const x = dcos(a) * d, z = dsin(a) * d;
    if (dhypot(x, z) < BATTLE.relayR + r + 14) continue;
    if (all.some((s) => dhypot(s.x - x, s.z - z) < ARENA.spawnClear + r)) continue;
    if (rocks.some((o) => dhypot(o.x - x, o.z - z) < o.r + r + 6)) continue;
    rocks.push({ id: id++, x, z, r });
  }
  return { seed, rocks, spawns: sides, radius: ARENA.radius };
}

function newPlayer(ship: DuelShipId, team: number, at: DuelSpawn): DuelPlayer {
  const d = duelShip(ship), { stats } = duelBuild(ship);
  const s = newShip();
  s.x = at.x; s.z = at.z; s.heading = at.heading;
  return {
    ship, team, points: 0, ghost: 0, s, arms: newArms(stats), sys: newSystems(), bolts: [], torps: [],
    hull: d.hull, shield: d.shield, quiet: 0, alive: true, respawn: 0, protect: DUEL.protect,
    kills: 0, deaths: 0, streak: 0, best: 0, mineT: 0, rapid: 0, over: 0, held: false, lastBy: -1, lastByT: 0, fenceT: 0,
  };
}

/** A battle from the seed, with a ship in each seat given (null or missing: empty). The armies come from the ships
 *  (content/duel.ts armiesOf); each pilot starts on its army's side, spread over the side's spawns. */
export function newDuel(seed: number, ships: ReadonlyArray<DuelShipId | null>, fill = 0, goal: number = BATTLE.goal): DuelState {
  const arena = makeArena(seed);
  const armies = armiesOf(ships.slice(0, MAX_PILOTS));
  const players: Array<DuelPlayer | null> = [];
  const k = [0, 0];
  for (let i = 0; i < SHIP_SLOTS; i++) {
    const ship = i < MAX_PILOTS ? ships[i] ?? null : null;
    if (!ship) { players.push(null); continue; }
    // the same rule as a join (sideFor) and the arena's (worker/duel.ts)
    let team = armies.indexOf(duelShip(ship).army);
    if (team < 0 || k[team]! >= SIDE_MAX) team = k[0]! <= k[1]! ? 0 : 1;
    const spawns = arena.spawns[team]!;
    players.push(newPlayer(ARMIES[armies[team]!].ships[0], team, spawns[(k[team]!++ * 2 + 2) % spawns.length]!));
  }
  return {
    tick: 0, ids: { n: 10_000 }, rng: (seed * 2654435761) >>> 0, players, fill, goal, cell: null, cellT: DUEL.cellFirst, cellN: 0,
    armies, score: [0, 0], relay: { bal: 0, owner: -1, held: 0, in: -1 }, won: -1, breakT: 0, battle: 1,
  };
}

const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
/** A seat's ship id in the weapons' target lists (negative, clear of the state's own ids). */
const shipId = (seat: number): number => -1 - seat;

/** One battle: the arena, the state, and the step. */
export class DuelWorld {
  readonly arena: DuelArena;
  state: DuelState;
  /** What happened in the last step, for the renderer and the HUD. Drained by whoever reads it. */
  events: DuelEvent[] = [];
  private readonly ids = new Ids();
  private readonly scratch: GameEvent[] = [];

  constructor(seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: DuelState, fill = 0, goal: number = BATTLE.goal) {
    this.arena = makeArena(seed);
    this.state = state ?? newDuel(seed, ships, fill, goal);
  }

  /** A place past the pilots' seats: a bot flies it. */
  static isBot(i: number): boolean { return i >= MAX_PILOTS; }
  /** The side a bot place belongs to: the first half of the places side 0, the rest side 1. */
  static botSide(i: number): number { return i - MAX_PILOTS < BOT_SLOTS / 2 ? 0 : 1; }

  /** Pilots (not bots) on each side. */
  pilotsOn(): [number, number] {
    const n: [number, number] = [0, 0];
    for (let i = 0; i < MAX_PILOTS; i++) { const p = this.state.players[i]; if (p) n[p.team]!++; }
    return n;
  }

  /** Bots come and go so each side holds `fill` ships: the newest leaves first. Runs inside the step, so every device
   *  that steps the same state agrees on it. */
  private topUp(): void {
    const st = this.state;
    if (!st.fill) return;
    const pilots = this.pilotsOn(), half = BOT_SLOTS / 2;
    for (let side = 0; side < 2; side++) {
      const from = MAX_PILOTS + side * half, to = from + half;
      const want = Math.max(0, Math.min(half, st.fill - pilots[side]!));
      let bots = 0;
      for (let i = from; i < to; i++) if (st.players[i]) bots++;
      for (let i = to - 1; i >= from && bots > want; i--) if (st.players[i]) { this.leave(i); bots--; }
      for (let i = from; i < to && bots < want; i++) {
        if (st.players[i]) continue;
        this.join(i, ARMIES[st.armies[side]!].ships[0]);
        bots++;
      }
    }
  }

  get time(): number { return this.state.tick * DUEL_STEP; }

  /** Seats with a ship in them. */
  get seats(): number[] { const out: number[] = []; this.state.players.forEach((p, i) => { if (p) out.push(i); }); return out; }

  /** A copy of the state to come back to. */
  snapshot(): DuelState { return structuredClone(this.state); }
  restore(s: DuelState): void { this.state = structuredClone(s); }

  /** The state's exact bits, hashed: two devices that agree here are in the same battle. */
  checksum(): string {
    const h = new BitsHash(), st = this.state;
    h.add(st.tick).add(st.rng).add(st.ids.n).add(st.cellT).add(st.cell ? st.cell.life : -1);
    h.add(st.score[0]).add(st.score[1]).add(st.relay.bal).add(st.relay.owner).add(st.relay.held).add(st.won).add(st.breakT).add(st.battle).add(st.goal).add(st.fill);
    for (const p of st.players) {
      if (!p) { h.add(-1); continue; }
      const s = p.s;
      h.add(s.x).add(s.z).add(s.vx).add(s.vz).add(s.heading).add(s.helm).add(s.invuln).add(p.team).add(p.points).add(p.ghost);
      h.add(p.hull).add(p.shield).add(p.kills).add(p.deaths).add(p.respawn).add(p.protect).add(p.arms.bank).add(p.arms.rack);
      for (const b of p.bolts) h.add(b.x).add(b.z).add(b.life);
      for (const t of p.torps) h.add(t.x).add(t.z).add(t.vy);
      for (const m of p.sys.mines) h.add(m.x).add(m.z).add(m.fuse);
    }
    return h.hex;
  }

  /** The side a newcomer flying this ship goes to: its army's, unless that side is full or the army isn't in this
   *  battle; then the side with fewer pilots. A bot's place decides its side. */
  private sideFor(seat: number, ship: DuelShipId): number {
    if (DuelWorld.isBot(seat)) return DuelWorld.botSide(seat);
    const n = this.pilotsOn(), mine = this.state.armies.indexOf(duelShip(ship).army);
    if (mine >= 0 && n[mine]! < SIDE_MAX) return mine;
    return n[0]! <= n[1]! ? 0 : 1;
  }

  /** A pilot takes a seat on its side, in the army's first ship, at the side's spawn farthest from the enemy. */
  join(seat: number, ship: DuelShipId): void {
    const team = this.sideFor(seat, ship);
    const at = this.farSpawn(seat, team);
    this.state.players[seat] = newPlayer(ARMIES[this.state.armies[team]!].ships[0], team, at);
    if (this.state.won >= 0) this.state.players[seat]!.protect = this.state.breakT;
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
  step(inputs: ReadonlyArray<DuelControls | null>): void {
    const st = this.state, dt = DUEL_STEP;
    this.ids.n = st.ids.n;
    useIds(this.ids);
    st.tick++;
    this.topUp();
    const n = st.players.length;
    // the bots' controls come from the state as the step starts, on every device alike
    const ctl: Array<DuelControls | null> = [];
    for (let i = 0; i < n; i++) ctl.push(i >= MAX_PILOTS && st.players[i] ? botControls(st, this.arena, i, { skill: ARENA_BOT_SKILL }) : inputs[i] ?? null);
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.fly(i, p, ctl[i] ?? IDLE, dt); }
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.fire(i, p, ctl[i] ?? IDLE, dt); }
    for (let i = 0; i < n; i++) { const p = st.players[i]; if (p) this.ordnance(i, p, dt); }
    this.respawns(dt);
    this.cells(dt);
    this.relay(dt);
    this.battle(dt);
    st.ids.n = this.ids.n;
  }

  private rng(): Rng { const r = new Rng(); r.state = this.state.rng; return r; }

  private fly(i: number, p: DuelPlayer, c: FlightControls, dt: number): void {
    if (!p.alive) return;
    const { hull, stats } = duelBuild(p.ship);
    p.protect = Math.max(0, p.protect - dt);
    p.rapid = Math.max(0, p.rapid - dt);
    p.over = Math.max(0, p.over - dt);
    p.fenceT = Math.max(0, p.fenceT - dt);
    p.ghost = Math.max(0, p.ghost - dt);
    p.lastByT += dt;
    p.quiet += dt;
    const d = duelShip(p.ship);
    const bulwark = d.trait === 'bulwark';
    if (p.quiet > DUEL.shieldDelay * (bulwark ? 0.5 : 1) && p.shield < d.shield) p.shield = Math.min(d.shield, p.shield + DUEL.shieldRate * (bulwark ? 1.6 : 1) * dt);
    else if (d.trait === 'regrow' && p.quiet > DUEL.shieldDelay && p.hull < d.hull) p.hull = Math.min(d.hull, p.hull + DUEL.regrowRate * dt);
    const rolling = p.s.rollT >= 0;
    stepShip(p.s, c, hull, dt);
    if (!rolling && p.s.rollT >= 0) {
      // a roll starts: the traits that ride on it
      if (d.trait === 'flush' && p.arms.rack < stats.torpRack) p.arms.rack++;
      if (d.trait === 'ghost') p.ghost = DUEL.ghostFor;
    }
    // rock is solid: pushed out along the normal, the speed into it lost, a hard knock hurts
    for (const r of this.arena.rocks) {
      const dx = p.s.x - r.x, dz = p.s.z - r.z, dd = dhypot(dx, dz), min = r.r + d.r;
      if (dd >= min || dd < 1e-6) continue;
      const nx = dx / dd, nz = dz / dd;
      p.s.x = r.x + nx * min; p.s.z = r.z + nz * min;
      const into = p.s.vx * nx + p.s.vz * nz;
      if (into < 0) {
        p.s.vx -= into * nx * 1.4; p.s.vz -= into * nz * 1.4;
        if (-into > DUEL.bumpSpeed) { this.events.push({ type: 'rockHit', x: p.s.x, z: p.s.z }); if (!bulwark) this.hurt(i, p, DUEL.bumpDamage, 'rock', null); }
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
        if (!bulwark) this.hurt(i, p, DUEL.fenceDamage, 'fence', null);
      }
    }
  }

  /** What seat i's guns and torpedoes can lock: every enemy ship alive, not rolling and not ghosted. */
  private targets(i: number): Targets {
    const ships: Target[] = [];
    const me = this.state.players[i];
    this.state.players.forEach((q, j) => {
      // a ship in a roll cannot be locked: torpedoes lose it, the gunnery computer too
      if (j === i || !q || !q.alive || q.s.invuln > 0 || q.ghost > 0 || q.team === me?.team) return;
      ships.push({ id: shipId(j), x: q.s.x, y: 0, z: q.s.z, vx: q.s.vx, vz: q.s.vz, r: duelShip(q.ship).r });
    });
    return { ships, boss: null, rocks: [] };
  }

  private fire(i: number, p: DuelPlayer, c: FlightControls, dt: number): void {
    const second = c.torpedo;
    if (!p.alive) { p.held = second; return; }
    const d = duelShip(p.ship), { stats } = duelBuild(p.ship);
    const can = p.protect === 0 && this.state.won < 0;
    const mods = { rapid: p.rapid > 0, damage: p.over > 0 ? DUEL.overdrive : 1, drifting: false };
    const press = second && !p.held;
    p.held = second;
    this.scratch.length = 0;
    const nb = p.bolts.length, nt = p.torps.length;
    fireWeapons(p.arms, p.s, { ...c, fire: can && c.fire, torpedo: can && d.second === 'torpedo' && press }, this.targets(i), stats, mods, p.bolts, p.torps, this.scratch, dt);
    if (p.bolts.length > nb) { p.ghost = 0; this.events.push({ type: 'shot', p: i, x: p.s.x, z: p.s.z, heading: p.s.heading, n: p.bolts.length - nb }); }
    if (p.torps.length > nt) { p.ghost = 0; this.events.push({ type: 'launch', p: i, x: p.s.x, z: p.s.z, heading: p.s.heading, second: 'torpedo' }); }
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

  /** The first enemy ship (by seat) within `r` of a point, alive. Friendly fire passes through. */
  private shipAt(i: number, x: number, z: number, pad: number): number {
    const ps = this.state.players, team = ps[i]?.team;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (j === i || !q || !q.alive || q.team === team) continue;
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
    // torpedoes: off near an enemy hull, in rock, at the fence, or when the fuse runs out
    const spent = moveTorpedoes(p.torps, targets, dt);
    for (const t of spent) this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i);
    for (let k = p.torps.length - 1; k >= 0; k--) {
      const t = p.torps[k]!;
      const j = this.shipAt(i, t.x, t.z, DUEL.torpFuse);
      const near = j >= 0 && this.state.players[j]!.s.invuln === 0;
      if (near || this.inRock(t.x, t.z, 0.4) || dhypot(t.x, t.z) > edge) { p.torps.splice(k, 1); this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i); }
    }
    // mines: set off by enemies only (the target list), and hurt only them
    if (p.sys.mines.length) {
      const hulls = targets.ships.map((s) => ({ id: s.id, x: s.x, y: 0, z: s.z, r: s.r }));
      for (const m of stepMines(p.sys, stats, hulls, [], dt)) this.blast(m.x, m.z, stats.mineBlast, stats.mineDamage * m.boost, 'mine', i);
    }
  }

  private inRock(x: number, z: number, pad: number): boolean {
    for (const r of this.arena.rocks) if (dhypot(x - r.x, z - r.z) < r.r + pad) return true;
    return false;
  }

  /** A blast hurts every enemy ship in reach; its own side flies through it. */
  private blast(x: number, z: number, r: number, dmg: number, kind: 'torpedo' | 'mine', by: number): void {
    this.events.push({ type: 'boom', x, z, r, kind });
    const ps = this.state.players, team = ps[by]?.team ?? -1;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (j === by || !q || !q.alive || q.team === team) continue;
      const d = dhypot(q.s.x - x, q.s.z - z) - duelShip(q.ship).r;
      if (d < r) this.hurt(j, q, dmg * (d < r * 0.5 ? 1 : 0.6), kind, by, x, z);
    }
  }

  private hurt(i: number, p: DuelPlayer, dmg: number, by: 'laser' | 'torpedo' | 'mine' | 'rock' | 'fence', from: number | null, x = p.s.x, z = p.s.z): void {
    if (!p.alive || p.protect > 0 || p.s.invuln > 0 || this.state.won >= 0) return;
    p.quiet = 0;
    if (from !== null && from !== i) { p.lastBy = from; p.lastByT = 0; }
    const soak = Math.min(p.shield, dmg);
    p.shield -= soak;
    p.hull -= dmg - soak;
    this.events.push({ type: 'hit', p: i, x, z, dmg, shield: soak >= dmg, by, from: from ?? -1 });
    if (p.hull > 0) return;
    p.hull = 0;
    p.alive = false;
    const sc = this.state.score, behind = sc[1 - p.team as 0 | 1] - sc[p.team as 0 | 1] >= DUEL.behindBy;
    p.respawn = behind ? DUEL.respawnBehind : DUEL.respawn;
    p.deaths++;
    p.streak = 0;
    p.ghost = 0;
    p.bolts.length = 0;
    p.torps.length = 0;
    // knocked out on rock or the fence: the kill goes to whoever hit last, if lately
    const credit = from !== null && from !== i ? from : p.lastBy >= 0 && p.lastByT < DUEL.creditFor ? p.lastBy : null;
    const killer = credit === null ? null : this.state.players[credit];
    const scored = !!killer && killer.team !== p.team;
    if (killer && scored) {
      killer.kills++;
      killer.streak++;
      killer.best = Math.max(killer.best, killer.streak);
      this.state.score[killer.team as 0 | 1]++;
      this.earn(credit!, killer, 1);
    }
    this.events.push({ type: 'kill', p: i, by: scored ? credit : null, x: p.s.x, z: p.s.z, streak: killer?.streak ?? 0 });
  }

  /** Points of a pilot's own: past a step on the ladder, the next ship is theirs at once, at the same share of hull. */
  private earn(i: number, p: DuelPlayer, n: number): void {
    p.points += n;
    const next = shipFor(this.state.armies[p.team]!, p.points);
    if (next === p.ship || duelShip(next).tier < duelShip(p.ship).tier) return;
    const was = duelShip(p.ship), d = duelShip(next), { stats } = duelBuild(next);
    const share = p.alive ? Math.max(0.5, p.hull / was.hull) : 1;
    p.ship = next;
    p.hull = d.hull * share;
    p.shield = d.shield;
    const bank = p.arms.bank;
    p.arms = newArms(stats);
    p.arms.bank = Math.min(stats.bankMax, bank);
    if (!stats.mines) p.sys.mines.length = 0;
    this.events.push({ type: 'unlock', p: i, ship: next });
  }

  /** The spawn on a side farthest from every enemy ship (its nearest one). */
  private farSpawn(seat: number, team: number): DuelSpawn {
    const spawns = this.arena.spawns[team]!;
    let best = spawns[0]!, bd = -1;
    for (const s of spawns) {
      let near = Infinity;
      this.state.players.forEach((q, j) => { if (q && j !== seat && q.alive) near = Math.min(near, dhypot(s.x - q.s.x, s.z - q.s.z) * (q.team === team ? 4 : 1)); });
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
      this.respawn(i, p);
    }
  }

  private respawn(i: number, p: DuelPlayer): void {
    const at = this.farSpawn(i, p.team);
    const np = newPlayer(shipFor(this.state.armies[p.team]!, p.points), p.team, at);
    np.kills = p.kills; np.deaths = p.deaths; np.best = p.best; np.points = p.points;
    if (duelShip(np.ship).second === 'mine') np.sys.mines = p.sys.mines;
    this.state.players[i] = np;
    this.events.push({ type: 'spawn', p: i, x: at.x, z: at.z });
  }

  /** The relay in the middle: one side alone in its reach turns it its way; both there, it holds still. The side that
   *  holds it scores a point every `BATTLE.every` seconds. */
  private relay(dt: number): void {
    const st = this.state, r = st.relay;
    if (st.won >= 0) return;
    const inside = [0, 0];
    st.players.forEach((p) => { if (p?.alive && dhypot(p.s.x, p.s.z) < BATTLE.relayR) inside[p.team]!++; });
    r.in = inside[0]! && inside[1]! ? 2 : inside[0]! ? 0 : inside[1]! ? 1 : -1;
    const rate = dt / BATTLE.capture;
    const was = r.owner;
    if (r.in === 0 || r.in === 1) {
      // the side present pulls it its way, quicker with more ships (up to twice as quick)
      const k = Math.min(2, 1 + (inside[r.in]! - 1) * 0.5);
      r.bal = r.in === 0 ? Math.max(-1, r.bal - rate * k) : Math.min(1, r.bal + rate * k);
    } else if (r.in === -1) {
      // left alone it settles back to whoever holds it, or to nobody
      const home = r.owner === 0 ? -1 : r.owner === 1 ? 1 : 0;
      r.bal = r.bal < home ? Math.min(home, r.bal + rate * 0.5) : Math.max(home, r.bal - rate * 0.5);
    }
    if (r.owner === 0 && r.bal >= 0) r.owner = -1;
    if (r.owner === 1 && r.bal <= 0) r.owner = -1;
    if (r.owner !== was) { this.events.push({ type: 'relayLost', side: was }); r.held = 0; }
    if (r.owner === -1 && (r.bal <= -1 || r.bal >= 1)) {
      r.owner = r.bal < 0 ? 0 : 1;
      r.held = 0;
      this.events.push({ type: 'relay', side: r.owner, was });
      // the pilots who took it earn towards their next ship
      st.players.forEach((p, i) => { if (p?.alive && p.team === r.owner && dhypot(p.s.x, p.s.z) < BATTLE.relayR) this.earn(i, p, BATTLE.capturePoints); });
    }
    if (r.owner >= 0) {
      r.held += dt;
      if (r.held >= BATTLE.every) { r.held -= BATTLE.every; st.score[r.owner as 0 | 1]++; }
    }
  }

  /** The end of a battle, the break, and the next one. */
  private battle(dt: number): void {
    const st = this.state;
    if (st.won < 0) {
      const side = st.score[0] >= st.goal ? 0 : st.score[1] >= st.goal ? 1 : -1;
      if (side < 0) return;
      st.won = side;
      st.breakT = BATTLE.breakFor;
      for (const p of st.players) if (p) { p.bolts.length = 0; p.torps.length = 0; p.sys.mines.length = 0; }
      this.events.push({ type: 'won', side });
      return;
    }
    st.breakT -= dt;
    if (st.breakT > 0) return;
    // the next battle: points, kills and the relay start over; everyone back home in their army's first ship
    st.won = -1; st.breakT = 0; st.battle++;
    st.score = [0, 0];
    st.relay = { bal: 0, owner: -1, held: 0, in: -1 };
    st.cell = null; st.cellT = DUEL.cellFirst;
    for (let i = 0; i < st.players.length; i++) {
      const p = st.players[i];
      if (!p) continue;
      p.points = 0; p.kills = 0; p.deaths = 0; p.best = 0; p.streak = 0; p.sys.mines.length = 0;
      this.respawn(i, p);
    }
    this.events.push({ type: 'battle', n: st.battle });
  }

  private cells(dt: number): void {
    const st = this.state;
    if (st.won >= 0) return;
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
    // out in the field, north or south of the middle (each side as near), clear of rock
    let x = 0, z = 0;
    for (let k = 0; k < 30; k++) {
      x = (rng.next() - 0.5) * 120;
      z = (rng.next() < 0.5 ? -1 : 1) * (90 + rng.next() * 140);
      if (!this.inRock(x, z, 5)) break;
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
