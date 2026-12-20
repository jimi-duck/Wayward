import type { Stats } from '../sim/stats';

// ── the Duel's ships ───────────────────────────────────────────────────────
// Two players, one ship each, no upgrades (owner, 19 December 2026): the ship
// you pick is your build. Every ship is one the game already flies, the
// Wayward and the hulls of the factions, so the roster borrows their names,
// their models (`kind`, drawn by render/enemies.ts or render/wayward.ts) and
// their character, and the rules in sim/duel/ fly them all with the player's
// own flight model and guns (sim/ship.ts, sim/weapons.ts). Numbers come from
// `npm run pilot:duel` (docs/BALANCE-DUEL.md).

export type DuelShipId = 'wayward' | 'scout' | 'raptor' | 'lancer' | 'warbird' | 'stalker';

/** The second button: a torpedo, a mine dropped astern, or nothing. */
export type Second = 'torpedo' | 'mine';

export interface DuelShip {
  id: DuelShipId;
  /** The name on the picker. */
  name: string;
  /** One line: how it fights. */
  line: string;
  /** Who builds it, for the picker's chip. */
  maker: string;
  /** The model drawn for it. */
  kind: 'wayward' | 'scout' | 'raptor' | 'lancer' | 'warbird' | 'stalker';
  /** Hull radius: what a lance must come within to hit. */
  r: number;
  /** Hull points, and the shield that soaks hits first and comes back after a quiet spell. */
  hull: number;
  shield: number;
  second: Second;
  /** Changes from the stock Wayward's stat block (sim/stats.ts BASE). */
  stats: Partial<Stats>;
  /** Picker bars, 1 to 5: speed, handling, armour, firepower. Shown, never used by the rules. */
  bars: { speed: number; handling: number; armour: number; firepower: number };
}

export const DUEL_SHIPS: readonly DuelShip[] = [
  {
    id: 'wayward', name: 'Wayward', maker: 'Obedience class hauler', kind: 'wayward', line: 'All-rounder. Twin lasers and a two-torpedo rack.',
    r: 1.4, hull: 22, shield: 6, second: 'torpedo',
    stats: { torpedoes: true, torpRack: 2 },
    bars: { speed: 3, handling: 3, armour: 3, firepower: 3 },
  },
  {
    id: 'scout', name: 'Interceptor', maker: 'Gutter', kind: 'scout', line: 'Fastest on the field. Quick light guns, short rolls, thin skin.',
    r: 1.5, hull: 18, shield: 4, second: 'torpedo',
    stats: { topSpeed: 1.22, accel: 1.25, turn: 1.25, laserCooldown: 0.16, laserDamage: 1.1, rollCooldown: 0.6, torpedoes: true, torpRack: 1, torpReload: 5 },
    bars: { speed: 5, handling: 5, armour: 1, firepower: 2 },
  },
  {
    id: 'raptor', name: 'Strike fighter', maker: 'Gutter', kind: 'raptor', line: 'Fires torpedoes in pairs. Lives on the second button.',
    r: 1.7, hull: 20, shield: 4, second: 'torpedo',
    stats: { topSpeed: 1.1, accel: 1.1, turn: 1.05, laserDamage: 1.15, torpedoes: true, torpRack: 3, torpSalvo: 2, torpReload: 4.2 },
    bars: { speed: 4, handling: 3, armour: 2, firepower: 4 },
  },
  {
    id: 'lancer', name: 'Heavy cruiser', maker: 'Custody', kind: 'lancer', line: 'Slow and armoured. Three lances fan out with every shot.',
    r: 2.6, hull: 34, shield: 8, second: 'torpedo',
    stats: { topSpeed: 0.8, accel: 0.75, turn: 0.72, laserLances: 3, laserSpread: 0.085, laserCooldown: 0.42, laserDamage: 1.35, bankShot: 13, torpedoes: true, torpRack: 1, torpReload: 6 },
    bars: { speed: 1, handling: 1, armour: 5, firepower: 4 },
  },
  {
    id: 'warbird', name: 'Plasma cruiser', maker: 'Office', kind: 'warbird', line: 'Slow plasma bolts that bend onto their target.',
    r: 2.6, hull: 32, shield: 6, second: 'torpedo',
    stats: { topSpeed: 0.86, accel: 0.85, turn: 0.82, laserHoming: 2.1, laserDamage: 2.3, laserCooldown: 0.5, laserSpeed: 68, laserLife: 1.55, bankShot: 15, torpedoes: true, torpRack: 1, torpReload: 6 },
    bars: { speed: 2, handling: 2, armour: 4, firepower: 4 },
  },
  {
    id: 'stalker', name: 'Hunter', maker: 'Gutter', kind: 'stalker', line: 'Drops mines astern. Draw them into a chase.',
    r: 1.6, hull: 22, shield: 4, second: 'mine',
    stats: { topSpeed: 1.08, accel: 1.15, turn: 1.12, laserDamage: 1.3, mines: true, mineMax: 4, mineDamage: 8, mineBlast: 6.5, mineTrigger: 4.2, mineLife: 20 },
    bars: { speed: 4, handling: 4, armour: 2, firepower: 3 },
  },
];

export const duelShip = (id: DuelShipId): DuelShip => DUEL_SHIPS.find((s) => s.id === id) ?? DUEL_SHIPS[0]!;

/** The arena: a disc of this radius, rock in a band round the middle, spawns on a ring. */
export const ARENA = {
  radius: 222,
  /** Rock: how many, and the band they sit in. */
  rocks: 46, rockInner: 40, rockOuter: 175, rockMin: 3, rockMax: 11,
  /** Spawn points sit on this ring; rock keeps this far clear of them. */
  spawnRing: 195, spawns: 8, spawnClear: 26,
  /** The fence: sentinels on the edge, this many, with a laser between each pair. Nothing flies through it. */
  sentinels: 28,
};

/** How many pilots one arena takes (the room's seats). */
export const MAX_PILOTS = 8;
/** Places for bots after the pilots' seats: they keep a quiet arena busy. */
export const BOT_SLOTS = 2;
/** Every ship place in a duel: the pilots' seats, then the bots'. */
export const SHIP_SLOTS = MAX_PILOTS + BOT_SLOTS;
/** Online, bots keep the arena at this many ships: alone you fight two, two pilots get one, three or more none. */
export const ARENA_FILL = 3;
/** How sharp the arena's bots fly (0 to 1). */
export const ARENA_BOT_SKILL = 0.5;

/** The rules' numbers. */
export const DUEL = {
  /** Seconds dead before the respawn, and of protection after it (no fire, no damage). */
  respawn: 4, protect: 2,
  /** The shield comes back after this long without a hit, at this many points a second. */
  shieldDelay: 4, shieldRate: 2.5,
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
  /** Salvage cells: the first drop, then one every this many seconds, at the centre. */
  cellFirst: 45, cellEvery: 75, cellLife: 30, cellR: 2.2,
  /** What a cell gives, for this many seconds. */
  rapidFor: 8, overdriveFor: 8, overdrive: 1.5,
};

export type CellKind = 'shield' | 'rapid' | 'overdrive' | 'repair';
export const CELL_ORDER: readonly CellKind[] = ['rapid', 'shield', 'overdrive', 'repair'];
export const CELL_NAME: Record<CellKind, string> = { shield: 'Shield cell', rapid: 'Rapid fire', overdrive: 'Overdrive', repair: 'Hull patch' };
