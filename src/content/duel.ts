import type { Stats } from '../sim/stats';

// ── the Duel: two armies ───────────────────────────────────────────────────
// A battle between two of the game's factions (owner, 20 December 2026: "almost
// Star Wars Battlefront"). Each army flies a ladder of three of its own hulls:
// everyone starts in the first, and points in the battle (kills, pylons,
// turrets, hits and runs on the enemy gate) open the next two. No upgrades: the ship is the build. The models are the
// factions' own (render/enemies.ts) and the rules in sim/duel/ fly them with
// the player's flight model and guns (sim/ship.ts, sim/weapons.ts). Numbers
// come from `npm run pilot:duel` (docs/BALANCE-DUEL.md).

export type ArmyId = 'custody' | 'gutter' | 'office' | 'thren';

export type DuelShipId =
  | 'c_patrol' | 'c_enforcer' | 'c_cruiser'
  | 'g_interceptor' | 'g_striker' | 'g_hunter'
  | 'o_ambush' | 'o_shade' | 'o_plasma'
  | 't_mote' | 't_weaver' | 't_lancer';

/** The second button: a torpedo, a mine dropped astern. */
export type Second = 'torpedo' | 'mine';

/** What sets a ship apart beyond its numbers. Some are only numbers (shown so the player knows); four are rules in
 *  sim/duel/world.ts: `flush` (a roll racks a torpedo), `bulwark` (rock and the fence can't hurt it, the shield comes
 *  back sooner), `ghost` (after a roll nothing can lock it or mark it until it fires), `regrow` (the Thren's grown
 *  hull heals once its shield is full). */
export type TraitId = 'flush' | 'lock' | 'bulwark' | 'dash' | 'salvo' | 'mines' | 'ghost' | 'plasma' | 'regrow';

/** A Duel's special (owner, 25 December 2026: "every ship should have its own unique special ability"; the roll and
 *  the quick turn are gone from a Duel). One button (the old roll key), then a cooldown. The rules live in
 *  sim/duel/world.ts `special`. */
export type SpecialId = 'rapid' | 'scan' | 'wall' | 'dash' | 'salvo' | 'minefield' | 'cloak' | 'smoke' | 'heavy' | 'mend' | 'web' | 'ram';

export const SPECIALS: Record<SpecialId, { name: string; line: string; cooldown: number; lasts: number }> = {
  rapid: { name: 'Rapid fire', line: 'Guns fire twice as fast for 4 seconds', cooldown: 14, lasts: 4 },
  scan: { name: 'Scan', line: 'Shows where they are for 6 seconds, through rock and cloak', cooldown: 16, lasts: 6 },
  wall: { name: 'Shield wall', line: 'Nothing gets through the front for 4 seconds', cooldown: 14, lasts: 4 },
  dash: { name: 'Dash', line: 'Jumps forward in an instant', cooldown: 7, lasts: 0.3 },
  salvo: { name: 'Full salvo', line: 'Every torpedo in the rack at once', cooldown: 16, lasts: 0 },
  minefield: { name: 'Minefield', line: 'A ring of mines round the ship', cooldown: 18, lasts: 0 },
  cloak: { name: 'Cloak', line: 'Gone from sight for 6 seconds, even close up; firing ends it', cooldown: 16, lasts: 6 },
  smoke: { name: 'Smoke', line: 'A cloud nobody can see into or through, for 10 seconds', cooldown: 16, lasts: 10 },
  heavy: { name: 'Plasma lance', line: 'One huge seeking bolt', cooldown: 12, lasts: 0 },
  mend: { name: 'Mend', line: 'Heals a third of the hull and fills the shield', cooldown: 22, lasts: 0 },
  web: { name: 'Web', line: 'A net: whatever it hits crawls for 4 seconds and can’t boost', cooldown: 12, lasts: 4 },
  ram: { name: 'Ram', line: 'Charges at double speed; whatever it hits takes a beating', cooldown: 14, lasts: 1.4 },
};

export interface DuelShip {
  id: DuelShipId;
  army: ArmyId;
  /** 0, 1, 2: the army's ladder. Higher tiers open with points in a battle (UNLOCK). */
  tier: number;
  /** The name on the picker and the table. */
  name: string;
  /** One line: how it fights. */
  line: string;
  /** The model drawn for it (render/enemies.ts), in its army's colours. */
  kind: 'wayward' | 'scout' | 'raptor' | 'lancer' | 'warbird' | 'stalker' | 'weaver';
  /** Hull radius: what a lance must come within to hit. */
  r: number;
  /** Hull points, and the shield that soaks hits first and comes back after a quiet spell. */
  hull: number;
  shield: number;
  second: Second;
  trait: TraitId;
  /** A Duel's special. */
  special: SpecialId;
  /** Changes from the stock Wayward's stat block (sim/stats.ts BASE). */
  stats: Partial<Stats>;
  /** Picker bars, 1 to 5: speed, handling, armour, firepower. Shown, never used by the rules. */
  bars: { speed: number; handling: number; armour: number; firepower: number };
}

export const TRAITS: Record<TraitId, { name: string; line: string }> = {
  flush: { name: 'Roll reload', line: 'Every roll racks a torpedo' },
  lock: { name: 'Long lock', line: 'Torpedoes find a target from further off' },
  bulwark: { name: 'Bulwark', line: 'Rock and the fence can’t hurt it; its shield comes back fast' },
  dash: { name: 'Quick roll', line: 'Rolls twice as often and further' },
  salvo: { name: 'Paired torpedoes', line: 'Two torpedoes leave at once' },
  mines: { name: 'Minelayer', line: 'Drops mines astern: lead a chase over them' },
  ghost: { name: 'Ghost roll', line: 'After a roll nothing can lock or mark it until it fires' },
  plasma: { name: 'Seeking plasma', line: 'Heavy bolts that bend onto a target' },
  regrow: { name: 'Grown hull', line: 'Once its shield is full, the hull heals itself' },
};

export const DUEL_SHIPS: readonly DuelShip[] = [
  // ── Custody: the Company's lawmen. Armour and steady guns; slow to start, hard to stop.
  {
    id: 'c_patrol', army: 'custody', tier: 0, name: 'Patrol fighter', kind: 'scout', line: 'Twin lances and a two-torpedo rack. Steady.',
    r: 1.5, hull: 27, shield: 6, second: 'torpedo', trait: 'flush', special: 'rapid',
    stats: { topSpeed: 1.05, accel: 1.05, turn: 1.08, laserLances: 2, laserSpread: 0.05, laserCooldown: 0.3, laserDamage: 0.9, torpedoes: true, torpRack: 2, torpReload: 4.5, grip: 0.12 },
    bars: { speed: 3, handling: 3, armour: 2, firepower: 2 },
  },
  {
    id: 'c_enforcer', army: 'custody', tier: 1, name: 'Enforcer', kind: 'raptor', line: 'Heavier guns and a three-torpedo rack that locks from far off.',
    r: 1.8, hull: 35, shield: 7, second: 'torpedo', trait: 'lock', special: 'scan',
    stats: { topSpeed: 1.0, accel: 1.0, turn: 0.95, laserDamage: 1.4, laserCooldown: 0.24, torpedoes: true, torpRack: 3, torpReload: 4, torpSeek: 140, grip: 0.12 },
    bars: { speed: 3, handling: 2, armour: 3, firepower: 4 },
  },
  {
    id: 'c_cruiser', army: 'custody', tier: 2, name: 'Heavy cruiser', kind: 'lancer', line: 'Slow and armoured. Three lances fan out with every shot.',
    r: 2.6, hull: 50, shield: 12, second: 'torpedo', trait: 'bulwark', special: 'wall',
    stats: { topSpeed: 0.76, accel: 0.7, turn: 0.66, laserLances: 3, laserSpread: 0.085, laserCooldown: 0.4, laserDamage: 1.55, bankShot: 12, torpedoes: true, torpRack: 2, torpReload: 5, grip: 0.12 },
    bars: { speed: 1, handling: 1, armour: 5, firepower: 5 },
  },
  // ── The Gutter: raiders. Fast, light, and fond of torpedoes.
  {
    id: 'g_interceptor', army: 'gutter', tier: 0, name: 'Interceptor', kind: 'scout', line: 'Fastest on the field. Quick light guns, thin skin.',
    r: 1.5, hull: 27, shield: 5, second: 'torpedo', trait: 'dash', special: 'dash',
    stats: { topSpeed: 1.3, accel: 1.45, turn: 1.4, laserCooldown: 0.15, laserDamage: 1.05, rollCooldown: 0.5, rollKick: 0.8, torpedoes: true, torpRack: 1, torpReload: 5, grip: 0.07 },
    bars: { speed: 5, handling: 5, armour: 1, firepower: 2 },
  },
  {
    id: 'g_striker', army: 'gutter', tier: 1, name: 'Strike fighter', kind: 'raptor', line: 'Fires torpedoes in pairs. Lives on the second button.',
    r: 1.7, hull: 31, shield: 6, second: 'torpedo', trait: 'salvo', special: 'salvo',
    stats: { topSpeed: 1.18, accel: 1.2, turn: 1.1, laserDamage: 1.05, torpedoes: true, torpRack: 4, torpSalvo: 2, torpReload: 3.8, torpTurn: 4.2, grip: 0.07 },
    bars: { speed: 4, handling: 4, armour: 2, firepower: 4 },
  },
  {
    id: 'g_hunter', army: 'gutter', tier: 2, name: 'Hunter', kind: 'stalker', line: 'Hard-hitting guns and a mine rack. Lead them into a chase.',
    r: 1.7, hull: 38, shield: 8, second: 'mine', trait: 'mines', special: 'minefield',
    stats: { topSpeed: 1.22, accel: 1.3, turn: 1.2, laserDamage: 1.5, laserCooldown: 0.2, rollCooldown: 0.7, mines: true, mineMax: 5, mineDamage: 9, mineBlast: 7, mineTrigger: 4.6, mineLife: 22, grip: 0.07 },
    bars: { speed: 4, handling: 4, armour: 3, firepower: 5 },
  },
  // ── The Office: quiet hunters. They strike from where you aren't looking.
  {
    id: 'o_ambush', army: 'office', tier: 0, name: 'Ambush fighter', kind: 'scout', line: 'Rolls out of sight. Strike, roll, strike again.',
    r: 1.5, hull: 26, shield: 6, second: 'torpedo', trait: 'ghost', special: 'cloak',
    stats: { topSpeed: 1.2, accel: 1.25, turn: 1.25, laserDamage: 1.25, laserCooldown: 0.22, rollCooldown: 0.8, torpedoes: true, torpRack: 2, torpReload: 5, grip: 0.05, drift: true },
    bars: { speed: 4, handling: 4, armour: 1, firepower: 3 },
  },
  {
    id: 'o_shade', army: 'office', tier: 1, name: 'Shade', kind: 'stalker', line: 'Ghost roll and mines: vanish, and leave something behind.',
    r: 1.6, hull: 34, shield: 6, second: 'mine', trait: 'ghost', special: 'smoke',
    stats: { topSpeed: 1.15, accel: 1.2, turn: 1.15, laserDamage: 1.25, laserCooldown: 0.22, rollCooldown: 0.8, mines: true, mineMax: 4, mineDamage: 8, mineBlast: 6.5, mineTrigger: 4.2, mineLife: 20, grip: 0.05, drift: true },
    bars: { speed: 4, handling: 4, armour: 2, firepower: 3 },
  },
  {
    id: 'o_plasma', army: 'office', tier: 2, name: 'Plasma cruiser', kind: 'warbird', line: 'Slow plasma bolts that bend onto their target and hit hard.',
    r: 2.3, hull: 44, shield: 9, second: 'torpedo', trait: 'plasma', special: 'heavy',
    stats: { topSpeed: 0.86, accel: 0.85, turn: 0.8, laserHoming: 2.6, laserDamage: 2.7, laserCooldown: 0.48, laserSpeed: 70, laserLife: 2, bankShot: 14, torpedoes: true, torpRack: 2, torpReload: 5, grip: 0.05, drift: true },
    bars: { speed: 2, handling: 2, armour: 4, firepower: 5 },
  },
  // ── The Thren: not people. Grown ships, drawn to moving Cyrite; they heal, and they swarm.
  {
    id: 't_mote', army: 'thren', tier: 0, name: 'Mote', kind: 'scout', line: 'A small grown fighter. Quick, light, and it heals between fights.',
    r: 1.5, hull: 27, shield: 5, second: 'torpedo', trait: 'regrow', special: 'mend',
    stats: { topSpeed: 1.14, accel: 1.15, turn: 1.15, laserLances: 2, laserSpread: 0.04, laserCooldown: 0.24, laserDamage: 0.9, torpedoes: true, torpRack: 1, torpReload: 5, grip: 0.02, drift: true },
    bars: { speed: 4, handling: 4, armour: 2, firepower: 2 },
  },
  {
    id: 't_weaver', army: 'thren', tier: 1, name: 'Web layer', kind: 'weaver', line: 'Spins pods astern that burst when a ship comes close.',
    r: 1.6, hull: 35, shield: 6, second: 'mine', trait: 'mines', special: 'web',
    stats: { topSpeed: 1.1, accel: 1.15, turn: 1.1, laserDamage: 1.2, laserCooldown: 0.24, mines: true, mineMax: 5, mineDamage: 8, mineBlast: 7.5, mineTrigger: 4.8, mineLife: 22, grip: 0.02, drift: true },
    bars: { speed: 4, handling: 3, armour: 2, firepower: 3 },
  },
  {
    id: 't_lancer', army: 'thren', tier: 2, name: 'Spine lancer', kind: 'lancer', line: 'A long grown hull. One slow, heavy spine that flies far, and a hull that heals.',
    r: 2.4, hull: 46, shield: 9, second: 'torpedo', trait: 'regrow', special: 'ram',
    stats: { topSpeed: 0.9, accel: 0.85, turn: 0.82, laserDamage: 2.5, laserCooldown: 0.46, laserSpeed: 140, laserLife: 1.6, bankShot: 12, torpedoes: true, torpRack: 2, torpReload: 5, grip: 0.02, drift: true },
    bars: { speed: 2, handling: 2, armour: 4, firepower: 5 },
  },
];

export const duelShip = (id: DuelShipId): DuelShip => DUEL_SHIPS.find((s) => s.id === id) ?? DUEL_SHIPS[0]!;

export interface Army {
  id: ArmyId;
  name: string;
  /** One line on the picker. */
  line: string;
  /** The ladder, tier 0 to 2. */
  ships: readonly [DuelShipId, DuelShipId, DuelShipId];
}

export const ARMIES: Record<ArmyId, Army> = {
  custody: { id: 'custody', name: 'Custody', line: 'The government’s police. Armour and steady guns.', ships: ['c_patrol', 'c_enforcer', 'c_cruiser'] },
  gutter: { id: 'gutter', name: 'The gangs', line: 'Raiders. Fast, light and fond of torpedoes.', ships: ['g_interceptor', 'g_striker', 'g_hunter'] },
  office: { id: 'office', name: 'The secret police', line: 'Quiet hunters. Cloaks, mines and plasma.', ships: ['o_ambush', 'o_shade', 'o_plasma'] },
  thren: { id: 'thren', name: 'The Thren', line: 'Not human. Grown ships that heal, swarm and lay webs.', ships: ['t_mote', 't_weaver', 't_lancer'] },
};
export const ARMY_ORDER: readonly ArmyId[] = ['custody', 'gutter', 'office', 'thren'];
export const isArmy = (x: unknown): x is ArmyId => typeof x === 'string' && (ARMY_ORDER as readonly string[]).includes(x);

/** Points in a battle (kills, turrets, pylons, gate damage, runs) that open the next ship on the ladder. */
export const UNLOCK = [0, 5, 12] as const;
/** The ship a pilot with these points flies. */
export function shipFor(army: ArmyId, points: number): DuelShipId {
  const tier = points >= UNLOCK[2] ? 2 : points >= UNLOCK[1] ? 1 : 0;
  return ARMIES[army].ships[tier];
}

/** The two armies of a battle, from the first ships in it: the first one's army, then the next army that differs
 *  among them, else the one after it in the order. The arena (worker/duel.ts) uses the same rule. */
export function armiesOf(ships: ReadonlyArray<DuelShipId | null | undefined>): [ArmyId, ArmyId] {
  const seen = ships.filter((s): s is DuelShipId => !!s).map((s) => duelShip(s).army);
  const a = seen[0] ?? 'custody';
  const b = seen.find((x) => x !== a) ?? ARMY_ORDER[(ARMY_ORDER.indexOf(a) + 1) % ARMY_ORDER.length]!;
  return [a, b];
}

/** A few words on what the battle is about, by who is in it (either way round). */
export const BRIEFS: Record<string, string> = {
  'custody/gutter': 'The gangs want Custody’s gate for smuggling. Custody want theirs shut for good. Break their gate first.',
  'custody/office': 'The secret police want both gates. Custody won’t have it. Whoever holds a gate holds the lane.',
  'gutter/office': 'The secret police pay the gangs to stay off their lanes. Somebody didn’t listen. Take their gate.',
  'custody/thren': 'A Thren swarm is growing through a jump gate. Custody shut it, or the lane is theirs.',
  'gutter/thren': 'The gangs hauled Cyrite past a Thren nest. Now the swarm has a gate of its own.',
  'office/thren': 'The secret police tried to steer a Thren swarm through a gate. It came out the other side.',
};
export const briefFor = (a: ArmyId, b: ArmyId): string => BRIEFS[[a, b].sort().join('/')] ?? '';

/** The field (owner, 21 December 2026: "a longer field"): a long oval lane between the two gates, `long` from the middle
 *  to either end and `wide` to either side, fenced by sentinels; rock scattered along it, the water round each gate and
 *  its approach kept clear. */
export const ARENA = {
  long: 540, wide: 250,
  /** Rock: how many, how big, and how close to the fence it may sit. */
  rocks: 130, rockMin: 3, rockMax: 14, rockEdge: 0.9,
  /** Spawns keep this clear of rock. */
  spawnClear: 26,
  /** The fence: sentinels round the edge, this many, with a laser between each pair. Nothing flies through it. */
  sentinels: 56,
};
/** Whether a point is past the fence (`pad` inside it), and how far out: 1 on the fence. The oval is the lane's unless
 *  another is given (a Duel's field, its fence closing in). */
export function fenceAt(x: number, z: number, pad = 0, long: number = ARENA.long, wide: number = ARENA.wide): number {
  const a = Math.max(1, long - pad), b = Math.max(1, wide - pad);
  return (x * x) / (a * a) + (z * z) / (b * b);
}

/** How many pilots one arena takes (the room's seats), and at most on one side. */
export const MAX_PILOTS = 8;
export const SIDE_MAX = 4;
/** Places for bots after the pilots' seats, half a side: they keep each side at its fill. */
export const BOT_SLOTS = 8;
/** Every ship place in a battle: the pilots' seats, then the bots'. */
export const SHIP_SLOTS = MAX_PILOTS + BOT_SLOTS;
/** Bots keep each side at this many ships: alone you fly with two and against three. */
export const ARENA_FILL = 3;

/** The kind of battle (owner, 24 December 2026: "more about battling it out against another player"): Gate War, two
 *  armies with a gate each, or a Duel, one pilot against one in rounds on a small mirrored field (`MATCH`). */
export type BattleMode = 'war' | 'duel';
/** What a battle's creator chooses: the kind of battle; for Gate War, bots fill each side to `fill` ships (0: no bots),
 *  and `goal`, each side's lives (a short, standard or long battle). A Duel has neither: a bot holds an empty corner. */
export interface BattleSettings { fill: number; goal: number; mode: BattleMode }
export const FILL_CHOICES = [0, 2, 3, 4] as const;
export const GOAL_CHOICES = [15, 25, 40] as const;
export const GOAL_NAME: Record<number, string> = { 15: 'Short', 25: 'Standard', 40: 'Long' };
export const DEFAULT_SETTINGS: BattleSettings = { fill: ARENA_FILL, goal: 25, mode: 'war' };
/** Settings from the wire or a link, held to the choices on offer. */
export function cleanSettings(x: unknown): BattleSettings {
  const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
  const fill = (FILL_CHOICES as readonly number[]).includes(Number(o.fill)) ? Number(o.fill) : DEFAULT_SETTINGS.fill;
  const goal = (GOAL_CHOICES as readonly number[]).includes(Number(o.goal)) ? Number(o.goal) : DEFAULT_SETTINGS.goal;
  // a Duel has no bots but the one that holds an empty corner, and no lives
  if (o.mode === 'duel') return { fill: 1, goal: DEFAULT_SETTINGS.goal, mode: 'duel' };
  return { fill, goal, mode: 'war' };
}

/** Every Duel field's rock (each map's layout is in DUEL_MAPS): how big the scatter and the big rocks are, how close to
 *  the fence, how much room is kept round each start. */
export const DUEL_FIELD = {
  rockMin: 3, rockMax: 10, boulderMin: 15, boulderMax: 24, rockEdge: 0.86,
  spawnClear: 45,
  /** The fence: this many Sentinels round the oval. */
  sentinels: 64,
};
/** A rock wall in a Duel's map, from one point to another: a rock every `step`, `thick` either side of the line at random,
 *  sized `r`; `gaps` are distances along it left open, `gapHalf` either side. Its twin through the middle comes free. */
export interface DuelWall { from: readonly [number, number]; to: readonly [number, number]; step: number; r: readonly [number, number]; thick: number; gaps: readonly number[]; gapHalf: number }
/** A pair of jump gates: fly into one's face and come out of the other's face, going the way it faces (`a`, `b`: the way
 *  each face looks, as a heading). Into the back, out of the back. */
export interface DuelGatePair { a: readonly [number, number, number]; b: readonly [number, number, number] }
/** A Duel's battle map (owner, 25 December: every map different, jump gates between two places, "fun but real
 *  gameplay"). Everything is placed with its twin through the middle, so neither end is better off. */
export interface DuelMap {
  id: DuelMapId; name: string; line: string;
  /** The sky's palette (render/sky.ts), so each map has its own look. */
  palette: number;
  long: number; wide: number; spawnX: number;
  walls: readonly DuelWall[];
  clusters: ReadonlyArray<readonly [number, number]>; clusterRocks: number; clusterSpread: number;
  boulders: number; scatter: number;
  /** Dust clouds: x, z, radius. */
  clouds: ReadonlyArray<readonly [number, number, number]>;
  gates: readonly DuelGatePair[];
  /** Where a supply drop can land (each with its twin). */
  drops: ReadonlyArray<readonly [number, number]>;
}
export type DuelMapId = 'belt' | 'split' | 'hollow' | 'open' | 'lanes';
const E = 0, W = Math.PI, N = Math.PI / 2, S = -Math.PI / 2;
/** The hollow's ring of rock: an octagon, open north and south. */
const RING = 96, RD = RING * Math.SQRT1_2;
const ringWall = (from: [number, number], to: [number, number], gaps: number[]): DuelWall => ({ from, to, step: 8, r: [6, 8], thick: 2, gaps, gapHalf: 20 });
export const DUEL_MAPS: readonly DuelMap[] = [
  {
    id: 'belt', name: 'The Belt', line: 'A rock belt across the middle with three ways through, and a gate from corner to corner',
    palette: 0, long: 500, wide: 300, spawnX: 420,
    walls: [{ from: [0, -300], to: [0, 300], step: 15, r: [5, 12], thick: 40, gaps: [130, 300, 470], gapHalf: 32 }],
    clusters: [[230, 150], [-210, 170], [60, 220]], clusterRocks: 9, clusterSpread: 55, boulders: 7, scatter: 24,
    clouds: [[160, -110, 44], [330, 200, 38], [-60, 240, 36]],
    gates: [{ a: [-290, 170, E], b: [290, -170, W] }],
    drops: [[0, 0], [0, 170]],
  },
  {
    id: 'split', name: 'Twin Fields', line: 'Two fields walled apart: gates, or one narrow pass in the middle. The radar hears through rock',
    palette: 7, long: 560, wide: 300, spawnX: 450,
    walls: [{ from: [0, -300], to: [0, 300], step: 8, r: [7, 9], thick: 3, gaps: [300], gapHalf: 16 }],
    clusters: [[250, 130], [200, -150]], clusterRocks: 8, clusterSpread: 50, boulders: 6, scatter: 22,
    clouds: [[260, 10, 34], [120, -60, 26]],
    gates: [{ a: [-150, 190, W], b: [150, -190, E] }, { a: [-150, -190, W], b: [150, 190, E] }],
    drops: [[-200, 0]],
  },
  {
    id: 'hollow', name: 'The Hollow', line: 'A ring of rock round a quiet middle where the drops land; two gates drop you inside',
    palette: 8, long: 460, wide: 280, spawnX: 390,
    walls: [
      ringWall([RING, 0], [RD, RD], []), ringWall([RD, RD], [0, RING], [RING * 0.77]), ringWall([0, RING], [-RD, RD], [0]),
      ringWall([-RD, RD], [-RING, 0], []),
    ],
    clusters: [[250, 170], [-210, 170]], clusterRocks: 8, clusterSpread: 45, boulders: 5, scatter: 26,
    clouds: [[230, -130, 40], [-130, 200, 32]],
    gates: [{ a: [-300, 150, W], b: [40, 0, E] }, { a: [300, -150, E], b: [-40, 0, W] }],
    drops: [[0, 0]],
  },
  {
    id: 'open', name: 'Open Sky', line: 'Wide and nearly empty: speed, the radar and dust decide it; gates link the far corners',
    palette: 4, long: 620, wide: 340, spawnX: 540,
    walls: [],
    clusters: [[300, 180], [-150, -210]], clusterRocks: 7, clusterSpread: 50, boulders: 4, scatter: 16,
    clouds: [[200, 0, 30], [380, 200, 28], [60, 230, 26], [-300, 130, 30], [130, -130, 24]],
    gates: [{ a: [-450, 170, E], b: [450, -170, W] }, { a: [-450, -170, E], b: [450, 170, W] }],
    drops: [[0, 0], [0, 240]],
  },
  {
    id: 'lanes', name: 'The Lanes', line: 'Two long walls make three lanes; a gate links the outer two',
    palette: 6, long: 520, wide: 300, spawnX: 440,
    walls: [{ from: [-400, 105], to: [400, 105], step: 10, r: [5, 8], thick: 6, gaps: [200, 400, 600], gapHalf: 28 }],
    clusters: [[220, 30], [-140, -40]], clusterRocks: 6, clusterSpread: 35, boulders: 4, scatter: 20,
    clouds: [[250, 195, 32], [-260, 195, 28], [120, 40, 22]],
    gates: [{ a: [0, 205, N], b: [0, -205, S] }],
    drops: [[0, 0], [0, 200]],
  },
];
export const duelMap = (i: number): DuelMap => DUEL_MAPS[((i % DUEL_MAPS.length) + DUEL_MAPS.length) % DUEL_MAPS.length]!;
/** A Duel's jump gate: how wide its throat is (a ship within this of the middle goes through), how long before the same
 *  ship can go through again, how far out of the other face it comes. */
export const WARP = { throat: 7, again: 2, out: 6 };

/** Pilots in a Duel: one a corner. */
export const DUEL_PILOTS = 2;
/** A Duel's rounds: one life each, first to `toWin` rounds takes the match. */
export const MATCH = {
  toWin: 3,
  /** Seconds to pick a ship: both at once and unseen (the first round, or after a draw), or one after the other: the
   *  last round's winner first, then the loser, who sees what they took. */
  pickFor: 15, firstFor: 9, secondFor: 9,
  /** The count before a round, and the round's result after it. */
  countFor: 3, endFor: 4,
  /** The fence closes in from `closeFrom` seconds to `closeBy`, down to `closeTo` of its size, so nobody can stall. */
  closeFrom: 55, closeBy: 100, closeTo: 0.2,
  /** A round still on at `cap` seconds goes to the pilot with more of their ship left; a tie is a draw. */
  cap: 150,
  /** Every hit in a Duel is divided by this (Gate War's damage at 1). It was 2.2 and fights dragged; at 1 a round runs about a minute. */
  armour: 1.0,
  /** And a torpedo this share again: with no roll to dodge one, every torpedo found its mark. */
  torpedo: 0.6,
};
/** In a Duel, the share of a hit each ship takes, on top of `MATCH.armour`. Gate War's ladders make the third ship of
 *  each army the strongest on purpose; in a Duel anyone may pick any ship, so the strong take more and the light take
 *  less. Fitted by `npm run pilot:duel-match` (docs/BALANCE-DUEL-MATCH.md) so no ship wins most of its rounds. */
export const DUEL_TAKES: Record<DuelShipId, number> = {
  c_patrol: 0.88, c_enforcer: 0.96, c_cruiser: 1.7,
  g_interceptor: 0.84, g_striker: 1.46, g_hunter: 1.27,
  o_ambush: 0.89, o_shade: 0.72, o_plasma: 1.43,
  t_mote: 1.02, t_weaver: 0.69, t_lancer: 1.12,
};
/** A ship's place in the roster, 1 up (0: none), as a Duel's pick travels in a pilot's controls; and back. */
export const pickCode = (id: DuelShipId): number => DUEL_SHIPS.findIndex((s) => s.id === id) + 1;
export const pickedShip = (code: number): DuelShipId | null => DUEL_SHIPS[code - 1]?.id ?? null;
/** A battle's address: a few letters and digits, easy to read out. */
export const BATTLE_ID = /^[a-z0-9]{4,12}$/;
/** How sharp the bots fly (0 to 1). */
export const ARENA_BOT_SKILL = 0.5;

/** A battle (owner, 21 December 2026): each army holds a jump gate at its end of the lane and every ship arrives
 *  through its own. Each side has lives (the owner: "each team get say 25 lives"): every ship it loses costs one, and
 *  every enemy run through its gate costs a fifth of what it started with (`runLives`; the run costs the runner
 *  nothing). A side out of lives loses. */
export const BATTLE = {
  /** Each side's lives unless the creator chose otherwise (GOAL_CHOICES). */
  goal: 25,
  /** Points towards your next ship: a kill 1, a turret 2, a pylon 2, a run 3. */
  turretPoints: 2, pylonPoints: 2, runPoints: 3,
  /** Seconds between battles: the result, then everyone back through their own gate in their first ship. */
  breakFor: 9,
};

/** The gates. Side 0's stands at -x, side 1's at +x, each facing the middle. In the flight plane a gate is its throat
 *  (open water `throat` either side of the axis) between two posts (the ring's body where it meets the plane). The
 *  ring itself can't be hurt. Its defences, from the field in: two shield pylons out in front (while both stand the
 *  throat is sealed), two turrets on the ring, and blades turning in the throat (only the middle is always open). After
 *  a run the throat shuts a while. */
export const GATE = {
  x: 455,
  /** The ring is the game's own jump gate at this scale (render/breakout.ts buildLane). */
  scale: 0.55,
  throat: 8.6, postZ: 10.2, postR: 1.9,
  /** Turrets: where (out towards the field, across), two on the ring and two on the approach; hull, reach, rate, bolt,
   *  and the rebuild. */
  turrets: [[2.5, -13.5], [2.5, 13.5], [36, -24], [36, 24]] as ReadonlyArray<readonly [number, number]>,
  turretHp: 26, turretRange: 110, turretEvery: 0.8, turretDamage: 1.7, turretSpeed: 85, turretLife: 1.6,
  turretRebuild: 30,
  /** Shield pylons: out in front of the gate (x towards the field, z either side), their size and hull, the rebuild. */
  pylonX: 80, pylonZ: 46, pylonR: 2.6, pylonHp: 50, pylonRebuild: 60,
  /** Blades: how many, how fast they turn (radians a second), the share of the throat they leave open in the middle, how
   *  wide each blade sweeps (radians either side of lying flat in the plane), and what a touch costs. */
  blades: 3, bladeSpin: 1.1, bladeOpen: 0.2, bladeArc: 0.3, bladeDamage: 16,
  /** The approach (owner, 21 December 2026: "well armed, mined and protected from quick fly through"). Mines in rows
   *  across the way in (out towards the field, across): set off by an enemy within `mineTrigger`, or shot; laid again
   *  after `mineRearm`. */
  mines: [[18, -5], [18, 5], [34, 0], [34, -11], [34, 11], [52, -6], [52, 6], [68, 0]] as ReadonlyArray<readonly [number, number]>,
  mineR: 1.4, mineTrigger: 4.5, mineBlast: 7, mineDamage: 12, mineRearm: 25,
  /** The damping field in front of the throat (`dampX` out, `dampZ` either side): an enemy ship in it flies at no more
   *  than this share of its top speed. */
  damp: 0.45, dampX: 75, dampZ: 22,
  /** After a run the blades close the whole throat for this long. */
  shutFor: 10,
  /** Spawns: this many in front of the gate, from `spawnFrom` out, spread across. */
  spawns: 5, spawnFrom: 22, spawnSpread: 9,
  /** Enemy ships within this of a gate (or a pylon) set off its alarm (the HUD says so). */
  alarmR: 140,
};

/** The rules' numbers. */
/** A Duel's boost: held, the ship goes up to `speed` times its top speed on a tank that lasts `drain` seconds and fills
 *  in `fill` once let go for `wait`; the guns are cold while it burns, so fleeing costs your fire. */
export const BOOST = { speed: 1.6, push: 1.8, drain: 3.5, fill: 7, wait: 1 };

/** A Duel's sight (world.ts `sight`): the other ship is seen inside `range` with no rock between, always inside
 *  `close`, and as far as `loudRange` for `loud` seconds after it fires (boosting is quiet: a boost that gave you away
 *  made running for rock useless). Unseen, it can't be locked. */
export const SIGHT = { range: 200, close: 36, loud: 2.5, loudRange: 600 };
/** A Duel's radar (owner, 25 December: a game of cat and mouse): every `every` seconds it sweeps, and a ship out of
 *  sight but within `range` shows as a rough contact (`blur` units off) for `fade` seconds if it is going faster than
 *  `quiet` of its top speed, boosting or loud. Slow and steady, or in dust, it stays off the scope. */
export const RADAR = { every: 3, range: 520, quiet: 0.55, blur: 30, fade: 2.8 };
/** Dust clouds in a Duel's field (each map's own, in DUEL_MAPS): a ship in one is seen only within `close`, and never
 *  shows on radar. */
export const DUST = { close: 26 };
/** A Duel's supply drop: one at a time, on the middle line (as far from both ends), the first `first` seconds in,
 *  then `every` seconds after the last was taken or ran out; it waits `life` seconds. Taking one is loud. */
export const DUEL_DROP = { first: 25, every: 30, life: 25, order: ['charge', 'repair', 'rapid', 'shield', 'charge', 'overdrive'] as readonly CellKind[] };
export const DUEL = {
  /** Seconds dead before the respawn, and of protection after it (no fire, no damage). */
  respawn: 4, protect: 2,
  /** A side whose gate is this much (a share of full) weaker comes back quicker, after this long. */
  behindBy: 0.25, respawnBehind: 2.5,
  /** The shield comes back after this long without a hit, at this many points a second. */
  shieldDelay: 4, shieldRate: 2.5,
  /** The Thren's grown hull: hull points a second once the shield is full and nothing has hit it for a while. */
  regrowRate: 1.6,
  /** A hard knock on rock: speed above which it hurts, and how much. */
  bumpSpeed: 18, bumpDamage: 1,
  /** The fence stings: this much on touching it, at most once in this many seconds. */
  fenceDamage: 1, fenceGap: 0.6,
  /** A ship knocked out by rock or the fence gives the kill to whoever hit it last, if that was this recent. */
  creditFor: 6,
  /** Mines: seconds between drops. */
  mineGap: 1.1,
  /** A torpedo goes off within this of a hull, rock or the end of its fuse. */
  torpFuse: 1.5,
  /** Ghost roll: seconds unseen after a roll. */
  ghostFor: 3,
  /** Salvage cells: the first drop, then one every this many seconds, somewhere in the field. */
  cellFirst: 40, cellEvery: 55, cellLife: 30, cellR: 2.2,
  /** What a cell gives, for this many seconds. */
  rapidFor: 8, overdriveFor: 8, overdrive: 1.5,
};

export type CellKind = 'shield' | 'rapid' | 'overdrive' | 'repair' | 'charge';
export const CELL_ORDER: readonly CellKind[] = ['rapid', 'shield', 'overdrive', 'repair'];
export const CELL_NAME: Record<CellKind, string> = { shield: 'Shield cell', rapid: 'Rapid fire', overdrive: 'Overdrive', repair: 'Hull patch', charge: 'Special charged' };
