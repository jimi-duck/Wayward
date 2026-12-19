import { ARENA, CELL_ORDER, DUEL, duelShip, type CellKind, type DuelShipId } from '../../content/duel';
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
import { fireWeapons, moveBolts, moveTorpedoes, newArms, type Arms, type Bolt, type Targets, type Torpedo } from '../weapons';

// ── the Duel ───────────────────────────────────────────────────────────────
// Two ships in a rock arena, each flown by a player (or the bot, sim/duel/bot.ts),
// fighting until one of them leaves (docs/DUEL.md). It borrows the player's own
// flight model and guns, and nothing else of the story World: the whole state
// is plain data (`DuelState`), so a copy of it is a snapshot, which is what
// rollback netcode (step 3) rewinds to. Every random number comes from the
// state's own generator and every id from its own sequence, so two devices fed
// the same controls reach the same bits (core/dmath.ts, `checksum`).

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
}

export interface DuelCell { kind: CellKind; x: number; z: number; life: number; }

/** Everything that changes. A structuredClone of it is a full snapshot. */
export interface DuelState {
  tick: number;
  ids: { n: number };
  rng: number;
  players: [DuelPlayer, DuelPlayer];
  cell: DuelCell | null;
  /** Seconds until the next cell drop, and how many have dropped. */
  cellT: number;
  cellN: number;
}

export interface DuelRock { id: number; x: number; z: number; r: number; }
export interface DuelSpawn { x: number; z: number; heading: number; }

/** What never changes in a duel: built from the seed, the same on both devices. */
export interface DuelArena { seed: number; rocks: readonly DuelRock[]; spawns: readonly DuelSpawn[]; radius: number; }

export type DuelEvent =
  | { type: 'shot'; p: 0 | 1; x: number; z: number; heading: number; /** Lances fired. */ n: number }
  | { type: 'launch'; p: 0 | 1; x: number; z: number; heading: number; second: 'torpedo' | 'mine' }
  | { type: 'hit'; p: 0 | 1; x: number; z: number; dmg: number; shield: boolean; by: 'laser' | 'torpedo' | 'mine' | 'rock' }
  | { type: 'boom'; x: number; z: number; r: number; kind: 'torpedo' | 'mine' }
  | { type: 'kill'; p: 0 | 1; by: 0 | 1 | null; x: number; z: number; streak: number }
  | { type: 'spawn'; p: 0 | 1; x: number; z: number }
  | { type: 'cell'; kind: CellKind; x: number; z: number }
  | { type: 'cellTaken'; p: 0 | 1; kind: CellKind }
  | { type: 'rockHit'; x: number; z: number };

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
    kills: 0, deaths: 0, streak: 0, best: 0, mineT: 0, rapid: 0, over: 0, held: false,
  };
}

export function newDuel(seed: number, ships: [DuelShipId, DuelShipId]): DuelState {
  const arena = makeArena(seed);
  // the two start opposite each other
  const a = arena.spawns[0]!, b = arena.spawns[Math.floor(arena.spawns.length / 2)]!;
  return {
    tick: 0, ids: { n: 10_000 }, rng: (seed * 2654435761) >>> 0,
    players: [newPlayer(ships[0], a), newPlayer(ships[1], b)],
    cell: null, cellT: DUEL.cellFirst, cellN: 0,
  };
}

const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
const PLAYER_ID = [-1, -2] as const;

/** One duel: the arena, the state, and the step. */
export class DuelWorld {
  readonly arena: DuelArena;
  state: DuelState;
  /** What happened in the last step, for the renderer and the HUD. Drained by whoever reads it. */
  events: DuelEvent[] = [];
  private readonly ids = new Ids();
  private readonly scratch: GameEvent[] = [];

  constructor(seed: number, ships: [DuelShipId, DuelShipId], state?: DuelState) {
    this.arena = makeArena(seed);
    this.state = state ?? newDuel(seed, ships);
  }

  get time(): number { return this.state.tick * DUEL_STEP; }

  /** A copy of the state to come back to. */
  snapshot(): DuelState { return structuredClone(this.state); }
  restore(s: DuelState): void { this.state = structuredClone(s); }

  /** The state's exact bits, hashed: two devices that agree here are in the same duel. */
  checksum(): string {
    const h = new BitsHash(), st = this.state;
    h.add(st.tick).add(st.rng).add(st.ids.n).add(st.cellT).add(st.cell ? st.cell.life : -1);
    for (const p of st.players) {
      const s = p.s;
      h.add(s.x).add(s.z).add(s.vx).add(s.vz).add(s.heading).add(s.helm).add(s.invuln);
      h.add(p.hull).add(p.shield).add(p.kills).add(p.deaths).add(p.respawn).add(p.protect).add(p.arms.bank).add(p.arms.rack);
      for (const b of p.bolts) h.add(b.x).add(b.z).add(b.life);
      for (const t of p.torps) h.add(t.x).add(t.z).add(t.vy);
      for (const m of p.sys.mines) h.add(m.x).add(m.z).add(m.fuse);
    }
    return h.hex;
  }

  /** Advance one step with both players' controls. */
  step(inputs: readonly [FlightControls, FlightControls]): void {
    const st = this.state, dt = DUEL_STEP;
    this.ids.n = st.ids.n;
    useIds(this.ids);
    st.tick++;
    const [p0, p1] = st.players;

    for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) this.fly(i, st.players[i], inputs[i] ?? IDLE, dt);
    for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) this.fire(i, st.players[i], st.players[i === 0 ? 1 : 0], inputs[i] ?? IDLE, dt);
    for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) this.ordnance(i, st.players[i], st.players[i === 0 ? 1 : 0], dt);
    this.respawns(dt);
    this.cells(dt);
    void p0; void p1;
    st.ids.n = this.ids.n;
  }

  private rng(): Rng { const r = new Rng(); r.state = this.state.rng; return r; }

  private fly(i: 0 | 1, p: DuelPlayer, c: FlightControls, dt: number): void {
    if (!p.alive) return;
    const { hull } = duelBuild(p.ship);
    p.protect = Math.max(0, p.protect - dt);
    p.rapid = Math.max(0, p.rapid - dt);
    p.over = Math.max(0, p.over - dt);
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
    // the edge pushes back
    const out = dhypot(p.s.x, p.s.z) - this.arena.radius;
    if (out > 0) {
      const k = (ARENA.edgePush * out * dt) / (out + this.arena.radius);
      p.s.vx -= p.s.x * k; p.s.vz -= p.s.z * k;
    }
  }

  private targets(foe: DuelPlayer, i: 0 | 1): Targets {
    // a ship in a roll cannot be locked: torpedoes lose it, the gunnery computer too
    if (!foe.alive || foe.s.invuln > 0) return { ships: [], boss: null, rocks: [] };
    const s = foe.s;
    return { ships: [{ id: PLAYER_ID[i === 0 ? 1 : 0], x: s.x, y: 0, z: s.z, vx: s.vx, vz: s.vz, r: duelShip(foe.ship).r }], boss: null, rocks: [] };
  }

  private fire(i: 0 | 1, p: DuelPlayer, foe: DuelPlayer, c: FlightControls, dt: number): void {
    const second = c.torpedo;
    if (!p.alive) { p.held = second; return; }
    const d = duelShip(p.ship), { stats } = duelBuild(p.ship);
    const can = p.protect === 0;
    const mods = { rapid: p.rapid > 0, damage: p.over > 0 ? DUEL.overdrive : 1, drifting: false };
    const press = second && !p.held;
    p.held = second;
    this.scratch.length = 0;
    const nb = p.bolts.length, nt = p.torps.length;
    fireWeapons(p.arms, p.s, { ...c, fire: can && c.fire, torpedo: can && d.second === 'torpedo' && press }, this.targets(foe, i), stats, mods, p.bolts, p.torps, this.scratch, dt);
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

  private ordnance(i: 0 | 1, p: DuelPlayer, foe: DuelPlayer, dt: number): void {
    const j: 0 | 1 = i === 0 ? 1 : 0;
    const { stats } = duelBuild(p.ship);
    const fd = duelShip(foe.ship);
    const targets = this.targets(foe, i);
    // lances
    moveBolts(p.bolts, dt, targets);
    for (let k = p.bolts.length - 1; k >= 0; k--) {
      const b = p.bolts[k]!;
      if (foe.alive && dhypot(b.x - foe.s.x, b.z - foe.s.z) < fd.r + 0.25) {
        if (foe.s.invuln > 0) continue; // rolled through it
        p.bolts.splice(k, 1);
        this.hurt(j, foe, b.dmg, 'laser', i, b.x, b.z);
        continue;
      }
      if (this.inRock(b.x, b.z, 0)) { p.bolts.splice(k, 1); this.events.push({ type: 'rockHit', x: b.x, z: b.z }); }
    }
    // torpedoes: off near the hull, in rock, or when the fuse runs out
    const spent = moveTorpedoes(p.torps, targets, dt);
    for (const t of spent) this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i, foe, j);
    for (let k = p.torps.length - 1; k >= 0; k--) {
      const t = p.torps[k]!;
      const nearFoe = foe.alive && foe.s.invuln === 0 && dhypot(t.x - foe.s.x, t.z - foe.s.z) < fd.r + DUEL.torpFuse;
      if (nearFoe || this.inRock(t.x, t.z, 0.4)) { p.torps.splice(k, 1); this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i, foe, j); }
    }
    // mines
    if (p.sys.mines.length) {
      const hulls = foe.alive ? [{ id: PLAYER_ID[j], x: foe.s.x, y: 0, z: foe.s.z, r: fd.r }] : [];
      for (const m of stepMines(p.sys, stats, hulls, [], dt)) this.blast(m.x, m.z, stats.mineBlast, stats.mineDamage * m.boost, 'mine', i, foe, j);
    }
  }

  private inRock(x: number, z: number, pad: number): boolean {
    for (const r of this.arena.rocks) if (dhypot(x - r.x, z - r.z) < r.r + pad) return true;
    return false;
  }

  private blast(x: number, z: number, r: number, dmg: number, kind: 'torpedo' | 'mine', by: 0 | 1, foe: DuelPlayer, j: 0 | 1): void {
    this.events.push({ type: 'boom', x, z, r, kind });
    if (!foe.alive) return;
    const d = dhypot(foe.s.x - x, foe.s.z - z) - duelShip(foe.ship).r;
    if (d < r) this.hurt(j, foe, dmg * (d < r * 0.5 ? 1 : 0.6), kind, by, x, z);
  }

  private hurt(i: 0 | 1, p: DuelPlayer, dmg: number, by: 'laser' | 'torpedo' | 'mine' | 'rock', from: 0 | 1 | null, x = p.s.x, z = p.s.z): void {
    if (!p.alive || p.protect > 0 || p.s.invuln > 0) return;
    p.quiet = 0;
    const soak = Math.min(p.shield, dmg);
    p.shield -= soak;
    p.hull -= dmg - soak;
    this.events.push({ type: 'hit', p: i, x, z, dmg, shield: soak >= dmg, by });
    if (p.hull > 0) return;
    p.hull = 0;
    p.alive = false;
    p.respawn = DUEL.respawn;
    p.deaths++;
    p.streak = 0;
    p.bolts.length = 0;
    p.torps.length = 0;
    const killer = from === null ? null : this.state.players[from];
    if (killer && from !== i) {
      killer.kills++;
      killer.streak++;
      killer.best = Math.max(killer.best, killer.streak);
    } else {
      // knocked out on rock: the other player has the kill all the same
      const other = this.state.players[i === 0 ? 1 : 0];
      other.kills++; other.streak++; other.best = Math.max(other.best, other.streak);
    }
    this.events.push({ type: 'kill', p: i, by: from, x: p.s.x, z: p.s.z, streak: (killer ?? this.state.players[i === 0 ? 1 : 0]).streak });
  }

  private respawns(dt: number): void {
    const st = this.state;
    for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
      const p = st.players[i];
      if (p.alive) continue;
      p.respawn -= dt;
      if (p.respawn > 0) continue;
      // at the spawn farthest from the other ship
      const foe = st.players[i === 0 ? 1 : 0].s;
      let best = this.arena.spawns[0]!, bd = -1;
      for (const s of this.arena.spawns) { const d = dhypot(s.x - foe.x, s.z - foe.z); if (d > bd) { bd = d; best = s; } }
      const keep = { kills: p.kills, deaths: p.deaths, best: p.best, mines: p.sys.mines };
      const np = newPlayer(p.ship, best);
      np.kills = keep.kills; np.deaths = keep.deaths; np.best = keep.best; np.sys.mines = keep.mines;
      st.players[i] = np;
      this.events.push({ type: 'spawn', p: i, x: best.x, z: best.z });
    }
  }

  private cells(dt: number): void {
    const st = this.state;
    if (st.cell) {
      st.cell.life -= dt;
      for (let i = 0 as 0 | 1; i < 2; i = (i + 1) as 0 | 1) {
        const p = st.players[i];
        if (!st.cell || !p.alive || dhypot(p.s.x - st.cell.x, p.s.z - st.cell.z) > DUEL.cellR + duelShip(p.ship).r) continue;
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

  private take(i: 0 | 1, p: DuelPlayer, kind: CellKind): void {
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
