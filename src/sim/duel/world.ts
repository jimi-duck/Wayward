import { ARENA, ARENA_BOT_SKILL, ARMIES, armiesOf, BATTLE, BOT_SLOTS, CELL_ORDER, DUEL, DUEL_DROP, DUEL_FIELD, DUEL_MAPS, DUST, duelMap, RADAR, WARP, DUEL_SHIPS, DUEL_TAKES, BOOST, SIGHT, SPECIALS, duelShip, fenceAt, GATE, MATCH, MAX_PILOTS, pickCode, pickedShip, SHIP_SLOTS, shipFor, SIDE_MAX, type ArmyId, type BattleMode, type CellKind, type DuelShipId, type SpecialId } from '../../content/duel';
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
import { newShip, stepShip, topSpeed, type ShipState } from '../ship';
import { BASE, flightHull, type Stats } from '../stats';
import { fireWeapons, moveBolts, moveTorpedoes, newArms, type Arms, type Bolt, type Target, type Targets, type Torpedo } from '../weapons';

// ── the Duel: a battle between two armies ─────────────────────────────────
// Two sides of up to seven ships in a rock arena fenced by sentinels, each flown by a player or a bot
// (sim/duel/bot.ts). Each side holds a jump gate at its end and every ship arrives through it; a side wins by wearing
// the enemy gate down or by flying three ships through it, and after a short break the next battle starts
// (docs/DUEL.md). Points of your own
// open the bigger ships of your army as you earn them. It borrows the player's own flight model and guns, and nothing
// else of the story World: the whole state is plain data (`DuelState`), so a copy of it is a snapshot, which is what
// rollback (sim/duel/rollback.ts) rewinds to. Every random number comes from the state's own generator and every id
// from its own sequence, so devices fed the same controls reach the same bits (core/dmath.ts, `checksum`).
//
// Pilots sit in seats 0 to 7 (the room's); bots after them, three places a side. `players[seat]` is null for an empty
// seat. A pilot joins (`join`) or leaves (`leave`) between steps.
//
// The same world also runs a Duel (`mode` 'duel', owner 24 December 2026): one pilot against one on a small mirrored
// field, no gates, in rounds of one life each (`DuelMatch`): both pick a ship, a count, the fight, the result; first to
// three rounds takes the match. A bot holds a corner nobody is in. The picks travel in the pilots' controls.

export const DUEL_STEP = 1 / 60;
/** A Duel's smoke cloud's radius, and what a ram does to the ship it hits. */
export const SMOKE_R = 24;
const RAM_DAMAGE = 6;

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
  /** Damage done to the enemy gate not yet turned into points. */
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
  /** A Duel's boost: the tank (0 to 1), burning this step, and seconds since it last burned. */
  boost: number;
  boosting: boolean;
  boostIdle: number;
  /** A Duel's sight: seconds this ship has been out of the other's sight (0 while seen), where it was last seen, and
   *  seconds left of being heard (after firing) a long way off. */
  hidden: number;
  lastX: number;
  lastZ: number;
  loud: number;
  /** A Duel's special (content/duel.ts SPECIALS): seconds until it is ready, seconds it still runs, whether a ram has
   *  landed this charge; and what others' specials do to this ship: seconds slowed by a web, seconds shown by a scan. */
  specCd: number;
  specT: number;
  rammed: boolean;
  slowT: number;
  scanT: number;
  /** A Duel's radar: seconds left of showing as a contact on the other's scope (at `lastX`, `lastZ`, rough), and
   *  seconds since the other last knew where this ship was (seen or a contact). */
  ping: number;
  known: number;
  /** Seconds before this ship can go through a jump gate again. */
  warpT: number;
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
  /** Each gate's hull points at the start of a battle. */
  goal: number;
  cell: DuelCell | null;
  /** Seconds until the next cell drop, and how many have dropped. */
  cellT: number;
  cellN: number;
  /** The two armies, side 0 and side 1, and their kills this battle. */
  armies: [ArmyId, ArmyId];
  score: [number, number];
  /** Each side's gate. */
  gates: [DuelGate, DuelGate];
  /** The winning side while the break between battles runs (-1 while a battle is on), and seconds of break left. */
  won: number;
  breakT: number;
  /** Battles fought in this arena. */
  battle: number;
  /** Gate War, or a Duel; and the Duel's match (null in Gate War). */
  mode: BattleMode;
  match: DuelMatch | null;
}

/** A Duel's stages: picking ships, the count, the fight, the round's result, the match's result. */
export type MatchPhase = 'pick' | 'count' | 'fight' | 'end' | 'done';
const PHASES: readonly MatchPhase[] = ['pick', 'count', 'fight', 'end', 'done'];
/** How a round ended: a ship shot down, the clock (more ship left wins), or a draw. */
export type RoundEnd = 'kill' | 'time' | 'draw';

/** A Duel's match. The corners are the two sides: 0 starts at the west end, 1 at the east. */
export interface DuelMatch {
  phase: MatchPhase;
  /** Seconds left of this stage (the fight counts up in `clock` instead). */
  t: number;
  /** While picking one after the other: 0 while the first corner picks, 1 while the other does. */
  stage: number;
  /** The round (from 1), rounds won by each corner this match, and matches won by each since these two met. */
  round: number;
  wins: [number, number];
  series: [number, number];
  /** Who sits in each corner: a pilot's seat or a bot's place (-1: nobody yet). A change starts a fresh match. */
  corner: [number, number];
  /** Each corner's ship for the round, and whether it is locked in. */
  picks: [DuelShipId, DuelShipId];
  locked: [boolean, boolean];
  /** The corner that picks first, seen by the other: the last round's winner; -1 when both pick at once, unseen. */
  first: number;
  /** The last round's winner (-1: a draw or none yet) and how it ended; the match's winner once it is over (-1 till then). */
  roundWon: number;
  how: RoundEnd | '';
  matchWon: number;
  /** Seconds into the round's fight, and the fence's size now (1 to `MATCH.closeTo`). */
  clock: number;
  fence: number;
  /** After the match: each corner wants another. */
  again: [boolean, boolean];
  /** Specials in the field: smoke clouds (seconds left), webs in flight (who threw it). */
  smokes: DuelSmoke[];
  webs: DuelWeb[];
  /** Seconds since the radar's last sweep. */
  sweep: number;
  /** The battle map (content/duel.ts DUEL_MAPS): a new one each match. */
  map: number;
}
export interface DuelSmoke { x: number; z: number; life: number; }
export interface DuelCloud { x: number; z: number; r: number; }
/** One end of a Duel's jump gate pair: where, the way its face looks, and the end it leads to. */
export interface DuelWarp { x: number; z: number; face: number; to: number; }
export interface DuelWeb { x: number; z: number; vx: number; vz: number; life: number; by: number; }

function newMatch(picks: [DuelShipId, DuelShipId], series: [number, number] = [0, 0], map = 0): DuelMatch {
  return {
    phase: 'pick', t: MATCH.pickFor, stage: 0, round: 1, wins: [0, 0], series: [series[0], series[1]], corner: [-1, -1],
    picks: [picks[0], picks[1]], locked: [false, false], first: -1, roundWon: -1, how: '', matchWon: -1, clock: 0, fence: 1, again: [false, false],
    smokes: [], webs: [], sweep: 0, map,
  };
}

export interface DuelRock { id: number; x: number; z: number; r: number; }
/** A gate turret: its hull (0: shot out), seconds until it is rebuilt, seconds until it fires again. */
export interface DuelTurret { hp: number; down: number; cd: number; }
export interface GateBolt { x: number; z: number; vx: number; vz: number; life: number; }
/** A side's gate and its side's lives (a ship lost costs one, an enemy run through the gate `GATE.runLives`), the
 *  runs through it, its turrets and what they have fired, its shield pylons. */
export interface DuelGate { lives: number; runs: number; turrets: DuelTurret[]; bolts: GateBolt[]; /** Seconds the throat stays shut after a run. */ shut: number; /** The shield pylons (hp 0: down, `down` till rebuilt). */ pylons: DuelTurret[]; /** The gate's mines: 0 armed, else seconds until it is laid again. */ mines: number[]; }
export interface DuelSpawn { x: number; z: number; heading: number; }

/** What never changes in a duel: built from the seed, the same on every device. */
export interface DuelArena { seed: number; rocks: readonly DuelRock[];
  /** A Duel's dust clouds, jump gates, supply drop points, its map, and whether a wall splits it in two, east and west
   *  (with at most a narrow pass in the middle) (none in Gate War). */
  clouds?: readonly DuelCloud[]; warps?: readonly DuelWarp[]; drops?: ReadonlyArray<readonly [number, number]>; map?: number; split?: boolean; /** Each side's spawns: side 0 west, side 1 east. */ spawns: readonly [readonly DuelSpawn[], readonly DuelSpawn[]]; /** The oval's half-length and half-width. */ long: number; wide: number; }

/** A step's controls: the flight controls; in a Duel's pick, also the ship on show (`pickCode`, 0: none) and whether it
 *  is locked in, and after a match whether this pilot wants another (`ready`). */
export type DuelControls = FlightControls & { pick?: number; ready?: boolean; boost?: boolean };

export type DuelEvent =
  | { type: 'shot'; p: number; x: number; z: number; heading: number; /** Lances fired. */ n: number }
  | { type: 'launch'; p: number; x: number; z: number; heading: number; second: 'torpedo' | 'mine' }
  | { type: 'hit'; p: number; x: number; z: number; dmg: number; shield: boolean; by: 'laser' | 'torpedo' | 'mine' | 'rock' | 'fence' | 'blade' | 'turret' | 'run' | 'ram'; from: number }
  | { type: 'boom'; x: number; z: number; r: number; kind: 'torpedo' | 'mine' }
  | { type: 'kill'; p: number; by: number | null; x: number; z: number; streak: number }
  | { type: 'spawn'; p: number; x: number; z: number }
  | { type: 'join' | 'leave'; p: number }
  | { type: 'cell'; kind: CellKind; x: number; z: number }
  | { type: 'cellTaken'; p: number; kind: CellKind }
  | { type: 'unlock'; p: number; ship: DuelShipId }
  | { type: 'gateHit'; side: number; dmg: number; x: number; z: number }
  | { type: 'turretDown'; side: number; k: number; by: number }
  | { type: 'turretUp'; side: number; k: number }
  | { type: 'turretShot'; side: number; k: number }
  | { type: 'blade'; side: number; p: number; x: number; z: number; /** The throat was sealed (both pylons up), not a blade. */ sealed: boolean }
  | { type: 'pylonDown'; side: number; k: number; by: number }
  | { type: 'pylonUp'; side: number; k: number }
  | { type: 'run'; side: number; p: number; n: number }
  | { type: 'won'; side: number }
  | { type: 'battle'; n: number }
  | { type: 'rockHit'; x: number; z: number }
  | { type: 'fenceHit'; x: number; z: number }
  // a Duel's match: a fresh one (a new opponent, or another match), the count, the fight, a round's end, the match's
  | { type: 'match'; again: boolean }
  | { type: 'count'; round: number }
  | { type: 'go'; round: number }
  | { type: 'closing' }
  | { type: 'roundOver'; corner: number; how: RoundEnd }
  | { type: 'special'; p: number; kind: SpecialId; x: number; z: number }
  | { type: 'webbed'; p: number; by: number; x: number; z: number }
  | { type: 'scanHit'; p: number; by: number }
  | { type: 'ping'; p: number; x: number; z: number }
  | { type: 'warp'; p: number; x: number; z: number; tx: number; tz: number }
  | { type: 'matchOver'; corner: number };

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

/** A side's gate: where it stands on the x axis, and which way (+1, -1) its front faces, towards the middle. */
export const gateX = (side: number): number => (side === 0 ? -GATE.x : GATE.x);
export const gateFace = (side: number): number => (side === 0 ? 1 : -1);
/** A gate turret's place: k 0 on the -z side of the ring, 1 on the +z side, a little towards the field. */
export function turretAt(side: number, k: number): { x: number; z: number } {
  const [ax, z] = GATE.turrets[k] ?? GATE.turrets[0]!;
  return { x: gateX(side) + gateFace(side) * ax, z };
}
/** A gate mine's place: in rows across the approach to the throat. */
export function gateMineAt(side: number, k: number): { x: number; z: number } {
  const [ax, z] = GATE.mines[k] ?? GATE.mines[0]!;
  return { x: gateX(side) + gateFace(side) * ax, z };
}
/** How far in front of a side's gate a point is (along its face), and whether it is in the gate's damping field. */
export function inDamper(side: number, x: number, z: number): boolean {
  const along = (x - gateX(side)) * gateFace(side);
  return along > -2 && along < GATE.dampX && Math.abs(z) < GATE.dampZ;
}
/** What a run through a gate costs its side: a fifth of the lives the battle started with. */
export const runLives = (goal: number): number => Math.max(1, Math.round(goal / 5));
/** A shield pylon's place: out in front of the gate, k 0 on the -z side, 1 on the +z side. */
export function pylonAt(side: number, k: number): { x: number; z: number } {
  return { x: gateX(side) + gateFace(side) * GATE.pylonX, z: (k === 0 ? -1 : 1) * GATE.pylonZ };
}
/** A gate's throat is sealed while both its pylons stand: break one to open it. */
export const sealed = (g: DuelGate): boolean => g.pylons.every((p) => p.hp > 0);
/** The angle of blade k of a side's gate at a tick: turning in the ring's plane, 0 lying flat along +z. */
export function bladeAngle(side: number, k: number, tick: number): number {
  return tick * DUEL_STEP * GATE.bladeSpin * (side === 0 ? 1 : -1) + (k * 2 * Math.PI) / GATE.blades + side * 0.5;
}
/** Whether a blade of a side's gate lies across the throat at z this tick (the middle is open, unless the gate has
 *  shut its throat after a breach). */
export function bladeAt(side: number, z: number, tick: number, shut = 0): boolean {
  if (shut > 0) return true;
  if (Math.abs(z) < GATE.throat * GATE.bladeOpen) return false;
  const want = z > 0 ? 0 : Math.PI;
  for (let k = 0; k < GATE.blades; k++) if (Math.abs(angleDelta(want, bladeAngle(side, k, tick))) < GATE.bladeArc) return true;
  return false;
}

function newGate(lives: number): DuelGate {
  return { lives, runs: 0, turrets: GATE.turrets.map(() => ({ hp: GATE.turretHp, down: 0, cd: 0 })), bolts: [], shut: 0, pylons: [0, 1].map(() => ({ hp: GATE.pylonHp, down: 0, cd: 0 })), mines: GATE.mines.map(() => 0) };
}

/** Lay out the arena from the seed: each side's spawns in front of its gate, rock in a band, every spawn, gate and the
 *  water behind each gate kept clear. A Duel's is its own small field (`makeField`). */
/** A Duel's first map, from its seed; each match after moves on to the next. */
export const firstMap = (seed: number): number => (seed >>> 0) % DUEL_MAPS.length;

export function makeArena(seed: number, mode: BattleMode = 'war'): DuelArena {
  if (mode === 'duel') return makeField(seed, firstMap(seed));
  const rng = new Rng(seed ^ 0x5eed);
  const sides: [DuelSpawn[], DuelSpawn[]] = [[], []];
  for (let side = 0; side < 2; side++) {
    const f = gateFace(side);
    for (let i = 0; i < GATE.spawns; i++) {
      const x = gateX(side) + f * (GATE.spawnFrom + (i % 2) * 7), z = (i - (GATE.spawns - 1) / 2) * GATE.spawnSpread;
      // facing the middle
      sides[side]!.push({ x, z, heading: f > 0 ? 0 : Math.PI });
    }
  }
  const all = [...sides[0], ...sides[1]];
  const rocks: DuelRock[] = [];
  let id = 1, tries = 0;
  while (rocks.length < ARENA.rocks && tries++ < 8000) {
    // even over the oval, short of the fence
    const x = (rng.next() * 2 - 1) * ARENA.long, z = (rng.next() * 2 - 1) * ARENA.wide;
    const r = ARENA.rockMin + rng.next() * rng.next() * (ARENA.rockMax - ARENA.rockMin);
    if (fenceAt(x, z, r) > ARENA.rockEdge) continue;
    // clear water round each gate, its pylons and the straight run in to the throat
    if (Math.abs(x) > GATE.x - GATE.pylonX - 40 && Math.abs(z) < GATE.pylonZ + 30 + r) continue;
    if (Math.abs(z) < 16 + r && Math.abs(x) > GATE.x - GATE.pylonX - 120) continue;
    if (all.some((s) => dhypot(s.x - x, s.z - z) < ARENA.spawnClear + r)) continue;
    if (rocks.some((o) => dhypot(o.x - x, o.z - z) < o.r + r + 6)) continue;
    rocks.push({ id: id++, x, z, r });
  }
  return { seed, rocks, spawns: sides, long: ARENA.long, wide: ARENA.wide };
}

/** A Duel's field, laid out from its map (content/duel.ts DUEL_MAPS): a pilot at each end facing the other, rock in
 *  pairs mirrored through the middle (walls, clusters, big rocks, scatter), so whichever end you start at the cover round
 *  you is the same; dust, jump gates and drop points the same way. */
export function makeField(seed: number, mapIndex = 0): DuelArena {
  const F = DUEL_FIELD, M = duelMap(mapIndex), rng = new Rng(seed ^ 0xd0e1);
  const spawns: [DuelSpawn[], DuelSpawn[]] = [[{ x: -M.spawnX, z: 0, heading: 0 }], [{ x: M.spawnX, z: 0, heading: Math.PI }]];
  const rocks: DuelRock[] = [];
  let id = 1;
  const span = (a: number, b: number): number => a + rng.next() * (b - a);
  // the gates, each pair's ends linked; rock keeps clear of them
  const warps: DuelWarp[] = [];
  for (const g of M.gates) {
    const k = warps.length;
    warps.push({ x: g.a[0], z: g.a[1], face: g.a[2], to: k + 1 }, { x: g.b[0], z: g.b[1], face: g.b[2], to: k });
  }
  // a rock and its twin at (-x, -z), if both fit: inside the fence, off the middle, clear of both starts, the gates and other rock
  const place = (x: number, z: number, r: number, gap = 6, wall = false): boolean => {
    // (a wall runs right up to the fence and through the middle, or a ship slips round its end)
    if (fenceAt(x, z, wall ? 0 : r, M.long, M.wide) > (wall ? 1.02 : F.rockEdge)) return false;
    if (!wall && dhypot(x, z) < r + 4) return false;
    if (dhypot(x + M.spawnX, z) < F.spawnClear + r || dhypot(x - M.spawnX, z) < F.spawnClear + r) return false;
    if (warps.some((w) => dhypot(w.x - x, w.z - z) < WARP.throat + r + 14 || dhypot(w.x + x, w.z + z) < WARP.throat + r + 14)) return false;
    if (rocks.some((o) => dhypot(o.x - x, o.z - z) < o.r + r + gap || dhypot(o.x + x, o.z + z) < o.r + r + gap)) return false;
    rocks.push({ id: id++, x, z, r }, { id: id++, x: -x, z: -z, r });
    return true;
  };
  // the walls, with their ways through (a wall through the middle tolerates its own twin)
  for (const wl of M.walls) {
    const dx = wl.to[0] - wl.from[0], dz = wl.to[1] - wl.from[1], len = dhypot(dx, dz), ux = dx / len, uz = dz / len;
    // a wall through the middle is its own twin: lay its first half, the twins make the rest
    const self = Math.abs(wl.from[0] + wl.to[0]) < 1 && Math.abs(wl.from[1] + wl.to[1]) < 1;
    for (let t = self ? len / 2 : wl.step / 2; self ? t > 0 : t < len; t += self ? -wl.step : wl.step) {
      if (wl.gaps.some((g) => Math.abs(t - g) < wl.gapHalf)) continue;
      const off = span(-wl.thick, wl.thick);
      const x = wl.from[0] + ux * t - uz * off, z = wl.from[1] + uz * t + ux * off;
      place(x, z, span(wl.r[0], wl.r[1]), wl.thick > 10 ? 3 : -2 * wl.r[1], wl.thick <= 10);
    }
  }
  // clusters, big rocks, then the scatter
  for (const [cx, cz] of M.clusters) for (let n = 0, tries = 0; n < M.clusterRocks && tries < 200; tries++) {
    if (place(cx + span(-1, 1) * M.clusterSpread, cz + span(-1, 1) * M.clusterSpread * 0.7, span(F.rockMin, F.rockMax + 3), 4)) n++;
  }
  for (let n = 0, tries = 0; n < M.boulders && tries < 2000; tries++) {
    if (place(span(-1, 1) * M.long, span(-1, 1) * M.wide, span(F.boulderMin, F.boulderMax), 14)) n++;
  }
  for (let n = 0, tries = 0; n < M.scatter && tries < 4000; tries++) {
    if (place(span(-1, 1) * M.long, span(-1, 1) * M.wide, F.rockMin + rng.next() * rng.next() * (F.rockMax - F.rockMin), 8)) n++;
  }
  // the dust and the drop points: each and its twin
  const clouds: DuelCloud[] = [];
  for (const [x, z, r] of M.clouds) clouds.push({ x, z, r }, { x: -x, z: -z, r });
  const drops: Array<[number, number]> = [];
  for (const [x, z] of M.drops) { drops.push([x, z]); if (x !== 0 || z !== 0) drops.push([-x, -z]); }
  return { seed, rocks, spawns, long: M.long, wide: M.wide, clouds, warps, drops, map: mapIndex, split: M.walls.some((w) => w.thick <= 10 && Math.abs(w.from[0] + w.to[0]) < 1 && Math.abs(w.from[1] + w.to[1]) < 1 && w.gaps.length <= 1) };
}

function newPlayer(ship: DuelShipId, team: number, at: DuelSpawn): DuelPlayer {
  const d = duelShip(ship), { stats } = duelBuild(ship);
  const s = newShip();
  s.x = at.x; s.z = at.z; s.heading = at.heading;
  return {
    ship, team, points: 0, ghost: 0, s, arms: newArms(stats), sys: newSystems(), bolts: [], torps: [],
    hull: d.hull, shield: d.shield, quiet: 0, alive: true, respawn: 0, protect: DUEL.protect,
    kills: 0, deaths: 0, streak: 0, best: 0, mineT: 0, rapid: 0, over: 0, held: false, lastBy: -1, lastByT: 0, fenceT: 0, boost: 1, boosting: false, boostIdle: 0,
    hidden: 0, lastX: at.x, lastZ: at.z, loud: 0,
    specCd: 0, specT: 0, rammed: false, slowT: 0, scanT: 0, ping: 0, known: 0, warpT: 0,
  };
}

/** A battle from the seed, with a ship in each seat given (null or missing: empty). The armies come from the ships
 *  (content/duel.ts armiesOf); each pilot starts on its army's side, spread over the side's spawns. */
export function newDuel(seed: number, ships: ReadonlyArray<DuelShipId | null>, fill = 0, goal: number = BATTLE.goal, mode: BattleMode = 'war'): DuelState {
  const arena = makeArena(seed, mode);
  const armies = armiesOf(ships.slice(0, MAX_PILOTS));
  const players: Array<DuelPlayer | null> = [];
  const k = [0, 0];
  const duel = mode === 'duel';
  for (let i = 0; i < SHIP_SLOTS; i++) {
    const ship = i < MAX_PILOTS ? ships[i] ?? null : null;
    if (!ship) { players.push(null); continue; }
    if (duel) {
      // a corner each, in seat order, in the ship given (the first pick replaces it); a third pilot has no corner
      const corner: number = k[0]! === 0 ? 0 : k[1]! === 0 ? 1 : -1;
      if (corner < 0) { players.push(null); continue; }
      k[corner]!++;
      players.push(newPlayer(ship, corner, arena.spawns[corner as 0 | 1][0]!));
      continue;
    }
    // the same rule as a join (sideFor) and the arena's (worker/duel.ts)
    let team = armies.indexOf(duelShip(ship).army);
    if (team < 0 || k[team]! >= SIDE_MAX) team = k[0]! <= k[1]! ? 0 : 1;
    const spawns = arena.spawns[team]!;
    players.push(newPlayer(ARMIES[armies[team]!].ships[0], team, spawns[(k[team]!++ * 2 + 2) % spawns.length]!));
  }
  const first = DUEL_SHIPS[0]!.id;
  const pick = (c: number): DuelShipId => players.find((p) => p?.team === c)?.ship ?? first;
  return {
    tick: 0, ids: { n: 10_000 }, rng: (seed * 2654435761) >>> 0, players, fill: duel ? 1 : fill, goal, cell: null, cellT: DUEL.cellFirst, cellN: 0,
    armies, score: [0, 0], gates: [newGate(goal), newGate(goal)], won: -1, breakT: 0, battle: 1,
    mode, match: duel ? newMatch([pick(0), pick(1)], [0, 0], firstMap(seed)) : null,
  };
}

const IDLE: FlightControls = { turn: 0, thrust: 0, roll: false, brk: false, rollDir: 0, fire: false, torpedo: false };
/** A seat's ship id in the weapons' target lists (negative, clear of the state's own ids). */
const shipId = (seat: number): number => -1 - seat;
const turretId = (side: number, k: number): number => -110 - side * 2 - k;
const pylonId = (side: number, k: number): number => -120 - side * 2 - k;

/** One battle: the arena, the state, and the step. */
export class DuelWorld {
  private field: DuelArena;
  private readonly seed: number;
  state: DuelState;
  /** What happened in the last step, for the renderer and the HUD. Drained by whoever reads it. */
  events: DuelEvent[] = [];
  private readonly ids = new Ids();
  private readonly scratch: GameEvent[] = [];

  constructor(seed: number, ships: ReadonlyArray<DuelShipId | null>, state?: DuelState, fill = 0, goal: number = BATTLE.goal, mode: BattleMode = 'war') {
    this.state = state ?? newDuel(seed, ships, fill, goal, mode);
    this.seed = seed;
    this.field = makeArena(seed, this.state.mode);
  }

  /** The field: Gate War's lane, or a Duel's map for this match (laid out again when the match moves on to another). */
  get arena(): DuelArena {
    const m = this.state.match;
    if (m && this.field.map !== m.map) this.field = makeField(this.seed, m.map);
    return this.field;
  }

  /** A Duel (one against one, in rounds), not Gate War. */
  get duel(): boolean { return this.state.mode === 'duel'; }

  /** The fence's oval now: the lane's, or a Duel's field as its fence closes in. */
  fenceSize(): [number, number] { return fenceOf(this.state, this.arena); }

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

  /** Whether a pilot or a bot sits in a seat (the rollback reads its controls). */
  seated(seat: number): boolean { return !!this.state.players[seat]; }

  /** A copy of the state to come back to. */
  snapshot(): DuelState { return structuredClone(this.state); }
  restore(s: DuelState): void { this.state = structuredClone(s); }

  /** The state's exact bits, hashed: two devices that agree here are in the same battle. */
  checksum(): string {
    const h = new BitsHash(), st = this.state;
    h.add(st.tick).add(st.rng).add(st.ids.n).add(st.cellT).add(st.cell ? st.cell.life : -1);
    h.add(st.score[0]).add(st.score[1]).add(st.won).add(st.breakT).add(st.battle).add(st.goal).add(st.fill);
    const m = st.match;
    if (m) {
      h.add(PHASES.indexOf(m.phase)).add(m.t).add(m.stage).add(m.round).add(m.wins[0]).add(m.wins[1]).add(m.series[0]).add(m.series[1]);
      h.add(m.corner[0]).add(m.corner[1]).add(pickCode(m.picks[0])).add(pickCode(m.picks[1])).add(+m.locked[0]).add(+m.locked[1]);
      h.add(m.first).add(m.roundWon).add(m.matchWon).add(m.clock).add(m.fence).add(+m.again[0]).add(+m.again[1]);
      h.add(m.sweep).add(m.map);
      for (const k of m.smokes) h.add(k.x).add(k.z).add(k.life);
      for (const k of m.webs) h.add(k.x).add(k.z).add(k.vx).add(k.vz).add(k.life).add(k.by);
    }
    for (const g of st.gates) {
      h.add(g.lives).add(g.runs).add(g.shut);
      for (const m of g.mines) h.add(m);
      for (const t of g.turrets) h.add(t.hp).add(t.down).add(t.cd);
      for (const t of g.pylons) h.add(t.hp).add(t.down);
      for (const b of g.bolts) h.add(b.x).add(b.z).add(b.life);
    }
    for (const p of st.players) {
      if (!p) { h.add(-1); continue; }
      const s = p.s;
      h.add(s.x).add(s.z).add(s.vx).add(s.vz).add(s.heading).add(s.helm).add(s.invuln).add(p.team).add(p.points).add(p.ghost).add(p.boost).add(+p.boosting).add(p.hidden).add(p.lastX).add(p.lastZ).add(p.loud).add(p.specCd).add(p.specT).add(+p.rammed).add(p.slowT).add(p.scanT).add(p.ping).add(p.known).add(p.warpT);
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
    const n = this.pilotsOn();
    // a Duel: the corner no pilot is in
    if (this.duel) return n[0]! <= n[1]! ? 0 : 1;
    const mine = this.state.armies.indexOf(duelShip(ship).army);
    if (mine >= 0 && n[mine]! < SIDE_MAX) return mine;
    return n[0]! <= n[1]! ? 0 : 1;
  }

  /** A pilot takes a seat on its side, in the army's first ship, at the side's spawn farthest from the enemy. */
  join(seat: number, ship: DuelShipId): void {
    const team = this.sideFor(seat, ship);
    const at = this.farSpawn(seat, team);
    // a Duel's newcomer keeps the ship it came in (the next pick replaces it); in Gate War, the army's first
    this.state.players[seat] = newPlayer(this.duel ? ship : ARMIES[this.state.armies[team]!].ships[0], team, at);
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
    if (this.duel) { this.warps(dt); this.fieldSpecials(dt); this.sight(dt); if (st.match?.phase === 'fight') this.cells(dt); this.rounds(dt, ctl); }
    else {
      this.respawns(dt);
      this.cells(dt);
      this.gates(dt);
      this.battle(dt);
    }
    st.ids.n = this.ids.n;
  }

  private rng(): Rng { const r = new Rng(); r.state = this.state.rng; return r; }

  private fly(i: number, p: DuelPlayer, c: DuelControls, dt: number): void {
    if (!p.alive) return;
    const war = !this.duel;
    // a Duel's ships sit at their ends while the ships are picked and counted in, and after the match
    if (!war && !this.moving()) { p.s.vx = 0; p.s.vz = 0; return; }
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
    const px = p.s.x;
    // a Duel has no roll and no quick turn: that button is the ship's special
    if (!war) {
      p.specCd = Math.max(0, p.specCd - dt);
      p.specT = Math.max(0, p.specT - dt);
      p.slowT = Math.max(0, p.slowT - dt);
      p.scanT = Math.max(0, p.scanT - dt);
      if (c.roll && p.specCd === 0 && this.state.match!.phase === 'fight') this.special(i, p);
    }
    stepShip(p.s, war ? c : { ...c, roll: false, brk: false }, hull, dt);
    if (!war) {
      this.burn(p, c, hull, dt);
      const top = topSpeed(hull);
      // a ram: straight on at twice top speed (the helm still steers it a little)
      if (d.special === 'ram' && p.specT > 0) { p.s.vx = dcos(p.s.heading) * top * 2; p.s.vz = -dsin(p.s.heading) * top * 2; }
      // caught in a web: crawling
      if (p.slowT > 0) { const v = dhypot(p.s.vx, p.s.vz), cap = top * 0.35; if (v > cap) { const k = cap / v; p.s.vx *= k; p.s.vz *= k; } }
    }
    // the enemy gate's damping field: no flying through it at speed
    if (war && inDamper(1 - p.team, p.s.x, p.s.z)) {
      const v = dhypot(p.s.vx, p.s.vz), cap = topSpeed(hull) * GATE.damp;
      if (v > cap) { const k = cap / v; p.s.vx *= k; p.s.vz *= k; }
    }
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
    // the gates' posts (the ring's body where it meets the plane) and their standing pylons are as solid as rock
    for (let side = 0; side < (war ? 2 : 0); side++) {
      const solid: Array<[number, number, number]> = [[gateX(side), -GATE.postZ, GATE.postR], [gateX(side), GATE.postZ, GATE.postR]];
      this.state.gates[side]!.pylons.forEach((py, k) => { if (py.hp > 0) { const at = pylonAt(side, k); solid.push([at.x, at.z, GATE.pylonR]); } });
      for (const [ox, oz, or] of solid) {
        const dx = p.s.x - ox, dz = p.s.z - oz, dd = dhypot(dx, dz), min = or + d.r;
        if (dd >= min || dd < 1e-6) continue;
        const nx = dx / dd, nz = dz / dd;
        p.s.x = ox + nx * min; p.s.z = oz + nz * min;
        const into = p.s.vx * nx + p.s.vz * nz;
        if (into < 0) { p.s.vx -= into * nx * 1.4; p.s.vz -= into * nz * 1.4; }
      }
    }
    // through the enemy gate's throat from the front: a run, worth `GATE.runLives` of theirs. Sealed while both their
    // pylons stand; then the blades: either turns the ship back and hurts
    const foe = 1 - p.team, gx = gateX(foe), f = gateFace(foe), fg = this.state.gates[foe]!;
    if (war && (px - gx) * f > 0 && (p.s.x - gx) * f <= 0 && Math.abs(p.s.z) < GATE.throat && this.state.won < 0) {
      const shut = sealed(fg);
      if (shut || bladeAt(foe, p.s.z, this.state.tick, fg.shut)) {
        p.s.x = gx + f * (d.r + 0.6);
        p.s.vx = Math.abs(p.s.vx) * f * 0.5;
        this.events.push({ type: 'blade', side: foe, p: i, x: gx, z: p.s.z, sealed: shut });
        this.hurt(i, p, GATE.bladeDamage, 'blade', null);
        if (!p.alive) return;
      } else {
        fg.runs++;
        fg.lives = Math.max(0, fg.lives - runLives(this.state.goal));
        fg.shut = GATE.shutFor;
        this.events.push({ type: 'run', side: foe, p: i, n: fg.runs });
        this.earn(i, p, BATTLE.runPoints);
        if (fg.lives <= 0) return;
        // thrown home: out of its own gate, as it is
        const at = this.farSpawn(i, p.team);
        p.s.x = at.x; p.s.z = at.z; p.s.heading = at.heading; p.s.vx = 0; p.s.vz = 0;
        p.protect = DUEL.protect;
        p.bolts.length = 0; p.torps.length = 0;
        this.events.push({ type: 'spawn', p: i, x: at.x, z: at.z });
        return;
      }
    }
    // the fence: a wall of laser between the sentinels. Nothing passes; touching it stings and throws the ship back.
    const [fl, fw] = this.fenceSize();
    const e = fenceAt(p.s.x, p.s.z, d.r, fl, fw);
    if (e > 1) {
      // back onto the oval along the line from the middle; the push is along the oval's normal there
      const k = 1 / Math.sqrt(e);
      p.s.x *= k; p.s.z *= k;
      const a = Math.max(1, fl - d.r), b = Math.max(1, fw - d.r);
      let nx = p.s.x / (a * a), nz = p.s.z / (b * b);
      const nn = Math.max(1e-9, dhypot(nx, nz));
      nx /= nn; nz /= nn;
      const out = p.s.vx * nx + p.s.vz * nz;
      if (out > 0) { p.s.vx -= out * nx * 1.6; p.s.vz -= out * nz * 1.6; }
      if (p.fenceT === 0) {
        p.fenceT = DUEL.fenceGap;
        this.events.push({ type: 'fenceHit', x: p.s.x + nx * d.r, z: p.s.z + nz * d.r });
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
      if (j === i || !q || !q.alive || q.s.invuln > 0 || q.ghost > 0 || q.hidden > 0 || q.team === me?.team) return;
      ships.push({ id: shipId(j), x: q.s.x, y: 0, z: q.s.z, vx: q.s.vx, vz: q.s.vz, r: duelShip(q.ship).r });
    });
    // the enemy gate's turrets while they stand, then the gate itself: torpedoes go for them too
    if (me && !this.duel) {
      const foe = 1 - me.team, g = this.state.gates[foe]!;
      g.turrets.forEach((t, k) => { if (t.hp > 0) { const at = turretAt(foe, k); ships.push({ id: turretId(foe, k), x: at.x, y: 0, z: at.z, vx: 0, vz: 0, r: 1.4 }); } });
      g.pylons.forEach((t, k) => { if (t.hp > 0) { const at = pylonAt(foe, k); ships.push({ id: pylonId(foe, k), x: at.x, y: 0, z: at.z, vx: 0, vz: 0, r: GATE.pylonR }); } });
    }
    return { ships, boss: null, rocks: [] };
  }

  private fire(i: number, p: DuelPlayer, c: FlightControls, dt: number): void {
    const second = c.torpedo;
    if (!p.alive) { p.held = second; return; }
    const d = duelShip(p.ship), { stats } = duelBuild(p.ship);
    const can = p.protect === 0 && !p.boosting && (this.duel ? this.state.match!.phase === 'fight' : this.state.won < 0);
    const mods = { rapid: p.rapid > 0, damage: p.over > 0 ? DUEL.overdrive : 1, drifting: false };
    const press = second && !p.held;
    p.held = second;
    this.scratch.length = 0;
    const nb = p.bolts.length, nt = p.torps.length;
    fireWeapons(p.arms, p.s, { ...c, fire: can && c.fire, torpedo: can && d.second === 'torpedo' && press }, this.targets(i), stats, mods, p.bolts, p.torps, this.scratch, dt);
    if (p.bolts.length > nb || p.torps.length > nt) {
      p.loud = SIGHT.loud;
      if (d.special === 'cloak') p.specT = 0;
    }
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
    const [fl, fw] = this.fenceSize();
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
      if (!this.duel && this.hitGate(i, p, b.x, b.z, b.dmg)) {
        // a gate mine it set off may have caught the shooter too
        if (!p.alive) return;
        p.bolts.splice(k, 1);
        continue;
      }
      if (this.inRock(b.x, b.z, 0)) { p.bolts.splice(k, 1); this.events.push({ type: 'rockHit', x: b.x, z: b.z }); }
      else if (fenceAt(b.x, b.z, 0, fl, fw) > 1) p.bolts.splice(k, 1);
    }
    // torpedoes: off near an enemy hull, in rock, at the fence, or when the fuse runs out
    const spent = moveTorpedoes(p.torps, targets, dt);
    for (const t of spent) this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i);
    for (let k = p.torps.length - 1; k >= 0; k--) {
      const t = p.torps[k]!;
      const j = this.shipAt(i, t.x, t.z, DUEL.torpFuse);
      const near = (j >= 0 && this.state.players[j]!.s.invuln === 0) || (!this.duel && this.nearGate(i, t.x, t.z));
      if (near || this.inRock(t.x, t.z, 0.4) || fenceAt(t.x, t.z, 0, fl, fw) > 1) { p.torps.splice(k, 1); this.blast(t.x, t.z, t.blast, t.dmg, 'torpedo', i); }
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

  /** A lance at the enemy gate: a turret takes it whole, the ring (or the field across its throat) a share of it. True
   *  when it struck. Ships pass the field; fire does not. */
  private hitGate(i: number, p: DuelPlayer, x: number, z: number, dmg: number): boolean {
    const foe = 1 - p.team, g = this.state.gates[foe]!;
    for (let k = 0; k < g.pylons.length; k++) {
      const t = g.pylons[k]!, at = pylonAt(foe, k);
      if (t.hp > 0 && dhypot(x - at.x, z - at.z) < GATE.pylonR + 0.3) { this.hurtPylon(foe, k, dmg, i); return true; }
    }
    for (let k = 0; k < g.turrets.length; k++) {
      const t = g.turrets[k]!, at = turretAt(foe, k);
      if (t.hp > 0 && dhypot(x - at.x, z - at.z) < 1.6) { this.hurtTurret(foe, k, dmg, i); return true; }
    }
    // a lance sets off a gate mine it touches: a safe way to clear the approach
    for (let k = 0; k < g.mines.length; k++) {
      const at = gateMineAt(foe, k);
      if (g.mines[k] === 0 && dhypot(x - at.x, z - at.z) < GATE.mineR) { this.gateMine(foe, k, i); return true; }
    }
    if (Math.abs(x - gateX(foe)) > GATE.postZ + 4) return false;
    // the ring and the field across its throat both take it: a lance anywhere across the gate strikes
    if (Math.abs(x - gateX(foe)) < 1.4 && Math.abs(z) < GATE.postZ + GATE.postR) return true;
    // a gate's own ships pass through their gate, and lances through the throat fly on
    for (const pz of [-GATE.postZ, GATE.postZ]) if (dhypot(x - gateX(p.team), z - pz) < GATE.postR) return true;
    return false;
  }

  /** A torpedo of seat i close enough to the enemy gate (or a turret on it) to go off. */
  private nearGate(i: number, x: number, z: number): boolean {
    const me = this.state.players[i];
    if (!me) return false;
    const foe = 1 - me.team;
    if (dhypot(x - gateX(foe), z) < GATE.postZ + 1) return true;
    if (this.state.gates[foe]!.pylons.some((t, k) => t.hp > 0 && dhypot(x - pylonAt(foe, k).x, z - pylonAt(foe, k).z) < GATE.pylonR + 1.5)) return true;
    return this.state.gates[foe]!.turrets.some((t, k) => t.hp > 0 && dhypot(x - turretAt(foe, k).x, z - turretAt(foe, k).z) < 2.5);
  }

  /** A gate mine goes off: it hurts the enemy ships in its blast and is laid again in time. Shot by `by`, or set off
   *  by a ship (by -1). */
  private gateMine(side: number, k: number, by: number): void {
    const g = this.state.gates[side]!, at = gateMineAt(side, k);
    g.mines[k] = GATE.mineRearm;
    this.events.push({ type: 'boom', x: at.x, z: at.z, r: GATE.mineBlast, kind: 'mine' });
    const ps = this.state.players;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (!q || !q.alive || q.team === side) continue;
      const d = dhypot(q.s.x - at.x, q.s.z - at.z) - duelShip(q.ship).r;
      if (d < GATE.mineBlast) this.hurt(j, q, GATE.mineDamage * (d < GATE.mineBlast * 0.5 ? 1 : 0.6), 'mine', null, at.x, at.z);
    }
    void by;
  }

  private hurtTurret(side: number, k: number, dmg: number, by: number): void {
    const t = this.state.gates[side]!.turrets[k]!;
    if (t.hp <= 0 || this.state.won >= 0) return;
    t.hp -= dmg;
    const at = turretAt(side, k);
    this.events.push({ type: 'gateHit', side, dmg: 0, x: at.x, z: at.z });
    if (t.hp > 0) return;
    t.hp = 0;
    t.down = GATE.turretRebuild;
    this.events.push({ type: 'turretDown', side, k, by }, { type: 'boom', x: at.x, z: at.z, r: 4, kind: 'torpedo' });
    const p = this.state.players[by];
    if (p) this.earn(by, p, BATTLE.turretPoints);
  }

  private hurtPylon(side: number, k: number, dmg: number, by: number): void {
    const t = this.state.gates[side]!.pylons[k]!;
    if (t.hp <= 0 || this.state.won >= 0) return;
    t.hp -= dmg;
    const at = pylonAt(side, k);
    this.events.push({ type: 'gateHit', side, dmg: 0, x: at.x, z: at.z });
    if (t.hp > 0) return;
    t.hp = 0;
    t.down = GATE.pylonRebuild;
    this.events.push({ type: 'pylonDown', side, k, by }, { type: 'boom', x: at.x, z: at.z, r: 6, kind: 'torpedo' });
    const p = this.state.players[by];
    if (p) this.earn(by, p, BATTLE.pylonPoints);
  }

  /** A blast hurts every enemy ship in reach, the enemy gate if it is near and any turret in reach; its own side flies
   *  through it. */
  private blast(x: number, z: number, r: number, dmg: number, kind: 'torpedo' | 'mine', by: number): void {
    this.events.push({ type: 'boom', x, z, r, kind });
    const ps = this.state.players, team = ps[by]?.team ?? -1;
    if (team >= 0 && !this.duel) {
      const foe = 1 - team, g = this.state.gates[foe]!;
      g.turrets.forEach((t, k) => { if (t.hp > 0 && dhypot(x - turretAt(foe, k).x, z - turretAt(foe, k).z) < r) this.hurtTurret(foe, k, dmg * 2, by); });
      g.pylons.forEach((t, k) => { if (t.hp > 0 && dhypot(x - pylonAt(foe, k).x, z - pylonAt(foe, k).z) < r + GATE.pylonR) this.hurtPylon(foe, k, dmg * 2, by); });
    }
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (j === by || !q || !q.alive || q.team === team) continue;
      const d = dhypot(q.s.x - x, q.s.z - z) - duelShip(q.ship).r;
      if (d < r) this.hurt(j, q, dmg * (d < r * 0.5 ? 1 : 0.6), kind, by, x, z);
    }
  }

  private hurt(i: number, p: DuelPlayer, dmg: number, by: 'laser' | 'torpedo' | 'mine' | 'rock' | 'fence' | 'blade' | 'turret' | 'run' | 'ram', from: number | null, x = p.s.x, z = p.s.z): void {
    if (!p.alive || p.protect > 0 || p.s.invuln > 0 || (this.duel ? this.state.match!.phase !== 'fight' : this.state.won >= 0)) return;
    // a Duel's ships take hits more slowly, so a round is long enough to outfly someone; the strong a little less slowly
    if (this.duel) dmg *= (DUEL_TAKES[p.ship] / MATCH.armour) * (by === 'torpedo' ? MATCH.torpedo : 1);
    // a shield wall: nothing from ahead gets through
    if (this.duel && duelShip(p.ship).special === 'wall' && p.specT > 0 && (by === 'laser' || by === 'torpedo' || by === 'ram')) {
      const dx = x - p.s.x, dz = z - p.s.z, dd = dhypot(dx, dz);
      if (dd < 1e-6 || (dx * dcos(p.s.heading) - dz * dsin(p.s.heading)) / dd > 0.3) { this.events.push({ type: 'hit', p: i, x, z, dmg: 0, shield: true, by, from: from ?? -1 }); return; }
    }
    p.quiet = 0;
    if (from !== null && from !== i) { p.lastBy = from; p.lastByT = 0; }
    const soak = Math.min(p.shield, dmg);
    p.shield -= soak;
    p.hull -= dmg - soak;
    this.events.push({ type: 'hit', p: i, x, z, dmg, shield: soak >= dmg, by, from: from ?? -1 });
    if (p.hull > 0) return;
    p.hull = 0;
    p.alive = false;
    const gs = this.state.gates;
    if (!this.duel) {
      // the ship lost costs its side a life
      const own = gs[p.team as 0 | 1];
      own.lives = Math.max(0, own.lives - 1);
      const behind = (gs[1 - p.team]!.lives - own.lives) / Math.max(1, this.state.goal) >= DUEL.behindBy;
      p.respawn = behind ? DUEL.respawnBehind : DUEL.respawn;
    }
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
      if (!this.duel) this.earn(credit!, killer, 1);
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

  /** The gates' turrets: rebuilt in time when shot out; otherwise they turn on the nearest enemy in reach and fire,
   *  leading it a little. Their bolts hurt enemy ships and stop on rock. */
  private gates(dt: number): void {
    const st = this.state;
    for (let side = 0; side < 2; side++) {
      const g = st.gates[side]!;
      for (let k = g.bolts.length - 1; k >= 0; k--) {
        const b = g.bolts[k]!;
        b.x += b.vx * dt; b.z += b.vz * dt; b.life -= dt;
        let hit = -1;
        for (let j = 0; j < st.players.length; j++) {
          const q = st.players[j];
          if (!q || !q.alive || q.team === side || q.s.invuln > 0) continue;
          if (dhypot(b.x - q.s.x, b.z - q.s.z) < duelShip(q.ship).r + 0.3) { hit = j; break; }
        }
        if (hit >= 0) { g.bolts.splice(k, 1); this.hurt(hit, st.players[hit]!, GATE.turretDamage, 'turret', null, b.x, b.z); continue; }
        if (b.life <= 0 || this.inRock(b.x, b.z, 0)) g.bolts.splice(k, 1);
      }
      if (st.won >= 0) continue;
      g.shut = Math.max(0, g.shut - dt);
      g.mines.forEach((m, k) => {
        if (m > 0) { g.mines[k] = Math.max(0, m - dt); return; }
        const at = gateMineAt(side, k);
        if (st.players.some((q) => q && q.alive && q.team !== side && q.s.invuln === 0 && dhypot(q.s.x - at.x, q.s.z - at.z) < GATE.mineTrigger + duelShip(q.ship).r)) this.gateMine(side, k, -1);
      });
      g.pylons.forEach((t, k) => {
        if (t.hp > 0) return;
        t.down -= dt;
        if (t.down <= 0) { t.hp = GATE.pylonHp; t.down = 0; this.events.push({ type: 'pylonUp', side, k }); }
      });
      g.turrets.forEach((t, k) => {
        if (t.hp <= 0) {
          t.down -= dt;
          if (t.down <= 0) { t.hp = GATE.turretHp; t.down = 0; t.cd = 1; this.events.push({ type: 'turretUp', side, k }); }
          return;
        }
        t.cd = Math.max(0, t.cd - dt);
        if (t.cd > 0) return;
        const at = turretAt(side, k);
        let best = -1, bd = GATE.turretRange;
        st.players.forEach((q, j) => {
          if (!q || !q.alive || q.team === side || q.protect > 0 || q.ghost > 0) return;
          const d = dhypot(q.s.x - at.x, q.s.z - at.z);
          if (d < bd) { bd = d; best = j; }
        });
        if (best < 0) return;
        const q = st.players[best]!, lead = bd / GATE.turretSpeed;
        const tx = q.s.x + q.s.vx * lead * 0.8, tz = q.s.z + q.s.vz * lead * 0.8;
        const dx = tx - at.x, dz = tz - at.z, dd = Math.max(1e-6, dhypot(dx, dz));
        g.bolts.push({ x: at.x, z: at.z, vx: (dx / dd) * GATE.turretSpeed, vz: (dz / dd) * GATE.turretSpeed, life: GATE.turretLife });
        t.cd = GATE.turretEvery;
        this.events.push({ type: 'turretShot', side, k });
      });
    }
  }

  /** The end of a battle, the break, and the next one. */
  private battle(dt: number): void {
    const st = this.state;
    if (st.won < 0) {
      const [g0, g1] = st.gates;
      const lost = g0.lives <= 0 ? 0 : g1.lives <= 0 ? 1 : -1;
      if (lost < 0) return;
      const side = 1 - lost;
      st.won = side;
      st.breakT = BATTLE.breakFor;
      for (const p of st.players) if (p) { p.bolts.length = 0; p.torps.length = 0; p.sys.mines.length = 0; }
      for (const g of st.gates) g.bolts.length = 0;
      this.events.push({ type: 'won', side });
      return;
    }
    st.breakT -= dt;
    if (st.breakT > 0) return;
    // the next battle: points, kills and the gates start over; everyone back home in their army's first ship
    st.won = -1; st.breakT = 0; st.battle++;
    st.score = [0, 0];
    st.gates = [newGate(st.goal), newGate(st.goal)];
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
        if (this.duel) { st.cellT = DUEL_DROP.every; p.loud = SIGHT.loud; }
      }
      if (st.cell && st.cell.life <= 0) { st.cell = null; if (this.duel) st.cellT = DUEL_DROP.every; }
      return;
    }
    st.cellT -= dt;
    if (st.cellT > 0) return;
    const rng = this.rng();
    // out in the field, north or south of the middle (each side as near), clear of rock
    let x = 0, z = 0;
    const spots = this.duel ? this.arena.drops ?? [] : [];
    if (spots.length) {
      // a Duel's drop: one of the map's drop points (each as far from both ends as its twin)
      const at = spots[Math.floor(rng.next() * spots.length)]!;
      x = at[0]; z = at[1];
    } else for (let k = 0; k < 30; k++) {
      x = (rng.next() - 0.5) * 120;
      z = (rng.next() < 0.5 ? -1 : 1) * (80 + rng.next() * 130);
      if (!this.inRock(x, z, 5)) break;
    }
    st.rng = rng.state;
    const order = this.duel ? DUEL_DROP.order : CELL_ORDER;
    const kind = order[st.cellN % order.length]!;
    st.cell = { kind, x, z, life: this.duel ? DUEL_DROP.life : DUEL.cellLife };
    st.cellN++;
    st.cellT = DUEL.cellEvery;
    this.events.push({ type: 'cell', kind, x, z });
  }

  private take(i: number, p: DuelPlayer, kind: CellKind): void {
    const d = duelShip(p.ship);
    if (kind === 'rapid') p.rapid = DUEL.rapidFor;
    else if (kind === 'overdrive') p.over = DUEL.overdriveFor;
    else if (kind === 'shield') p.shield = d.shield;
    else if (kind === 'charge') { p.specCd = 0; p.boost = 1; }
    else p.hull = Math.min(d.hull, p.hull + d.hull * 0.4);
    this.events.push({ type: 'cellTaken', p: i, kind });
  }

  // ── a Duel's rounds ──

  /** Ships fly in a Duel's fight, and the survivor while the round's result shows; otherwise they wait at their ends. */
  private moving(): boolean {
    const ph = this.state.match?.phase;
    return ph === 'fight' || ph === 'end';
  }

  /** A Duel's boost: held with fuel in the tank, a push along the nose up to `BOOST.speed` times top speed; the tank
   *  fills again once let go a moment. Above top speed without it, the ship's own drag brings it back. */
  /** A Duel's sight: each ship is seen by the other, or not (rock between, too far), and remembered where last seen. */
  private sight(dt: number): void {
    const ps = this.state.players;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p) continue;
      p.loud = Math.max(0, p.loud - dt);
      let seen = !p.alive || !this.moving();
      for (let j = 0; j < ps.length && !seen; j++) {
        const q = ps[j];
        if (j === i || !q || !q.alive || q.team === p.team) continue;
        const d = dhypot(p.s.x - q.s.x, p.s.z - q.s.z);
        // cloaked, or inside smoke or dust (then only seen right alongside)
        const smoked = (d > 12 && (this.state.match?.smokes ?? []).some((k) => dhypot(p.s.x - k.x, p.s.z - k.z) < SMOKE_R)) || (d > DUST.close && this.inDust(p.s.x, p.s.z));
        const cloaked = (duelShip(p.ship).special === 'cloak' && p.specT > 0) || smoked;
        seen = p.scanT > 0 || (!cloaked && (d < SIGHT.close || (p.loud > 0 && d < SIGHT.loudRange) || (d < SIGHT.range && this.clear(q.s.x, q.s.z, p.s.x, p.s.z))));
      }
      if (seen) { p.hidden = 0; p.lastX = p.s.x; p.lastZ = p.s.z; p.known = 0; } else { p.hidden += dt; p.known += dt; }
      p.ping = Math.max(0, p.ping - dt);
    }
    this.radar(dt);
  }

  /** A Duel's jump gates: a ship crossing a gate's throat comes out of the other gate of the pair, out of its face if it
   *  went in the face (out of its back if in the back), turned as much as the gates are, at the same speed. Loud. */
  private warps(dt: number): void {
    const ws = this.arena.warps ?? [];
    this.state.players.forEach((p, i) => {
      if (!p) return;
      p.warpT = Math.max(0, p.warpT - dt);
      if (!p.alive || p.warpT > 0 || !ws.length || !this.moving()) return;
      const s = p.s;
      for (const w of ws) {
        const nx = dcos(w.face), nz = -dsin(w.face), rx = s.x - w.x, rz = s.z - w.z;
        const along = rx * nx + rz * nz, lat = Math.abs(rx * nz - rz * nx), vn = s.vx * nx + s.vz * nz;
        if (Math.abs(along) > 2.5 || lat > WARP.throat || Math.abs(vn) < 1) continue;
        // in through the face (moving against it) or the back
        const sigma = vn < 0 ? 1 : -1, o = ws[w.to]!;
        const ox = dcos(o.face) * sigma, oz = -dsin(o.face) * sigma;
        const turn = datan2(-oz, ox) - datan2(nz * sigma, -nx * sigma);
        const sp = dhypot(s.vx, s.vz), va = datan2(-s.vz, s.vx) + turn;
        s.vx = dcos(va) * sp; s.vz = -dsin(va) * sp;
        s.heading = datan2(dsin(s.heading + turn), dcos(s.heading + turn));
        s.x = o.x + ox * WARP.out; s.z = o.z + oz * WARP.out;
        p.warpT = WARP.again;
        p.loud = SIGHT.loud;
        this.events.push({ type: 'warp', p: i, x: w.x, z: w.z, tx: o.x, tz: o.z });
        break;
      }
    });
  }

  /** In one of a Duel's dust clouds. */
  inDust(x: number, z: number): boolean {
    for (const c of this.arena.clouds ?? []) if (dhypot(x - c.x, z - c.z) < c.r) return true;
    return false;
  }

  /** A Duel's radar sweep: a ship out of sight but in range, and making itself heard (fast, boosting, loud), shows as a
   *  rough contact on the other's scope; where it was last known moves there. Quiet, in dust or smoke, cloaked: nothing. */
  private radar(dt: number): void {
    const m = this.state.match, ps = this.state.players;
    if (!m || !this.moving()) return;
    m.sweep += dt;
    if (m.sweep < RADAR.every) return;
    m.sweep -= RADAR.every;
    const rng = this.rng();
    ps.forEach((p, i) => {
      if (!p || !p.alive || p.hidden === 0) return;
      const top = topSpeed(duelBuild(p.ship).hull), v = dhypot(p.s.vx, p.s.vz);
      const heard = v > top * RADAR.quiet || p.boosting || p.loud > 0;
      const masked = this.inDust(p.s.x, p.s.z) || m.smokes.some((k) => dhypot(p.s.x - k.x, p.s.z - k.z) < SMOKE_R) || (duelShip(p.ship).special === 'cloak' && p.specT > 0);
      const near = ps.some((q, j) => q && j !== i && q.alive && q.team !== p.team && dhypot(q.s.x - p.s.x, q.s.z - p.s.z) < RADAR.range);
      if (!heard || masked || !near) return;
      const a = rng.next() * Math.PI * 2, r = rng.next() * RADAR.blur;
      p.ping = RADAR.fade; p.known = 0;
      p.lastX = p.s.x + dcos(a) * r; p.lastZ = p.s.z + dsin(a) * r;
      this.events.push({ type: 'ping', p: i, x: p.lastX, z: p.lastZ });
    });
    this.state.rng = rng.state;
  }

  /** No rock across the line from a to b (a rock counts a little small, so a ship can peek past its edge). */
  clear(ax: number, az: number, bx: number, bz: number): boolean {
    const dx = bx - ax, dz = bz - az, len2 = dx * dx + dz * dz;
    if (len2 < 1e-6) return true;
    for (const r of this.arena.rocks) {
      const t = Math.max(0, Math.min(1, ((r.x - ax) * dx + (r.z - az) * dz) / len2));
      const cx = ax + dx * t - r.x, cz = az + dz * t - r.z, rr = r.r * 0.85;
      if (cx * cx + cz * cz < rr * rr) return false;
    }
    // a Duel's smoke: nothing sees through it (nor out of it)
    for (const k of this.state.match?.smokes ?? []) {
      const t = Math.max(0, Math.min(1, ((k.x - ax) * dx + (k.z - az) * dz) / len2));
      const cx = ax + dx * t - k.x, cz = az + dz * t - k.z;
      if (cx * cx + cz * cz < SMOKE_R * SMOKE_R) return false;
    }
    return true;
  }

  /** A Duel's special, the moment its button is pressed (content/duel.ts SPECIALS). */
  private special(i: number, p: DuelPlayer): void {
    const d = duelShip(p.ship), sp = SPECIALS[d.special], { stats } = duelBuild(p.ship), m = this.state.match!;
    const s = p.s, hx = dcos(s.heading), hz = -dsin(s.heading);
    p.specCd = sp.cooldown;
    p.specT = sp.lasts;
    const other = this.state.players.find((q, j) => q && j !== i && q.alive && q.team !== p.team) ?? null;
    switch (d.special) {
      case 'rapid': p.rapid = sp.lasts; break;
      case 'scan': if (other) { other.scanT = sp.lasts; this.events.push({ type: 'scanHit', p: this.state.players.indexOf(other), by: i }); } break;
      case 'dash': {
        // forward in short hops, stopping short of rock
        let n = 0;
        while (n < 15 && !this.inRock(s.x + hx * 3, s.z + hz * 3, d.r)) { s.x += hx * 3; s.z += hz * 3; n++; }
        const v = topSpeed(duelBuild(p.ship).hull) * 1.2;
        s.vx = hx * v; s.vz = hz * v;
        break;
      }
      case 'salvo': {
        const n = p.arms.rack;
        if (n > 0) {
          // the whole rack in one fan
          const nt = p.torps.length;
          p.arms.spacing = 0;
          fireWeapons(p.arms, s, { ...IDLE, torpedo: true }, this.targets(i), { ...stats, torpSalvo: n }, { rapid: false, damage: 1, drifting: false }, p.bolts, p.torps, this.scratch, 0);
          p.arms.rack = 0;
          p.arms.reload = stats.torpReload;
          if (p.torps.length > nt) p.loud = SIGHT.loud;
        }
        break;
      }
      case 'minefield':
        for (let k = 0; k < 4; k++) {
          const a = s.heading + (k / 4) * Math.PI * 2 + Math.PI / 4, ax = dcos(a), az = -dsin(a);
          p.sys.mines.push({ id: this.ids.n++, x: s.x + ax * 9, z: s.z + az * 9, vx: 0, vz: 0, life: stats.mineLife, arm: 0.8, fuse: -1, boost: 1 });
        }
        break;
      case 'smoke': m.smokes.push({ x: s.x, z: s.z, life: sp.lasts }); break;
      case 'heavy':
        p.bolts.push({ x: s.x + hx * 3, y: 0, z: s.z + hz * 3, vx: hx * 60 + s.vx, vy: 0, vz: hz * 60 + s.vz, life: 3, dmg: stats.laserDamage * 2.5, pierce: 0, hit: [], homing: 3.2, heavy: true });
        p.loud = SIGHT.loud;
        break;
      case 'mend': p.hull = Math.min(d.hull, p.hull + d.hull / 3); p.shield = d.shield; break;
      case 'web': m.webs.push({ x: s.x + hx * 3, z: s.z + hz * 3, vx: hx * 85 + s.vx, vz: hz * 85 + s.vz, life: 1.4, by: i }); break;
      case 'ram': p.rammed = false; break;
      default: break;
    }
    this.events.push({ type: 'special', p: i, kind: d.special, x: s.x, z: s.z });
  }

  /** A Duel's specials out in the field: smoke thins away, webs fly and catch, a ram lands. */
  private fieldSpecials(dt: number): void {
    const m = this.state.match!, ps = this.state.players;
    for (let k = m.smokes.length - 1; k >= 0; k--) if ((m.smokes[k]!.life -= dt) <= 0) m.smokes.splice(k, 1);
    for (let k = m.webs.length - 1; k >= 0; k--) {
      const w = m.webs[k]!;
      w.x += w.vx * dt; w.z += w.vz * dt; w.life -= dt;
      const j = this.shipAt(w.by, w.x, w.z, 2.5);
      if (j >= 0) {
        const q = ps[j]!;
        q.slowT = SPECIALS.web.lasts;
        this.events.push({ type: 'webbed', p: j, by: w.by, x: w.x, z: w.z });
        m.webs.splice(k, 1);
      } else if (w.life <= 0 || this.inRock(w.x, w.z, 0)) m.webs.splice(k, 1);
    }
    ps.forEach((p, i) => {
      if (!p || !p.alive || duelShip(p.ship).special !== 'ram' || p.specT <= 0 || p.rammed) return;
      const j = this.shipAt(i, p.s.x, p.s.z, duelShip(p.ship).r + 1);
      if (j < 0) return;
      const q = ps[j]!;
      p.rammed = true;
      p.specT = 0;
      this.hurt(j, q, RAM_DAMAGE, 'ram', i, p.s.x, p.s.z);
      // thrown aside, and the rammer stopped short
      const dx = q.s.x - p.s.x, dz = q.s.z - p.s.z, dd = Math.max(0.5, dhypot(dx, dz));
      q.s.vx += (dx / dd) * 25; q.s.vz += (dz / dd) * 25;
      p.s.vx *= 0.3; p.s.vz *= 0.3;
    });
  }

  private burn(p: DuelPlayer, c: DuelControls, hull: Hull, dt: number): void {
    p.boosting = !!c.boost && p.boost > 0 && p.s.rollT < 0 && p.slowT === 0;
    if (!p.boosting) {
      p.boostIdle += dt;
      if (p.boostIdle >= BOOST.wait) p.boost = Math.min(1, p.boost + dt / BOOST.fill);
      return;
    }
    p.boostIdle = 0;
    p.boost = Math.max(0, p.boost - dt / BOOST.drain);
    const top = topSpeed(hull), cap = top * BOOST.speed;
    p.s.vx += dcos(p.s.heading) * top * BOOST.push * dt;
    p.s.vz -= dsin(p.s.heading) * top * BOOST.push * dt;
    const v = dhypot(p.s.vx, p.s.vz);
    if (v > cap) { const k = cap / v; p.s.vx *= k; p.s.vz *= k; }
  }

  /** Who is in each corner: a pilot's seat, else the bot's place (-1: nobody). */
  corners(): [number, number] {
    const at: [number, number] = [-1, -1];
    this.state.players.forEach((p, i) => { if (p && (p.team === 0 || p.team === 1) && at[p.team] < 0) at[p.team] = i; });
    return at;
  }

  /** The match, step by step: a fresh one when the opponent changes; the picks (from the pilots' controls; a bot picks at
   *  once), the count, the fight and its fence, the round's result and the match's. */
  private rounds(dt: number, ctl: ReadonlyArray<DuelControls | null>): void {
    const st = this.state;
    let m = st.match!;
    const at = this.corners();
    if (at[0] !== m.corner[0] || at[1] !== m.corner[1]) {
      // someone new in a corner: a fresh match, the series from nothing
      const keep = (c: number): DuelShipId => st.players[at[c]!]?.ship ?? m.picks[c as 0 | 1];
      // (the first pair in keep the first map; a new opponent moves on to the next)
      const first = m.corner[0] < 0 && m.corner[1] < 0;
      m = st.match = newMatch([keep(0), keep(1)], [0, 0], first ? m.map : (m.map + 1) % DUEL_MAPS.length);
      m.corner = at;
      for (const p of st.players) if (p) { p.kills = 0; p.deaths = 0; p.best = 0; p.streak = 0; }
      this.events.push({ type: 'match', again: false });
      this.toPick(false);
      return;
    }
    if (at[0] < 0 || at[1] < 0) return;
    switch (m.phase) {
      case 'pick': {
        for (let c = 0; c < 2; c++) {
          const i = at[c]!;
          if (m.locked[c]) continue;
          // the corner whose turn it isn't waits (one after the other: the first, then the other)
          if (m.first >= 0 && (m.stage === 0) !== (c === m.first)) continue;
          if (DuelWorld.isBot(i)) { m.picks[c as 0 | 1] = this.botPick(c); m.locked[c] = true; continue; }
          const k = ctl[i];
          const ship = k?.pick ? pickedShip(k.pick) : null;
          if (ship) m.picks[c as 0 | 1] = ship;
          // locked in only with a ship on show: a lock left over from the last screen doesn't count
          if (ship && k?.ready) m.locked[c] = true;
        }
        m.t -= dt;
        if (m.first < 0) { if ((m.locked[0] && m.locked[1]) || m.t <= 0) this.toCount(); }
        else if (m.stage === 0) { if (m.locked[m.first] || m.t <= 0) { m.locked[m.first] = true; m.stage = 1; m.t = MATCH.secondFor; } }
        else if (m.locked[1 - m.first] || m.t <= 0) this.toCount();
        return;
      }
      case 'count':
        m.t -= dt;
        if (m.t <= 0) { m.phase = 'fight'; m.t = 0; m.clock = 0; this.events.push({ type: 'go', round: m.round }); }
        return;
      case 'fight': {
        m.clock += dt;
        const was = m.fence;
        m.fence = m.clock <= MATCH.closeFrom ? 1 : Math.max(MATCH.closeTo, 1 - ((1 - MATCH.closeTo) * (m.clock - MATCH.closeFrom)) / (MATCH.closeBy - MATCH.closeFrom));
        if (was === 1 && m.fence < 1) this.events.push({ type: 'closing' });
        const a = st.players[at[0]]!, b = st.players[at[1]]!;
        if (!a.alive || !b.alive) this.endRound(!a.alive && !b.alive ? -1 : a.alive ? 0 : 1, !a.alive && !b.alive ? 'draw' : 'kill');
        else if (m.clock >= MATCH.cap) {
          // time: the one with more of their ship left (shield and hull, as a share of the whole) takes it
          const left = (p: DuelPlayer): number => { const d = duelShip(p.ship); return (p.hull + p.shield) / (d.hull + d.shield); };
          const ka = left(a), kb = left(b);
          this.endRound(ka > kb ? 0 : kb > ka ? 1 : -1, ka === kb ? 'draw' : 'time');
        }
        return;
      }
      case 'end':
        m.t -= dt;
        if (m.t > 0) return;
        if (m.matchWon >= 0) { m.phase = 'done'; m.t = 0; m.again = [false, false]; for (const p of st.players) if (p) { p.s.vx = 0; p.s.vz = 0; } }
        else this.toPick(true);
        return;
      case 'done':
        for (let c = 0; c < 2; c++) {
          const i = at[c]!;
          if (DuelWorld.isBot(i) || ctl[i]?.ready) m.again[c] = true;
        }
        if (m.again[0] && m.again[1]) {
          const next = newMatch(m.picks, m.series, (m.map + 1) % DUEL_MAPS.length);
          next.corner = m.corner;
          st.match = next;
          for (const p of st.players) if (p) { p.kills = 0; p.deaths = 0; p.best = 0; p.streak = 0; }
          this.events.push({ type: 'match', again: true });
          this.toPick(false);
        }
        return;
    }
  }

  /** The picks: both at once and unseen for the first round (or after a draw), else the last round's winner first. */
  private toPick(next: boolean): void {
    const m = this.state.match!;
    if (next) m.round++;
    m.phase = 'pick';
    m.stage = 0;
    m.locked = [false, false];
    m.first = m.roundWon;
    m.t = m.first < 0 ? MATCH.pickFor : MATCH.firstFor;
    m.fence = 1;
    m.clock = 0;
  }

  /** A bot's ship for the round: any on the roster, by the state's own dice. */
  private botPick(c: number): DuelShipId {
    const rng = this.rng();
    const ship = DUEL_SHIPS[Math.floor(rng.next() * DUEL_SHIPS.length) % DUEL_SHIPS.length]!.id;
    this.state.rng = rng.state;
    void c;
    return ship;
  }

  /** Both ships new at their ends in the ships picked, still until the count runs out. */
  private toCount(): void {
    const st = this.state, m = st.match!;
    m.phase = 'count';
    m.t = MATCH.countFor;
    m.locked = [true, true];
    m.fence = 1;
    m.clock = 0;
    m.smokes.length = 0;
    m.webs.length = 0;
    m.sweep = 0;
    st.cell = null; st.cellT = DUEL_DROP.first;
    for (let c = 0; c < 2; c++) {
      const i = m.corner[c]!, p = st.players[i];
      if (!p) continue;
      const at = this.arena.spawns[c]![0]!;
      const np = newPlayer(m.picks[c as 0 | 1], c, at);
      np.kills = p.kills; np.deaths = p.deaths; np.best = p.best; np.streak = p.streak;
      np.protect = 0;
      st.players[i] = np;
      this.events.push({ type: 'spawn', p: i, x: at.x, z: at.z });
    }
    this.events.push({ type: 'count', round: m.round });
  }

  /** A round is over: to a corner (-1: a draw). First to `MATCH.toWin` takes the match. */
  private endRound(w: number, how: RoundEnd): void {
    const st = this.state, m = st.match!;
    m.phase = 'end';
    m.t = MATCH.endFor;
    m.roundWon = w;
    m.how = how;
    if (w >= 0) m.wins[w as 0 | 1]++;
    for (const p of st.players) if (p) { p.bolts.length = 0; p.torps.length = 0; p.sys.mines.length = 0; }
    this.events.push({ type: 'roundOver', corner: w, how });
    if (w >= 0 && m.wins[w as 0 | 1] >= MATCH.toWin) {
      m.matchWon = w;
      m.series[w as 0 | 1]++;
      this.events.push({ type: 'matchOver', corner: w });
    }
  }
}

/** The fence's oval in a state: the arena's, shrunk while a Duel's fence closes in. */
export function fenceOf(st: DuelState, arena: DuelArena): [number, number] {
  const k = st.match?.fence ?? 1;
  return [arena.long * k, arena.wide * k];
}

/** The angle from one ship to a point, and how far it is off the nose: shared by the bot and the HUD's edge marker. */
export function bearing(s: ShipState, x: number, z: number): { d: number; off: number } {
  const dx = x - s.x, dz = z - s.z;
  return { d: dhypot(dx, dz), off: angleDelta(s.heading, datan2(-dz, dx)) };
}
