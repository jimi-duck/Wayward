import type { PortStyle } from '../sim/site';
import type { Prop } from './situations';
import type { DuelShipId } from './duel';

// ── Race: three laps of a short track, two pilots and bots ─────────────────
// A kart racer in spirit (owner, 25 December 2026: "fun and casual"), in Wayward's own space: hold the line, drift
// through the corners, boost out of them. Nobody dies: a knock spins a ship out for a moment, never ends its race.
// The rules live in sim/race/; the tracks, ships and numbers are here. Plan: claude.ai/artifact/8fiwbJ4ygQnTmtAVYUvg12,
// docs/RACE.md. Numbers come from `npm run pilot:race` (docs/BALANCE-RACE.md).

export type TrackId = 'kellern' | 'lantern' | 'belt' | 'gates' | 'sentinel' | 'quarry' | 'ice' | 'wreck' | 'hollow' | 'nebula' | 'reef' | 'comet' | 'freeport' | 'flare' | 'well' | 'crown' | BenchTrackId;
/** Tracks for the bench and the tests only: never in a picker or a cup (BENCH_TRACKS). */
export type BenchTrackId = 'ribbon';

/** A piece of a track's centre line, laid down like a turtle from the start line racing east (sim/race/track.ts): a
 *  straight `['s', length, width]`, a bend left or right `['l' | 'r', radius, degrees, width]`, or a warp
 *  `['w', length, degrees]`: a jump gate at each end and no lane between, its length counted as flown (degrees plus
 *  for a left turn, so the exit can face anywhere). The lane eases from one width to the next. */
export type Seg = readonly ['s', number, number, Lift?] | readonly ['l' | 'r', number, number, number, Lift?] | readonly ['w', number, number, Lift?];

/** A piece's shape out of the plane, last in its row (docs/RACE.md "Ribbon lanes"): `rise` units climbed over the piece
 *  (below 0: down), `bank` degrees the lane leans (on a bend always into it; on a straight plus leans right), `twist` a
 *  whole roll of the lane round its centre line over the piece (1 rolls right, -1 left). Only the drawing reads it: the
 *  race underneath stays flat, so left and right on the lane are still left and right. The rises add up to nothing. */
export interface Lift { rise?: number; bank?: number; twist?: 1 | -1 }

/** A Sentinel fence across half the lane at `at` (a share of the lap): it blocks the left half, then the right, each
 *  for `period` seconds, `phase` seconds into its cycle at the go. Flying into the lit half spins a ship out. */
/** `flip`: the sides the other way round (Mirror class, sim/race/track.ts mirrorDef). */
export interface FenceDef { at: number; period: number; phase: number; flip?: true; door?: true }
/** Where the lane runs inside a wreck (docs/RACE.md "Wreck Field"), drawing only: from `lead` units before path piece
 *  `from` to `tail` units after piece `to`; ribs over the lane, plating round it, a breach where it comes out. Its
 *  fences are bulkhead doors (`door`). */
export interface HallDef { from: number; to: number; lead?: number; tail?: number }
/** A tunnel through a moon (docs/RACE.md "Hollow Moon"), drawing only: from `lead` units before path piece `from` to
 *  `tail` units after piece `to`, as a hall; pieces `hollow[0]` to `hollow[1]` are its hollow, where the bore opens into
 *  a chamber. The moon is drawn round it (sim/race/moon.ts moonOf), so the rest of the lap keeps well clear. */
export interface BoreDef extends HallDef { hollow: readonly [number, number] }
/** A stretch of gas (docs/RACE.md "Nebula Run"), drawing only: from `at` (a share of the lap) for `len` units the lane
 *  fades and lit buoys stand in for the rail's pylons. The rail still holds. */
export interface GasDef { at: number; len: number }

/** A freighter lane across the track (docs/RACE.md "Freighters"): at `at` (a share of the lap) a freighter crosses the
 *  lane every `period` seconds, each the other way from the last, `phase` seconds into its cycle at the go. Flying into
 *  one spins a ship out (a shield takes it). `flip`: the first one the other way (Mirror class). */
export interface CrossDef { at: number; period: number; phase: number; flip?: true }

/** A blast charge (docs/RACE.md "Blast charges"): set on or by the lane at `at` (a share of the lap), `off` units across
 *  it (right +), it goes off every `period` seconds, `phase` seconds into its cycle at the go. A ship within BLAST.r of
 *  it when it goes spins out (a shield takes it). Its lamp blinks faster for BLAST.warn seconds before. */
export interface BlastDef { at: number; off: number; period: number; phase: number }

/** An ice patch across the whole lane (docs/RACE.md "Ice"): from `at` (a share of the lap) for `len` units. On it a
 *  ship grips at ICE.grip of its usual grip and a drift charges ICE.charge times as fast. */
export interface IceDef { at: number; len: number }

/** A shortcut (docs/RACE.md "Shortcuts"): the rail on the inside of bend `piece` (an index in `path`) stands open
 *  from `lead` units before the bend to `tail` units after it (30 each unless said), onto dust across the bend's
 *  inside. `side` (-1 left, 1 right) only for a straight. Dust holds a ship to RACE.dust of its speed, so the cut pays
 *  only taken well: on a boost, a strip's push or a big mini boost. */
export interface CutDef { piece: number; lead?: number; tail?: number; side?: -1 | 1 }

/** A boost strip on the lane: from `at` (a share of the lap from the line) for `len` units, `off` across the lane
 *  (-1 the left edge, 1 the right), `w` wide. */
export interface StripDef { at: number; len: number; off: number; w: number }

/** Scenery that is also solid: a rock off the lane, `off` units from the centre line at `at` (negative: left). A
 *  track's `pillars` are the same on the lane: crystal columns to fly round (the bots steer round them). */
export interface RockDef { at: number; off: number; r: number }

/** A station from the open game standing by the track (render/stations.ts), in the track's own coordinates. Solid out to
 *  `r` units round where it stands, if `r` is given. */
export interface PropDef { style: PortStyle; name: string; x: number; z: number; y?: number; rot: number; scale: number; r?: number }

/** What stands round a track and only stands there (render/racetrack.ts Scenery), `off` units across from the centre
 *  line at `at` (a share of the lap; negative off: left), `y` up, `turn` radians more, `scale` times its size. A crowd is
 *  a block of parked ships watching, lamps on; a panel is a holo sign (`text`, `sub` under it, gold for a caution); a
 *  site is one of the open game's (content/situations.ts), a station one of its ports (named by `text`). Keep it more
 *  than 50 units off the lane: it isn't solid. */
export type DressKind = 'crowd' | 'hauler' | 'panel' | Prop | PortStyle;
export interface DressDef { kind: DressKind; at: number; off: number; y?: number; turn?: number; scale?: number; text?: string; sub?: string; tone?: 'teal' | 'gold' }

/**
 * Something solid that moves across the lane (docs/RACE.md "Thren Reef", "Comet Tail"), at `at` round the lap, `r`
 * units round. `sway`: a reef tendril swinging through the lane, `off` ± `amp` across it, there and back once a
 * `period`. `drift`: a lump of comet ice crossing from one edge to the other once a `period` (MOVER.edge past each
 * edge), to the right for a positive `off`, to the left for a negative one. `phase` (seconds) staggers them.
 */
export interface MoverDef { at: number; kind: 'sway' | 'drift'; r: number; period: number; phase: number; off: number; amp?: number; look?: 'pod' }

/**
 * A stretch where a star's flares blow across the lane (docs/RACE.md "Flare Sprint"): from `at` round the lap for
 * `len` units. Once a `period` (seconds; `phase` staggers it) the lane warns for FLARE.warn seconds, then a flare
 * blows for FLARE.blow, toward the right for `dir` 1 and the left for -1. It carries every ship across; one carried
 * (not steering against it, and not yet pinned on the far rail) fills its boost tank.
 */
export interface FlareDef { at: number; len: number; period: number; phase: number; dir: 1 | -1 }
/** A black hole at the centre of a bend (path `piece`, a left or a right): the inside edge has no rail. Close to that
 *  edge the hole's pull flings a ship on, faster the closer it flies, and leans it in; over the edge it drags the ship
 *  in through heavy dust until it steers out or the marshal tows it. */
export interface WellDef { piece: number }
/** The Threshold, the last gate: a ring too big to be a gate standing across a half-circle bend (path `piece`, 180
 *  degrees), so the lane flies through its face into the bend, laps round behind it and back through. Only the drawing
 *  reads it (render/racethreshold.ts). */
export interface ThresholdDef { piece: number }

export interface TrackDef {
  id: TrackId;
  name: string;
  /** Where it is, in a few words, and the one idea it is built round. */
  where: string;
  line: string;
  /** The sky (render/sky.ts skyFor) and anything else drawn from a seed. */
  seed: number;
  /** The centre line, from the start line round to it again. The bends must turn a whole circle left in all. */
  path: readonly Seg[];
  /** Two straights (indices in `path`, not parallel) stretched or shortened so the loop closes exactly. */
  close: readonly [number, number];
  /** The start line, this many units along the path from where it begins (on a straight, with room behind for the grid). */
  lineAt: number;
  strips: readonly StripDef[];
  rocks: readonly RockDef[];
  /** Rows of crates across the lane (five to a row), each at a share of the lap from the line. */
  crates: readonly number[];
  props?: readonly PropDef[];
  fences?: readonly FenceDef[];
  cuts?: readonly CutDef[];
  crossers?: readonly CrossDef[];
  blasts?: readonly BlastDef[];
  ice?: readonly IceDef[];
  /** Lanterns on posts along both edges, this many units apart (render/racecross.ts LanternMarks). */
  lanterns?: number;
  dress?: readonly DressDef[];
  /** The lane's furniture (render/racekit.ts): its cup's kit unless this says otherwise. */
  kit?: KitId;
  /** A stretch inside a wreck (HallDef). */
  hall?: HallDef;
  /** A tunnel through a moon (BoreDef), its crystal pillars on the lane, and stretches of gas (GasDef). */
  bore?: BoreDef;
  pillars?: readonly RockDef[];
  /** Things moving across the lane, solid as rock (MoverDef): reef tendrils swaying, comet ice drifting. */
  movers?: readonly MoverDef[];
  gas?: readonly GasDef[];
  /** Stretches where a star's flares blow across the lane (FlareDef). */
  flares?: readonly FlareDef[];
  /** A black hole at a bend's centre (WellDef). */
  well?: WellDef;
  /** The Threshold's ring across a half-circle bend (ThresholdDef). */
  threshold?: ThresholdDef;
}

/** The race's numbers. Speeds are world units a second (a ship is about 3 long); times are seconds. */
export const RACE = {
  laps: 3,
  /** Ships on the grid: the pilots' seats first, then bots (an online room takes fewer). */
  seats: 8,
  pilots: 2,
  /** The grid: rows this far apart behind the line, the two columns this far either side of the centre line. */
  gridRow: 11,
  gridSide: 6.5,
  /** The first row starts this far behind the line. */
  gridBack: 14,
  /** The lights: this long from the first to the go. */
  count: 3.6,
  /** Thrust pressed this close before the go is a start boost; pressed earlier than `early` stalls the engines. */
  startWindow: 0.4,
  early: 1.4,
  stall: 0.7,
  startBoost: { t: 1.0, k: 1.35 },
  /** Checkpoint rings round a lap, the line counting as the first. */
  rings: 8,
  /** Off the lane: space dust caps speed at this share; past `towAt` outside the edge, or `towAfter` seconds off, a
   *  marshal drone tows the ship back to the last ring (`towFor` seconds, untouchable). */
  dust: 0.55,
  /** Through a shortcut's gap (CutDef) the dust is thinner: a ship keeps this share, so it pays only on a boost. */
  cutDust: 0.62,
  towAt: 48,
  towAfter: 4,
  towFor: 1.6,
  /** A knock (an item, a fence): the ship spins out for this long and keeps this share of its speed; after it, nothing
   *  can hit it for `safe` seconds more, so one mine never costs a whole race. */
  spin: 0.7,
  spinKeep: 0.45,
  safe: 1,
  /** After the first racer finishes, the rest have this long before the race ends and the order is taken as it stands. */
  closeAfter: 25,
  /** The finish card comes up this long after this device's own finish. */
  overAfter: 2.5,
} as const;

/** An online race room (sim/race/room.ts): two pilots, race after race. */
export const ROOM = {
  /** Once one pilot in the lobby is ready, the race starts this long after even if the other isn't. */
  wait: 20,
  /** Play now's open rooms (quick1 to quick8): the first with someone waiting, else the first empty. */
  quick: 8,
  /** After the race ends, the finish stays on screen this long before the lobby. */
  after: 5,
  /** Bots a race can take, and the room's to begin with. */
  bots: [0, 2, 4] as const,
  botsAtFirst: 4,
  /** A bot that takes over a pilot's ship when they leave drives this well. */
  takeover: 0.85,
} as const;

/** How a ship drives in a race (sim/race/drive.ts). The same within a few per cent at the top, so nobody is out of it
 *  on the straights; they differ in getting there, turning, sliding and shoving. */
export interface RaceStats {
  /** Top speed on the throttle alone. */
  top: number;
  /** Units a second gained each second from a standstill (it tapers to nothing at top speed). */
  accel: number;
  /** Radians a second at full helm, at low speed; at top speed it is `TURN_AT_TOP` of that. */
  turn: number;
  /** How fast a slide across the nose dies away, a second (high: on rails; low: skating). */
  grip: number;
  /** In a bump, how hard it shoves and how little it is shoved. */
  weight: number;
  /** Light, medium or heavy: off the line in 2.5, 3 or 3.5 seconds to nine tenths of top speed (`accel` is set so). */
  build: Build;
}

export type Build = 'light' | 'medium' | 'heavy';
/** Seconds from a standstill to nine tenths of top speed, by build (accel = top * ln 10 / this). Step 19 pulled the top
 *  speeds together: on the longer tracks the heavy won half the races. */
export const TO_NINETY: Record<Build, number> = { light: 2.5, medium: 3, heavy: 3.5 };

/** The race's ships: every Duel ship, with its own handling. Custody grips, the Gutter is quick off the mark, the
 *  Office slides, the Thren skate. Light ships get going quickest and turn sharpest but are pushed about in a bump; the
 *  heavy have the highest top speed, are slow off the line and win every bump. */
export const RACE_SHIPS: Record<DuelShipId, RaceStats> = {
  c_patrol: { top: 42.0, accel: 38.7, turn: 1.77, grip: 7.9, weight: 2, build: 'light' },
  c_enforcer: { top: 42.3, accel: 32.5, turn: 1.67, grip: 8, weight: 2.4, build: 'medium' },
  c_cruiser: { top: 43.0, accel: 28.3, turn: 1.43, grip: 8.5, weight: 3.2, build: 'heavy' },
  g_interceptor: { top: 41.5, accel: 38.2, turn: 2.01, grip: 7.5, weight: 1.2, build: 'light' },
  g_striker: { top: 42.0, accel: 32.2, turn: 1.8, grip: 7.5, weight: 1.8, build: 'medium' },
  g_hunter: { top: 42.5, accel: 32.6, turn: 1.7, grip: 7.4, weight: 2, build: 'medium' },
  o_ambush: { top: 41.9, accel: 38.6, turn: 1.94, grip: 7.1, weight: 1.3, build: 'light' },
  o_shade: { top: 42.3, accel: 32.5, turn: 1.84, grip: 6.7, weight: 1.7, build: 'medium' },
  o_plasma: { top: 43.5, accel: 28.6, turn: 1.5, grip: 6.8, weight: 2.8, build: 'heavy' },
  t_mote: { top: 41.9, accel: 38.6, turn: 2.04, grip: 6.6, weight: 1.1, build: 'light' },
  t_weaver: { top: 42.2, accel: 32.4, turn: 1.9, grip: 6.7, weight: 1.6, build: 'medium' },
  t_lancer: { top: 43.4, accel: 28.6, turn: 1.56, grip: 6.4, weight: 3, build: 'heavy' },
};

/** Picker bars, 1 to 5, from the numbers above: top speed, getting going, turning, drifting (the less grip, the
 *  longer and looser the slide) and weight. */
export function raceBars(id: DuelShipId): { speed: number; accel: number; handling: number; drift: number; weight: number } {
  const s = RACE_SHIPS[id];
  const bar = (v: number, lo: number, hi: number): number => Math.max(1, Math.min(5, Math.round(1 + ((v - lo) / (hi - lo)) * 4)));
  return { speed: bar(s.top, 41.5, 43.6), accel: bar(s.accel, 28.3, 38.7), handling: bar(s.turn, 1.43, 2.04), drift: bar(-s.grip, -8.8, -6.2), weight: bar(s.weight, 1.1, 3.2) };
}

/** Steering at top speed, as a share of the low-speed rate: fast ships don't twitch. */
export const TURN_AT_TOP = 0.78;
/** The helm (sim/race/drive.ts): it runs out to the stick in `rise` seconds, back to the middle in `fall`, and turns over
 *  at once when steered the other way. A key is all or nothing, so this is what makes it feel analogue. */
export const HELM = { rise: 0.12, fall: 0.06 } as const;

/** The lane's edges are energy rails (sim/race/world.ts): a ship can't leave the lane, only brush along it. A fresh touch
 *  costs `loss` of the speed along the lane, from the first number for a graze to the second at `angle` radians or more,
 *  and once in `again` seconds at most however long it scrapes. The slide into it bounces back at `bounce` (at least
 *  `nudge` units a second), and a nose pointing out is turned `turn` of the way back along the lane. */
export const RAIL = { loss: [0.1, 0.25], angle: 0.52, again: 0.4, bounce: 0.35, nudge: 2, turn: 0.35 } as const;
/** Steering help (sim/race/assist.ts): the lane `look` samples ahead, steered toward at `gain` a radian off; past `edge`
 *  of the half-width it also steers `away` from the rail. It takes over below `hands` of a steer, at `share` of a full
 *  one, and halves a steer into a rail past `rail` of the half-width. */
export const ASSIST = { look: 12, gain: 3, edge: 0.4, away: 1.2, hands: 0.15, share: 1, rail: 0.85 } as const;
/** The brake held (thrust off), speed dies away at this rate a second; over the top speed (after a boost) at `OVER`,
 *  and much faster in dust (`DUST_DRAG`). */
export const BRAKE = 2.4;
export const OVER = 1.1;
export const DUST_DRAG = 3;
/** A slide that dies away gives this share of itself back as speed along the nose (a carve, not a skid). */
export const CARVE = 0.55;

/** The drift (sim/race/drive.ts): hold it in a turn at speed. The ship hops into it (`hop` seconds, drawn as a lift
 *  and a roll) and it locks to that side. Grip falls to `grip` of the ship's, the turn opens to `turn` of it, and a
 *  charge builds through three stages; let go past one for a mini boost that grows with each. */
export const DRIFT = {
  /** Needs this share of top speed and this much helm to start. */
  speed: 0.5,
  helm: 0.3,
  hop: 0.28,
  grip: 0.22,
  turn: 1.45,
  /** The drift always turns at least this much helm its way, and at most `wide` of full helm when steered against it. */
  least: 0.4,
  /** The charge is seconds of drift, held neutral; steering into the turn builds it up to `lean` faster, out of it
   *  that much slower. The three stages, and the boost each gives. */
  lean: 0.25,
  stages: [0.7, 1.5, 2.5],
  boosts: [{ t: 0.5, k: 1.22 }, { t: 0.9, k: 1.27 }, { t: 1.4, k: 1.32 }],
  /** The tank fills this much a second while drifting. */
  fill: 0.12,
} as const;

/** The boost tank: burns in `burn` seconds from full at `k` times top speed with `accel` more push; fills from drifts,
 *  slipstreams and boost cells. A strip on the lane is a timed boost. */
export const BOOST = {
  burn: 3,
  k: 1.38,
  accel: 40,
  strip: { t: 0.9, k: 1.45 },
  /** Close behind another ship (within `range`, inside `cone` radians of its tail), the tank fills `fill` a second. */
  slip: { range: 16, cone: 0.3, fill: 0.32 },
} as const;

/** Ships bump: radius as a share of the hull's own, and how much of the closing speed comes back. */
export const BUMP = { r: 1.25, bounce: 0.5, spinAt: 30 } as const;

/** Bots: their skills on the grid (front to back), and how much they ease off or push against a pilot (a share of
 *  speed, at most). */
/** Bots: their skills on the grid when no class sets them (an online room), front first, and the most the honest
 *  catch-up may change a bot's speed far ahead of or behind the leading pilot (sim/race/world.ts `band`). */
/** `cut`: the skill from which a bot takes a shortcut, and only with this much of its tank to burn across the dust. */
/** `well`: how far in from a black hole's open edge a bot dares fly (past its style's lane), and how much further the
 *  weakest keeps off. */
export const BOT = { skills: [0.6, 0.66, 0.72, 0.78, 0.84, 0.9, 0.95], band: 0.03, cut: 0.88, cutTank: 0.3, well: [1.5, 5] } as const;

/** The speed classes: every ship's top speed and pickup times `speed`, the rivals' skills spread over `skills`, and
 *  steering help on at first at Cadet (until the pilot sets it). */
export type ClassId = 'cadet' | 'pilot' | 'ace' | 'mirror';
export const CLASS_IDS: readonly ClassId[] = ['cadet', 'pilot', 'ace', 'mirror'];
/** `mirror`: every track flipped left to right (sim/race/track.ts mirrorDef). */
export interface ClassDef { name: string; line: string; speed: number; skills: readonly [number, number]; mirror?: boolean }
export const CLASSES: Record<ClassId, ClassDef> = {
  cadet: { name: 'Cadet', line: 'Slower, and the rivals go easy on you', speed: 0.85, skills: [0.45, 0.7] },
  pilot: { name: 'Pilot', line: 'The race as it should be', speed: 1, skills: [0.6, 0.9] },
  ace: { name: 'Ace', line: 'Faster, and the rivals are sharp', speed: 1.15, skills: [0.8, 1] },
  mirror: { name: 'Mirror', line: 'Ace, with every track flipped left to right', speed: 1.15, skills: [0.8, 1], mirror: true },
};

/** How a rival races (sim/race/bot.ts), on top of its skill: how far into the racing line it takes a bend (`apex`), how
 *  much it wanders off it (`wander`), how much of its turn it trusts before it brakes (`brake`), how far it keeps from
 *  the rails (`lane`), how long it sits on an item (`wait`, a share of the usual), whether it keeps a shield for a
 *  seeker (`keep`), saves the tank and boost items for the last lap (`late`), holds the inside with a ship close behind
 *  (`block`), or takes the outside of the bends (`odd`). */
export type StyleId = 'plain' | 'clean' | 'block' | 'trigger' | 'dive' | 'careful' | 'late' | 'odd' | 'champion';
export interface StyleDef { apex: number; wander: number; brake: number; lane: number; wait: number; keep: boolean; late: boolean; block: boolean; odd: boolean }
const style = (o: Partial<StyleDef>): StyleDef => ({ apex: 1, wander: 1, brake: 1, lane: 3, wait: 1, keep: false, late: false, block: false, odd: false, ...o });
export const STYLES: Record<StyleId, StyleDef> = {
  plain: style({}),
  clean: style({ wander: 0.3 }),
  block: style({ block: true }),
  trigger: style({ wait: 0 }),
  dive: style({ apex: 1.15, brake: 1.06, lane: 2 }),
  careful: style({ keep: true, lane: 5, brake: 0.95 }),
  late: style({ late: true }),
  odd: style({ odd: true }),
  champion: style({ wander: 0.2, apex: 1.05 }),
};

/** The rivals: the game's own captains (content/captains.ts `captain` gives the face), each in a ship of their side and
 *  with a way of racing. The Nine only races at Ace. */
export type RivalId = 'vance' | 'sorensen' | 'kade' | 'hask' | 'ashgrove' | 'pell' | 'loom' | 'nine';
export interface RivalDef { id: RivalId; name: string; captain: string; ship: DuelShipId; style: StyleId; line: string; ace?: true }
export const RIVALS: readonly RivalDef[] = [
  { id: 'vance', name: 'Miles Vance', captain: 'vance', ship: 'c_enforcer', style: 'clean', line: 'Clean lines, hardly ever makes a mistake' },
  { id: 'sorensen', name: 'Hale Sorensen', captain: 'sorensen', ship: 'c_cruiser', style: 'block', line: 'Holds the inside and wins the bumps' },
  { id: 'kade', name: 'Brennan Kade', captain: 'kade', ship: 'g_striker', style: 'trigger', line: 'Uses every item the second it turns up' },
  { id: 'hask', name: 'Vera Hask', captain: 'vex', ship: 'g_interceptor', style: 'dive', line: 'Dives up the inside and takes risks' },
  { id: 'ashgrove', name: 'Ashgrove', captain: 'ashgrove', ship: 'o_shade', style: 'careful', line: 'Careful: saves a shield, never leaves the lane' },
  { id: 'pell', name: 'Quiet Pell', captain: 'pell', ship: 'o_ambush', style: 'late', line: 'Sits behind you and waits for the last lap' },
  { id: 'loom', name: 'The Loom', captain: 'loom', ship: 't_weaver', style: 'odd', line: 'Odd lines nobody else takes' },
  { id: 'nine', name: 'The Nine', captain: 'chorus', ship: 'o_plasma', style: 'champion', line: 'The champion', ace: true },
];
export const rivalDef = (id: string): RivalDef | undefined => RIVALS.find((x) => x.id === id);

/** The Sentinel fences and bulkhead doors (FenceDef): seconds of warning (the beams blink, the door's lamps flash) before
 *  one changes sides, the margin round the centre line that counts as both halves, and how near a switch a sharp bot's
 *  arrival has to be before it eases off to be sure of the side. */
export const FENCE = { warn: 0.8, margin: 1.2, guess: 0.3 } as const;
/** The blast charges (BlastDef): how far from one a ship is caught, and the seconds of warning (its lamp blinks faster)
 *  before it goes off. */
export const BLAST = { r: 7, warn: 1.2 } as const;
/** The ice (IceDef): the share of a ship's grip it keeps on ice, and how much faster a drift charges there. */
export const ICE = { grip: 0.3, charge: 1.6 } as const;
/** Crystal pillars (docs/RACE.md "Hollow Moon"): a bot lines up to pass this many units clear of one, beyond its
 *  radius, and alongside keeps at least `side` units between them; with more than `across` units a second to go
 *  across the lane to get there, it eases off. */
export const PILLAR = { clear: 4.5, side: 1.2, across: 9 } as const;
/** Things moving across the lane (MoverDef): a drifter starts and ends this many units past the lane's edge, and a
 *  bot passes one with this much room beyond its radius. */
export const MOVER = { edge: 8, clear: 4.5 } as const;
/** The flares (FlareDef): seconds of warning and of blowing, how fast a flare carries a ship across (units a second,
 *  on top of its own flying), and how much of the tank a second of riding it fills. */
export const FLARE = { warn: 1.6, blow: 2.4, drift: 10, fill: 0.25 } as const;
/** A well's pull (WellDef). The sling works in the inner `band` of the lane (a share of the way from the middle to the
 *  inside edge): up to `sling` faster and `kick` more thrust at the edge, with a `lean` in (units a second) to hold
 *  against. Over the edge the pull drags a ship in at `pull`. */
export const WELL = { band: 0.6, sling: 0.12, kick: 10, lean: 3, pull: 8 } as const;
/** The Threshold's ring (ThresholdDef), as shares of its bend's radius: the portal inside `inner`, the stone out to
 *  `outer`, `deep` units thick. The lane flies through the portal at both ends of the bend, well inside the stone. */
export const THRESHOLD = { inner: 1.3, outer: 1.5, deep: 26 } as const;
/** The freighters (CrossDef): their speed across the lane, length (they fly across it nose first), half their beam,
 *  how far past the lane's edge each starts and ends, and the seconds of warning (the beacons blink) before one is on it.
 *  The lane opens out to `wide` either side of the middle for `flat` units each way of a crossing, easing back over
 *  `flare`: room to pass behind one. */
export const FREIGHT = { speed: 18, len: 14, beam: 3.2, reach: 24, warn: 1.2, wide: 21, flat: 14, flare: 40 } as const;

/** The eight items (docs/RACE.md "Items"). */
export type ItemId = 'cell' | 'mine' | 'shield' | 'seeker' | 'web' | 'smoke' | 'tether' | 'skip' | 'bolt' | 'overdrive';
export const ITEM_IDS: readonly ItemId[] = ['cell', 'mine', 'shield', 'seeker', 'web', 'smoke', 'tether', 'skip', 'bolt', 'overdrive'];

/**
 * An item: its name and what it does in a few words (the HUD), and its weight in a pod by the gap to the leader: level
 * with them (`near`), half of `ITEM.odds.far` seconds back (`mid`) and that far back or more (`far`), leaning from one
 * to the next in between. So a close second gets nothing special and the back gets real chances. A `catchUp` item never
 * goes to the leader; `last` keeps one to the last few places.
 */
export interface ItemDef { name: string; does: string; near: number; mid: number; far: number; catchUp?: boolean; last?: number }
export const ITEMS: Record<ItemId, ItemDef> = {
  cell: { name: 'Boost cell', does: 'A burst of speed (three in the back half)', near: 25, mid: 22, far: 16 },
  mine: { name: 'Mine', does: 'Guards your tail; use it to drop it', near: 28, mid: 12, far: 4 },
  shield: { name: 'Shield', does: 'Stops one hit', near: 22, mid: 10, far: 4 },
  seeker: { name: 'Seeker', does: 'Chases the ship ahead', near: 0, mid: 16, far: 18, catchUp: true },
  web: { name: 'Web', does: 'Thrown ahead, or dropped behind', near: 10, mid: 12, far: 8 },
  smoke: { name: 'Smoke', does: 'A slippery cloud behind you', near: 15, mid: 6, far: 2 },
  tether: { name: 'Tow line', does: 'Reels you up to the ship ahead', near: 0, mid: 8, far: 14, catchUp: true },
  skip: { name: 'Lane skip', does: 'A short jump along the lane', near: 0, mid: 8, far: 12, catchUp: true },
  bolt: { name: 'Bolt', does: 'A straight shot; bounces off the rails twice', near: 4, mid: 18, far: 6 },
  overdrive: { name: 'Overdrive', does: 'Five seconds flat out; nothing can touch you', near: 0, mid: 4, far: 20, catchUp: true, last: 2 },
};

/** The items' numbers. A crate: pick-up reach past the hull, seconds to come back, the roll before the item is ready. */
export const ITEM = {
  crate: { r: 2.4, back: 1, roll: 0.8 },
  /** The odds (ITEMS near, mid, far): seconds behind the leader that count as far back, and the speed that turns the
   *  distance behind into seconds (about a ship's pace, times the class's speed). */
  odds: { far: 6, pace: 40 },
  /** A boost: seconds and how much faster; three of them for a racer in the back half of the field. */
  cell: { t: 1.4, k: 1.45, back: 3 },
  /** Reach, seconds on the lane, most at once on the track, dropped this far behind, harmless to its layer this long.
   *  Held, it rides behind its ship and stops one seeker that reaches it (`guard`: its reach for one). */
  mine: { r: 1.6, life: 30, max: 8, behind: 3.5, arm: 0.6, guard: 3 },
  shield: { t: 8 },
  /** Speed along the lane (ships top out near 43), seconds before it fizzles, the gap it hits from. */
  seeker: { speed: 70, life: 7, reach: 2.5 },
  /** Lands this far ahead; reach; seconds on the lane; seconds a ship crawls in it. */
  web: { ahead: 30, r: 5, life: 14, slow: 1.3, arm: 0.6 },
  /** A cloud's reach and life; grip inside it, as a share. */
  smoke: { r: 7, life: 9, grip: 0.3 },
  /** Reach to the ship ahead, longest pull, how much faster while pulled, lets go this close, then a short boost. */
  tether: { range: 90, t: 2.8, k: 1.5, near: 8, after: 0.6 },
  skip: { ahead: 80 },
  /** A straight shot: speed (twice a ship's), seconds before it fades, reach, rails it bounces off before the next one
   *  stops it, harmless to whoever fired it this long. */
  bolt: { speed: 95, life: 2.6, r: 1.3, bounces: 2, arm: 0.35 },
  /** Seconds of it, how much faster, and how much heavier in a bump (ships in the way are shoved aside). */
  overdrive: { t: 5, k: 1.4, weight: 4 },
  /** A hit spins a ship out this long (RACE.spin). */
  hit: { spin: RACE.spin },
} as const;

/** Grand Prix: a cup is four races against the same seven rivals, points after each (`CUP.points` by place, ties
 *  settled by the last race), and a trophy for the top three (sim/race/cup.ts). The cups fill up as the tracks are built
 *  (docs/RACE.md "Grand Prix"). */
export type CupId = 'dock' | 'frontier' | 'deep' | 'crown';
export interface CupDef { id: CupId; name: string; line: string; tracks: readonly TrackId[] }
export const CUPS: readonly CupDef[] = [
  { id: 'dock', name: 'Dock Cup', line: 'Kellern’s home circuits', tracks: ['kellern', 'lantern', 'belt', 'gates'] },
  { id: 'frontier', name: 'Frontier Cup', line: 'Out on the wall, in the pit and the wreck', tracks: ['sentinel', 'quarry', 'ice', 'wreck'] },
  { id: 'deep', name: 'Deep Cup', line: 'Through a moon, a cloud, a reef and a comet’s tail', tracks: ['hollow', 'nebula', 'reef', 'comet'] },
  { id: 'crown', name: 'Crown Cup', line: 'A free port, a burning star, a black hole and the Threshold', tracks: ['freeport', 'flare', 'well', 'crown'] },
];
export const cupDef = (id: CupId): CupDef | undefined => CUPS.find((c) => c.id === id);

/** A cup's kit: the rails, pylons, arches and buoys in its own materials (render/racekit.ts): clean dock steel, scarred
 *  Sentinel iron, bone and glow, gilded freeport brass. The lights on them stay teal: they are information. */
export type KitId = CupId;
export const KIT_IDS: readonly KitId[] = ['dock', 'frontier', 'deep', 'crown'];
/** A track's kit: its own, else its cup's, else the Dock Cup's. */
export const kitOf = (def: TrackDef): KitId => def.kit ?? CUPS.find((c) => c.tracks.includes(def.id))?.id ?? 'dock';
export const CUP = {
  /** Points by place, 1st to 8th. */
  points: [15, 12, 10, 8, 6, 4, 2, 1] as readonly number[],
} as const;
/** What opens what (sim/race/unlocks.ts, docs/RACE.md "Unlocks and garage"): the cups in order, four ships from the start (one
 *  a side), two more with each cup's first trophy, Ace for gold in every cup at Pilot, Mirror for gold in every cup at Ace,
 *  and a paint for every four time trial medals (bronze one, silver two, gold three). */
export const CUP_ORDER: readonly CupId[] = ['dock', 'frontier', 'deep', 'crown'];
export const START_SHIPS: readonly DuelShipId[] = ['c_enforcer', 'g_striker', 'o_shade', 't_weaver'];
export const CUP_SHIPS: Record<CupId, readonly DuelShipId[]> = {
  dock: ['c_patrol', 'g_interceptor'],
  frontier: ['o_ambush', 't_mote'],
  deep: ['g_hunter', 'c_cruiser'],
  crown: ['o_plasma', 't_lancer'],
};
export type PaintId = 'night' | 'ember' | 'frost';
/** A paint any ship can wear: its hull times `tint`. */
export interface PaintDef { id: PaintId; name: string; tint: readonly [number, number, number]; medals: number }
export const PAINTS: readonly PaintDef[] = [
  { id: 'night', name: 'Night', tint: [0.5, 0.56, 0.68], medals: 4 },
  { id: 'ember', name: 'Ember', tint: [1.2, 0.78, 0.55], medals: 8 },
  { id: 'frost', name: 'Frost', tint: [0.86, 1.02, 1.18], medals: 12 },
];

export type TrophyId = 'gold' | 'silver' | 'bronze';
export const TROPHY_NAME: Record<TrophyId, string> = { gold: 'Gold', silver: 'Silver', bronze: 'Bronze' };

/** The time trial (sim/race/ghost.ts): alone, no pods, three laps, at Pilot class. */
export const TRIAL = {
  /** The seed every trial flies (so a ghost kept today flies the same race tomorrow). */
  seed: 7331,
  /** A press is kept to these steps: steer in 1/32s, thrust in 1/16s. */
  turnSteps: 32,
  thrustSteps: 16,
  /** The gold ghost's ship and when it presses for the start boost (seconds before the go). */
  ship: 'g_striker' as DuelShipId,
  startAt: 0.2,
  /** Gold: the gold ghost's time on each track, rounded up to the tenth. Silver and bronze are this much slower. */
  gold: { kellern: 149.8, lantern: 148.7, belt: 143.7, gates: 151, sentinel: 151.6, quarry: 133.9, ice: 146.9, wreck: 154.5, hollow: 149.5, nebula: 143.2, reef: 151.8, comet: 144.1, freeport: 140.6, flare: 143.9, well: 150.6, crown: 136.4 } as Record<TrackId, number>,
  silver: 1.05,
  bronze: 1.12,
} as const;

/** The tracks. Each is one idea in a place the game already has. */
export const TRACKS: readonly TrackDef[] = [
  {
    id: 'kellern',
    name: 'Kellern Ring',
    where: 'Round the Kellern Audit Dock',
    line: 'Wide and fast: two long sweepers and a hairpin round the dock',
    seed: 0x4e11,
    // a long start straight, a flat-out sweeper, a tight left that wants a drift, a dip into the infield round the
    // dock's arm (the hairpin), an S on the back straight and two lefts home
    path: [
      ['s', 0, 30], ['l', 110, 90, 30, { bank: 6 }], ['s', 170, 28], ['l', 30, 90, 26, { bank: 8 }], ['s', 190, 28, { rise: 8 }],
      ['l', 36, 90, 26], ['s', 110, 24], ['r', 18, 180, 22, { bank: 10 }], ['s', 110, 24], ['l', 36, 90, 26],
      ['s', 200, 28, { rise: -8 }], ['r', 80, 35, 28], ['l', 80, 35, 28], ['s', 130, 28], ['l', 34, 90, 26, { bank: 8 }], ['s', 0, 30], ['l', 55, 90, 30],
    ],
    close: [0, 15],
    // the shortcuts: across the inside of the tight left after the sweeper, and of the first left home
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 14, lead: 40, tail: 35 }],
    lineAt: 170,
    strips: [
      { at: 0.06, len: 22, off: -0.35, w: 9 },
      { at: 0.17, len: 22, off: 0.35, w: 9 },
      { at: 0.6, len: 20, off: 0, w: 9 },
    ],
    rocks: [
      { at: 0.31, off: 46, r: 9 }, { at: 0.35, off: 58, r: 14 }, { at: 0.48, off: -40, r: 8 },
      { at: 0.62, off: 42, r: 10 }, { at: 0.66, off: -44, r: 7 }, { at: 0.8, off: 40, r: 12 },
      { at: 0.9, off: -46, r: 9 }, { at: 0.95, off: 52, r: 16 },
    ],
    crates: [0.11, 0.3, 0.525, 0.79],
    // the audit dock stands in the infield, the hairpin round its arm
    props: [{ style: 'kellern', name: 'Kellern Audit Dock', x: 95, z: -122, y: -6, rot: 0.6, scale: 1.6 }],
    // the dock's people come out to watch: berths of parked ships on the outside of the straights, a hauler or two
    dress: [
      { kind: 'crowd', at: 0.025, off: 60, scale: 1.2 }, { kind: 'crowd', at: 0.955, off: 62 }, { kind: 'crowd', at: 0.13, off: -70, y: -4 },
      { kind: 'crowd', at: 0.6, off: 64, y: 2 },
      { kind: 'panel', at: 0.07, off: 46, text: 'Kellern Ring', sub: 'Spectator berths open' },
      { kind: 'panel', at: 0.445, off: -46, text: 'Hairpin', sub: 'Drift it', tone: 'gold' },
      { kind: 'hauler', at: 0.2, off: 115, y: 10, scale: 1.4 }, { kind: 'hauler', at: 0.68, off: 125, y: -12 },
      { kind: 'yard', at: 0.82, off: 95, y: -10, scale: 2 }, { kind: 'beacon', at: 0.38, off: -95, scale: 1.6 },
    ],
  },
  {
    id: 'lantern',
    name: 'Lantern Mile',
    where: 'Through the hub’s freighter lanes',
    line: 'Freighters cross the lane on a beat: time your gap',
    seed: 0x1a47,
    // a long lit straight the freighters cross, a tight left (shortcut), a climb, a right and a hairpin round the hub,
    // back down another crossing, a left (shortcut) and the last crossing on the way home
    path: [
      ['s', 0, 32], ['l', 70, 90, 30, { bank: 6 }], ['s', 290, 32], ['l', 34, 90, 28, { bank: 8 }], ['s', 200, 28, { rise: 8 }],
      ['r', 50, 90, 28], ['s', 120, 28], ['l', 44, 180, 28, { bank: 10 }], ['s', 120, 28], ['r', 50, 90, 28],
      ['s', 260, 32, { rise: -8 }], ['l', 36, 90, 28, { bank: 8 }], ['s', 0, 32], ['l', 70, 90, 30],
    ],
    close: [0, 12],
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 11, lead: 40, tail: 35 }],
    crossers: [{ at: 0.14, period: 7, phase: 0 }, { at: 0.69, period: 7.5, phase: 2.5 }, { at: 0.965, period: 8, phase: 4 }],
    lanterns: 56,
    lineAt: 160,
    strips: [
      { at: 0.05, len: 22, off: 0.35, w: 9 },
      { at: 0.4, len: 22, off: -0.35, w: 9 },
      { at: 0.72, len: 20, off: 0, w: 9 },
    ],
    rocks: [],
    crates: [0.08, 0.3, 0.59, 0.82],
    // the hub's traffic: freighters queued either side of their lanes, the hub in the infield, crowds on the moorings
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.45, off: 70 },
      { kind: 'panel', at: 0.06, off: -46, text: 'Lantern Mile', sub: 'Freighters have right of way' },
      { kind: 'panel', at: 0.115, off: 46, text: 'Freighter lane', sub: 'Time your gap', tone: 'gold' },
      { kind: 'hauler', at: 0.14, off: 130, y: 6, scale: 1.2 }, { kind: 'hauler', at: 0.69, off: 135, y: -4, scale: 1.3 },
      { kind: 'hauler', at: 0.965, off: 140, y: 8, scale: 1.1 }, { kind: 'beacon', at: 0.36, off: 80, scale: 1.6 },
      { kind: 'relay', at: 0.75, off: 110, y: -6, scale: 1.4 },
    ],
  },
  {
    id: 'belt',
    name: 'Drift Belt',
    where: 'Through the gangs’ rock',
    line: 'Narrow and twisting, rock close on both sides: drift or lose time',
    seed: 0x6b3d,
    // esses up the east side, a long right into a tight left, a switchback, then three quick bends and two esses home
    path: [
      ['s', 0, 26], ['l', 70, 90, 26, { bank: 6 }], ['r', 48, 60, 24], ['l', 48, 100, 24, { bank: 6 }], ['s', 220, 24, { rise: 6 }],
      ['r', 58, 80, 24, { bank: 8 }], ['l', 38, 130, 22, { bank: 8 }], ['s', 140, 22], ['l', 28, 90, 22], ['r', 28, 180, 22, { bank: 10 }],
      ['l', 28, 90, 22], ['s', 140, 22, { rise: -6 }], ['l', 40, 50, 22], ['r', 40, 100, 22, { bank: 6 }], ['l', 40, 140, 22, { bank: 8 }],
      ['s', 200, 24], ['r', 48, 70, 24], ['l', 48, 70, 24], ['s', 0, 24], ['l', 70, 90, 26],
    ],
    close: [0, 18],
    // the shortcuts: across the long left after the esses, and the last left before the line
    cuts: [{ piece: 6, lead: 30, tail: 30 }, { piece: 19, lead: 40, tail: 50 }],
    lineAt: 150,
    strips: [
      { at: 0.05, len: 20, off: 0.4, w: 8 },
      { at: 0.295, len: 20, off: -0.3, w: 8 },
      { at: 0.87, len: 20, off: 0, w: 8 },
    ],
    rocks: [
      { at: 0.13, off: -24, r: 8 }, { at: 0.17, off: 26, r: 9 }, { at: 0.22, off: -29, r: 11 }, { at: 0.31, off: 25, r: 8 },
      { at: 0.36, off: -26, r: 10 }, { at: 0.41, off: 30, r: 14 }, { at: 0.47, off: -24, r: 7 }, { at: 0.55, off: 25, r: 9 },
      { at: 0.6, off: -28, r: 12 }, { at: 0.66, off: 24, r: 7 }, { at: 0.695, off: 27, r: 9 }, { at: 0.76, off: 27, r: 10 },
      { at: 0.8, off: -26, r: 8 }, { at: 0.9, off: 30, r: 13 }, { at: 0.95, off: 32, r: 11 },
      // and the belt round it, further off
      { at: 0.03, off: -48, r: 14 }, { at: 0.08, off: 55, r: 18 }, { at: 0.19, off: -60, r: 16 }, { at: 0.25, off: 46, r: 12 },
      { at: 0.33, off: -50, r: 18 }, { at: 0.47, off: 44, r: 10 }, { at: 0.52, off: -50, r: 12 }, { at: 0.58, off: -52, r: 13 },
      { at: 0.63, off: 48, r: 16 }, { at: 0.73, off: 50, r: 12 }, { at: 0.78, off: -55, r: 17 }, { at: 0.87, off: -48, r: 14 },
      { at: 0.98, off: 52, r: 15 },
    ],
    crates: [0.1, 0.47, 0.75, 0.9],
    // a working belt: a rig and a seam being cut, a market station, miners parked on the rock to watch
    dress: [
      { kind: 'crowd', at: 0.02, off: 75 }, { kind: 'crowd', at: 0.7, off: 78, y: 4 },
      { kind: 'panel', at: 0.15, off: -44, text: 'Drift Belt', sub: 'Rock close on both sides' },
      { kind: 'panel', at: 0.46, off: 44, text: 'Switchback', sub: 'Drift or lose time', tone: 'gold' },
      { kind: 'rig', at: 0.3, off: 90, y: -8, scale: 1.6 }, { kind: 'seam', at: 0.58, off: 110, y: -6, scale: 1.4 },
      { kind: 'gutter', at: 0.9, off: -120, y: -10, scale: 1.2, text: 'Drift Belt Exchange' },
      { kind: 'settlement', at: 0.42, off: 95, y: -14, scale: 1.3 },
    ],
  },
  {
    id: 'gates',
    name: 'Gate Loop',
    where: 'A pair of old jump gates',
    line: 'A hairpin, then a jump gate that throws you round the corner',
    seed: 0x2a77,
    // up the east side, a right and a hairpin, then the gate: in heading west, out heading north; round the top, down
    // the west side through an S and home
    path: [
      ['s', 0, 28], ['l', 70, 90, 28, { bank: 6 }], ['s', 140, 26, { rise: 10 }], ['r', 40, 90, 26, { bank: 8 }], ['s', 120, 26],
      ['l', 32, 180, 26, { bank: 10 }], ['s', 150, 26, { rise: -10 }], ['w', 240, -90], ['s', 120, 26], ['l', 45, 90, 26],
      ['s', 130, 26], ['r', 60, 60, 26], ['l', 60, 60, 26], ['s', 120, 26], ['l', 36, 90, 26, { bank: 6 }], ['s', 120, 26],
      ['r', 50, 50, 26], ['l', 50, 50, 26], ['s', 0, 26], ['l', 70, 90, 28],
    ],
    close: [0, 18],
    // the shortcuts: across the right before the hairpin, and the left after the S
    cuts: [{ piece: 3, lead: 35, tail: 35 }, { piece: 14, lead: 45, tail: 45 }],
    lineAt: 160,
    strips: [
      { at: 0.015, len: 22, off: 0, w: 9 },
      { at: 0.565, len: 22, off: -0.3, w: 9 },
      { at: 0.8, len: 20, off: 0.3, w: 9 },
    ],
    rocks: [
      { at: 0.2, off: -42, r: 10 }, { at: 0.33, off: 46, r: 10 }, { at: 0.6, off: 44, r: 9 }, { at: 0.72, off: -40, r: 11 },
      { at: 0.85, off: 42, r: 14 }, { at: 0.95, off: -46, r: 9 },
      { at: 0.1, off: -50, r: 15 }, { at: 0.28, off: 44, r: 11 }, { at: 0.52, off: -38, r: 10 }, { at: 0.66, off: 48, r: 16 },
      { at: 0.78, off: -52, r: 13 },
    ],
    crates: [0.15, 0.35, 0.49, 0.78],
    // the old gates' keepers: a relay and a checkpoint, a wreck that didn't make the jump, crowds at the gate's mouth
    dress: [
      { kind: 'crowd', at: 0.02, off: 60 }, { kind: 'crowd', at: 0.52, off: 62 },
      { kind: 'panel', at: 0.07, off: -46, text: 'Gate Loop', sub: 'Two old jump gates' },
      { kind: 'panel', at: 0.2, off: -46, text: 'Hairpin, then the gate', sub: 'Fly through the ring', tone: 'gold' },
      { kind: 'relay', at: 0.12, off: 85, y: -6, scale: 1.5 }, { kind: 'checkpoint', at: 0.6, off: 75, scale: 1.6 },
      { kind: 'wreck', at: 0.8, off: 95, y: -10, scale: 1.5 }, { kind: 'hauler', at: 0.38, off: 130, y: 14, scale: 1.6 },
    ],
  },
  {
    id: 'sentinel',
    name: 'Sentinel Run',
    where: 'Along the Sentinels’ wall',
    line: 'Long and fast, with fences that switch sides: read them early',
    seed: 0x91c4,
    // a long straight into a fast left, a climb to a left (shortcut), a right, a drop into the hairpin, a right and a
    // climb to the last left (shortcut) onto the long home straight; the fences stand on the straights
    path: [
      ['s', 0, 30], ['l', 80, 90, 30, { bank: 8 }], ['s', 280, 28, { rise: 12 }], ['l', 45, 90, 28, { bank: 12 }], ['s', 160, 28],
      ['r', 40, 90, 26, { bank: 10 }], ['s', 230, 28, { rise: -20 }], ['l', 35, 180, 26, { bank: 16 }], ['s', 200, 26],
      ['r', 45, 90, 26, { bank: 10 }], ['s', 220, 28, { rise: 8 }], ['l', 50, 90, 28, { bank: 10 }], ['s', 0, 30],
      ['l', 70, 90, 30, { bank: 6 }],
    ],
    close: [0, 12],
    lineAt: 60,
    // across the left at the top of the climb and the last left before the home straight
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 11, lead: 40, tail: 35 }],
    strips: [
      { at: 0.1, len: 22, off: 0, w: 9 },
      { at: 0.71, len: 20, off: -0.3, w: 9 },
    ],
    rocks: [
      { at: 0.18, off: 44, r: 10 }, { at: 0.4, off: 48, r: 12 }, { at: 0.52, off: 42, r: 9 }, { at: 0.75, off: -44, r: 11 },
      { at: 0.92, off: 48, r: 13 },
      { at: 0.05, off: -50, r: 15 }, { at: 0.26, off: 52, r: 16 }, { at: 0.47, off: -40, r: 9 }, { at: 0.6, off: 46, r: 14 },
      { at: 0.82, off: 50, r: 12 },
    ],
    crates: [0.05, 0.39, 0.62, 0.845],
    fences: [{ at: 0.27, period: 3, phase: 0 }, { at: 0.5, period: 2.5, phase: 1.2 }, { at: 0.88, period: 3.5, phase: 2 }],
    // the Frontier Cup's (step 14): its kit already
    kit: 'frontier',
    // the wall's watchers: a foundry, crowds by the fences. (The Sentinel Watch holdfast went with the long straights:
    // seen down them it cost about 28 draws a frame.)
    dress: [
      { kind: 'crowd', at: 0.02, off: 60 }, { kind: 'crowd', at: 0.28, off: 64, y: 3 },
      { kind: 'panel', at: 0.05, off: -46, text: 'Sentinel Run' },
      { kind: 'panel', at: 0.22, off: 46, text: 'Fence ahead', sub: 'Take the dark side', tone: 'gold' },
      { kind: 'foundry', at: 0.55, off: 95, y: -8, scale: 1.4 }, { kind: 'beacon', at: 0.75, off: -75, scale: 1.6 },
      { kind: 'hauler', at: 0.9, off: 125, y: 12, scale: 1.4 },
    ],
  },
  {
    id: 'quarry',
    name: 'Cyrite Quarry',
    where: 'A mining moon’s open pit',
    line: 'Blast charges go off on a timer: watch the lamps',
    seed: 0x3c71,
    // a sweeper and the long climb out of the pit, a left over the rim and a right (shortcut), down into the pit, a
    // hairpin on its floor, a roll along its wall, a right and a climb, a left (shortcut) and the drop home
    path: [
      ['s', 0, 30], ['l', 70, 90, 30, { bank: 8 }], ['s', 300, 28, { rise: 14 }], ['l', 45, 90, 26, { bank: 12 }], ['s', 120, 26],
      ['r', 36, 90, 26, { bank: 12 }], ['s', 150, 26, { rise: -16 }], ['l', 40, 180, 26, { bank: 18 }], ['s', 240, 26, { twist: 1 }],
      ['r', 50, 90, 26, { bank: 10 }], ['s', 200, 28, { rise: 10 }], ['l', 40, 90, 26, { bank: 10 }], ['s', 200, 28, { rise: -8 }],
      ['l', 70, 90, 30, { bank: 6 }],
    ],
    close: [0, 12],
    lineAt: 160,
    cuts: [{ piece: 5, lead: 35, tail: 40 }, { piece: 11, lead: 40, tail: 35 }],
    strips: [{ at: 0.05, len: 22, off: 0, w: 9 }, { at: 0.43, len: 20, off: -0.3, w: 9 }, { at: 0.82, len: 20, off: 0.3, w: 9 }],
    // the pit's walls: big rock round it, off the lane
    rocks: [
      { at: 0.24, off: -60, r: 18 }, { at: 0.45, off: 58, r: 20 }, { at: 0.58, off: 66, r: 22 }, { at: 0.66, off: 64, r: 16 },
      { at: 0.9, off: 60, r: 18 }, { at: 0.02, off: -58, r: 16 },
    ],
    crates: [0.1, 0.35, 0.6, 0.85],
    // the charges: two staggered on the climb, one in the rim shortcut's infield, two on the straights out of the pit
    blasts: [
      { at: 0.21, off: -7, period: 4, phase: 0 }, { at: 0.265, off: 7, period: 4, phase: 2 }, { at: 0.4, off: 21, period: 3.5, phase: 0.5 },
      { at: 0.71, off: 8, period: 4.5, phase: 3 }, { at: 0.8, off: -4, period: 5, phase: 1 },
    ],
    kit: 'frontier',
    // the quarry at work: rigs and a foundry on the rim, ore haulers overhead, the crew watching from a safe distance
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.32, off: -82, y: 6 },
      { kind: 'panel', at: 0.05, off: -46, text: 'Cyrite Quarry' },
      { kind: 'panel', at: 0.17, off: 46, text: 'Blasting', sub: 'Watch the lamps', tone: 'gold' },
      { kind: 'rig', at: 0.2, off: 110, y: -8, scale: 1.4 }, { kind: 'foundry', at: 0.5, off: 125, y: -14, scale: 1.5 },
      { kind: 'rig', at: 0.62, off: 115, y: -20, scale: 1.2 }, { kind: 'seam', at: 0.75, off: -105, y: -10, scale: 1.3 },
      { kind: 'hauler', at: 0.3, off: 140, y: 18, scale: 1.3 }, { kind: 'hauler', at: 0.8, off: 135, y: 12, scale: 1.1 },
      { kind: 'beacon', at: 0.95, off: -80, scale: 1.4 },
    ],
  },
  {
    id: 'ice',
    name: 'Ice Ring',
    where: 'Riding a planet’s ring',
    line: 'Ice cuts your grip, but a drift on it charges faster',
    seed: 0x1ce5,
    // a long banked sweeper round the ring, a climb, a right and a tight left (shortcut), a drop into the big sweeper,
    // a kink, a roll across the ring and a left (shortcut), then the long sweep home
    path: [
      ['s', 0, 30], ['l', 120, 90, 30, { bank: 14 }], ['s', 160, 28, { rise: 10 }], ['r', 40, 90, 26, { bank: 12 }], ['s', 130, 26],
      ['l', 34, 90, 26, { bank: 14 }], ['s', 170, 26, { rise: -10 }], ['l', 110, 120, 28, { bank: 16 }], ['r', 60, 60, 28, { bank: 10 }],
      ['s', 150, 28, { twist: -1 }], ['l', 40, 90, 26, { bank: 12 }], ['s', 180, 28], ['s', 0, 30], ['l', 90, 120, 30, { bank: 12 }],
    ],
    close: [0, 11],
    lineAt: 160,
    cuts: [{ piece: 5, lead: 35, tail: 40 }, { piece: 10, lead: 40, tail: 35 }],
    strips: [{ at: 0.05, len: 22, off: 0, w: 9 }, { at: 0.65, len: 22, off: -0.3, w: 9 }, { at: 0.78, len: 20, off: 0.3, w: 9 }],
    rocks: [],
    crates: [0.1, 0.35, 0.62, 0.83],
    // ice on the three big sweepers, and a patch on the long straight
    ice: [{ at: 0.075, len: 150 }, { at: 0.385, len: 190 }, { at: 0.7, len: 70 }, { at: 0.855, len: 170 }],
    kit: 'frontier',
    // the ring's stations and the crews who race it
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.53, off: 66, y: 4 },
      { kind: 'panel', at: 0.045, off: 46, text: 'Ice Ring' },
      { kind: 'panel', at: 0.065, off: -46, text: 'Ice', sub: 'Less grip: drift it', tone: 'gold' },
      { kind: 'relay', at: 0.2, off: 100, y: -6, scale: 1.4 }, { kind: 'beacon', at: 0.35, off: -80, scale: 1.5 },
      { kind: 'settlement', at: 0.72, off: -130, y: -12, scale: 1.3 }, { kind: 'hauler', at: 0.6, off: 130, y: 14, scale: 1.2 },
      { kind: 'beacon', at: 0.9, off: 85, scale: 1.4 },
    ],
  },
  {
    id: 'wreck',
    name: 'Wreck Field',
    where: 'Through a dead warship',
    line: 'Bulkhead doors shut one side then the other: take the open side',
    seed: 0x3ec7,
    // out past the broken hull, a climb to a right (shortcut), a left into the wreck: a long hangar with two bulkhead
    // doors and a left inside it, out through the breach in a drop, a left (shortcut), a roll past the bow, a right and
    // two lefts home
    path: [
      ['s', 0, 30], ['l', 70, 90, 30, { bank: 8 }], ['s', 240, 28, { rise: 12 }], ['r', 40, 90, 26, { bank: 12 }], ['s', 160, 26],
      ['l', 50, 90, 26, { bank: 10 }], ['s', 320, 24], ['l', 45, 90, 24], ['s', 140, 26, { rise: -12 }],
      ['l', 40, 90, 26, { bank: 12 }], ['s', 200, 28, { twist: 1 }], ['r', 60, 90, 28, { bank: 10 }], ['s', 270, 28],
      ['l', 50, 90, 28, { bank: 10 }], ['s', 0, 30], ['l', 70, 90, 30, { bank: 6 }],
    ],
    close: [0, 14],
    lineAt: 120,
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 9, lead: 40, tail: 35 }],
    hall: { from: 6, to: 7, lead: 10, tail: 45 },
    // a strip into each shortcut: the one on the climb, and the one out of the breach
    strips: [
      { at: 0.135, len: 22, off: 0.3, w: 9 },
      { at: 0.455, len: 20, off: -0.3, w: 9 },
    ],
    rocks: [
      { at: 0.05, off: -56, r: 14 }, { at: 0.2, off: -58, r: 16 }, { at: 0.27, off: 60, r: 12 }, { at: 0.5, off: 62, r: 14 },
      { at: 0.58, off: -56, r: 13 }, { at: 0.66, off: 58, r: 15 }, { at: 0.8, off: -60, r: 16 }, { at: 0.9, off: 56, r: 12 },
    ],
    crates: [0.1, 0.355, 0.69, 0.87],
    // the hangar's two doors, a row of pods between them
    fences: [{ at: 0.31, period: 3, phase: 0, door: true }, { at: 0.395, period: 3, phase: 1.5, door: true }],
    kit: 'frontier',
    // the wreck's broken hull round the field, salvage crews watching, the salvage yard's lights
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.47, off: 66, y: 4 },
      { kind: 'panel', at: 0.04, off: -46, text: 'Wreck Field' },
      { kind: 'panel', at: 0.27, off: 46, text: 'Bulkhead doors', sub: 'Take the open side', tone: 'gold' },
      { kind: 'wreck', at: 0.12, off: -120, y: -8, scale: 2.2 }, { kind: 'wreck', at: 0.36, off: 110, y: 10, scale: 2.6 },
      { kind: 'wreck', at: 0.56, off: -130, y: -14, scale: 2.4 }, { kind: 'wreck', at: 0.76, off: 125, y: 6, scale: 2 },
      { kind: 'yard', at: 0.64, off: 120, y: -10, scale: 1.4 }, { kind: 'beacon', at: 0.93, off: -80, scale: 1.5 },
      { kind: 'hauler', at: 0.85, off: 130, y: 14, scale: 1.3 },
    ],
  },
  {
    id: 'hollow',
    name: 'Hollow Moon',
    where: 'A tunnel through a hollowed moon',
    line: 'Into the moon and through its hollow: fly round the crystal pillars',
    seed: 0x40a1,
    // a sweeper and the climb up the moon's side, a left (shortcut) onto its face, the dive into the bore, the run down
    // the hollow among the pillars, the climb out, a left (shortcut), the drop down the far side, an S, the roll along
    // the bottom and the last left
    path: [
      ['s', 0, 30], ['l', 70, 90, 30, { bank: 8 }], ['s', 300, 28, { rise: 12 }], ['l', 45, 90, 26, { bank: 12 }], ['s', 170, 28],
      ['s', 110, 26, { rise: -14 }], ['s', 280, 36], ['s', 110, 26, { rise: 14 }],
      ['s', 100, 28], ['l', 45, 90, 26, { bank: 12 }], ['s', 180, 26, { rise: -12 }], ['l', 60, 45, 26, { bank: 8 }], ['s', 80, 26],
      ['r', 60, 45, 26, { bank: 8 }], ['s', 120, 28, { twist: 1 }], ['l', 70, 90, 30, { bank: 6 }],
    ],
    close: [0, 10],
    lineAt: 120,
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 9, lead: 40, tail: 35 }],
    bore: { from: 5, to: 7, hollow: [6, 6] },
    strips: [{ at: 0.05, len: 22, off: 0, w: 9 }, { at: 0.25, len: 20, off: -0.3, w: 9 }, { at: 0.7, len: 20, off: 0, w: 9 }],
    // bits of the moon's crust, off the lane down the near side
    rocks: [
      { at: 0.08, off: -58, r: 14 }, { at: 0.2, off: 60, r: 16 }, { at: 0.78, off: 58, r: 15 }, { at: 0.9, off: -60, r: 13 },
    ],
    // the hollow's crystal pillars down its middle, each the other side from the last: a weave
    pillars: [{ at: 0.55, off: 5, r: 4 }, { at: 0.574, off: -5, r: 4 }, { at: 0.598, off: 5, r: 4 }, { at: 0.622, off: -5, r: 4 }],
    crates: [0.1, 0.3, 0.5, 0.82],
    kit: 'deep',
    // a camp on the moon's near side, a relay on the far one, the crowd where the lane goes in
    dress: [
      { kind: 'crowd', at: 0.03, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.38, off: -60, y: 4 },
      { kind: 'panel', at: 0.04, off: -46, text: 'Hollow Moon' },
      { kind: 'panel', at: 0.4, off: 46, text: 'Crystal pillars', sub: 'Fly round them', tone: 'gold' },
      { kind: 'settlement', at: 0.15, off: 120, y: -10, scale: 1.3 }, { kind: 'relay', at: 0.72, off: 110, y: 8, scale: 1.2 },
      { kind: 'beacon', at: 0.95, off: -80, scale: 1.4 }, { kind: 'hauler', at: 0.86, off: 130, y: 14, scale: 1.2 },
    ],
  },
  {
    id: 'nebula',
    name: 'Nebula Run',
    where: 'Through a gas cloud',
    line: 'The lane fades in the gas: follow the lit buoys',
    seed: 0x6e6b,
    path: [
      ['s', 0, 30], ['l', 100, 90, 30, { bank: 10 }], ['s', 280, 28, { rise: 10 }], ['r', 70, 60, 28, { bank: 10 }], ['l', 70, 60, 28, { bank: 10 }],
      ['s', 120, 28], ['l', 45, 90, 26, { bank: 12 }], ['s', 250, 26, { rise: -10 }], ['l', 120, 90, 28, { bank: 14 }], ['s', 170, 28, { twist: -1 }],
      ['r', 55, 90, 26, { bank: 12 }], ['s', 140, 26], ['l', 40, 90, 26, { bank: 12 }], ['s', 220, 28], ['l', 70, 90, 30, { bank: 6 }],
    ],
    close: [0, 13],
    lineAt: 120,
    cuts: [{ piece: 6, lead: 35, tail: 40 }, { piece: 12, lead: 40, tail: 35 }],
    strips: [{ at: 0.05, len: 22, off: 0, w: 9 }, { at: 0.47, len: 20, off: 0.3, w: 9 }, { at: 0.86, len: 20, off: -0.3, w: 9 }],
    rocks: [],
    crates: [0.12, 0.33, 0.6, 0.9],
    // the cloud's two banks: over the S and up to the first shortcut, and from the top straight round the big sweeper
    gas: [{ at: 0.255, len: 310 }, { at: 0.5, len: 460 }],
    kit: 'deep',
    // a relay and a beacon in the clear, the crowd where the lane goes into the gas
    dress: [
      { kind: 'crowd', at: 0.03, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.235, off: -60 },
      { kind: 'panel', at: 0.04, off: -46, text: 'Nebula Run' },
      { kind: 'panel', at: 0.225, off: 46, text: 'Gas ahead', sub: 'Follow the buoys', tone: 'gold' },
      { kind: 'relay', at: 0.15, off: 120, y: 10, scale: 1.2 }, { kind: 'wreck', at: 0.45, off: 130, y: 20, scale: 1.4 },
      { kind: 'beacon', at: 0.95, off: -80, scale: 1.4 }, { kind: 'hauler', at: 0.8, off: 130, y: 14, scale: 1.2 },
    ],
  },
  {
    id: 'reef',
    name: 'Thren Reef',
    where: 'Through a living reef',
    line: 'The reef’s tendrils sway across the lane: time the gaps',
    seed: 0x7e3f,
    path: [
      ['s', 0, 30], ['l', 90, 90, 30, { bank: 8 }], ['s', 300, 28, { rise: 10 }], ['r', 60, 60, 26, { bank: 10 }], ['l', 60, 60, 26, { bank: 10 }],
      ['s', 200, 26], ['l', 45, 90, 26, { bank: 12 }], ['s', 320, 28, { rise: -10 }], ['l', 110, 90, 28, { bank: 12 }], ['s', 200, 26, { twist: 1 }],
      ['r', 50, 90, 26, { bank: 12 }], ['l', 50, 90, 26, { bank: 12 }], ['s', 240, 28], ['l', 45, 90, 26, { bank: 12 }], ['s', 120, 28],
    ],
    close: [0, 12],
    lineAt: 120,
    cuts: [{ piece: 6, lead: 35, tail: 40 }, { piece: 13, lead: 40, tail: 35 }],
    strips: [{ at: 0.04, len: 22, off: 0, w: 9 }, { at: 0.5, len: 20, off: -0.3, w: 9 }, { at: 0.9, len: 20, off: 0.3, w: 9 }],
    rocks: [],
    crates: [0.1, 0.35, 0.62, 0.93],
    // the reef's tendrils: a pair swinging in and out together up the climb and along the top (through the middle
    // while they're apart, round the outside while they meet), one in the middle after the S, and two staggered down
    // the long straight
    movers: [
      { at: 0.155, kind: 'sway', r: 2.5, period: 3.6, phase: 0, off: -7, amp: 6 }, { at: 0.155, kind: 'sway', r: 2.5, period: 3.6, phase: 0, off: 7, amp: -6 },
      { at: 0.325, kind: 'sway', r: 2.5, period: 4.2, phase: 1, off: 0, amp: 9 },
      { at: 0.47, kind: 'sway', r: 2.5, period: 3.2, phase: 2, off: -7, amp: -6 }, { at: 0.47, kind: 'sway', r: 2.5, period: 3.2, phase: 2, off: 7, amp: 6 },
      { at: 0.775, kind: 'sway', r: 2.5, period: 4, phase: 0, off: -4, amp: 8 }, { at: 0.81, kind: 'sway', r: 2.5, period: 4, phase: 2, off: 4, amp: 8 },
    ],
    kit: 'deep',
    // the crowd at the start and over the long straight, a relay and a beacon out over the reef
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.75, off: -62 },
      { kind: 'panel', at: 0.06, off: -46, text: 'Thren Reef' },
      { kind: 'panel', at: 0.12, off: 46, text: 'Tendrils ahead', sub: 'Time the gaps', tone: 'gold' },
      { kind: 'relay', at: 0.3, off: -120, y: 12, scale: 1.2 }, { kind: 'beacon', at: 0.62, off: 90, scale: 1.4 },
      { kind: 'hauler', at: 0.9, off: 140, y: 14, scale: 1.2 },
    ],
  },
  {
    id: 'comet',
    name: 'Comet Tail',
    where: 'Down a comet’s tail',
    line: 'Ride the tail’s stream down the long straight, and mind the drifting ice',
    seed: 0xc0e7,
    path: [
      ['s', 0, 30], ['r', 80, 90, 30, { bank: 8 }], ['s', 260, 28, { rise: 12 }], ['l', 50, 90, 26, { bank: 12 }], ['s', 260, 26],
      ['l', 100, 120, 28, { bank: 12 }], ['s', 540, 30, { rise: -12 }], ['l', 60, 90, 26, { bank: 10 }], ['r', 60, 45, 26, { bank: 10 }],
      ['s', 240, 26, { twist: -1 }], ['l', 45, 90, 26, { bank: 12 }], ['s', 200, 28], ['l', 80, 105, 30, { bank: 6 }],
    ],
    close: [0, 11],
    lineAt: 120,
    cuts: [{ piece: 3, lead: 35, tail: 40 }, { piece: 10, lead: 40, tail: 35 }],
    // the tail's stream: a boost strip most of the way down the long straight
    strips: [{ at: 0.04, len: 22, off: 0, w: 9 }, { at: 0.42, len: 400, off: 0, w: 9 }, { at: 0.86, len: 20, off: 0.3, w: 9 }],
    rocks: [],
    crates: [0.12, 0.33, 0.6, 0.9],
    // lumps of ice drifting across: two each way after the first shortcut, one over the stream, one on the twist and
    // two on the straight before the last bend
    movers: [
      { at: 0.235, kind: 'drift', r: 3.5, period: 5.5, phase: 0, off: 1 }, { at: 0.27, kind: 'drift', r: 3, period: 6.5, phase: 2.5, off: -1 },
      { at: 0.55, kind: 'drift', r: 3.5, period: 7, phase: 1, off: 1 },
      { at: 0.72, kind: 'drift', r: 3, period: 5, phase: 3, off: -1 },
      { at: 0.845, kind: 'drift', r: 3.5, period: 6, phase: 0.5, off: -1 }, { at: 0.87, kind: 'drift', r: 3, period: 6, phase: 3.5, off: 1 },
    ],
    kit: 'deep',
    // the crowd at the start and at the foot of the stream, a relay and a hauler out in the tail
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.4, off: -64 },
      { kind: 'panel', at: 0.06, off: -46, text: 'Comet Tail' },
      { kind: 'panel', at: 0.205, off: 46, text: 'Drifting ice', sub: 'Watch both ways', tone: 'gold' },
      { kind: 'panel', at: 0.395, off: 46, text: 'The stream', sub: 'Ride it down' },
      { kind: 'relay', at: 0.15, off: -120, y: 10, scale: 1.2 }, { kind: 'beacon', at: 0.7, off: 90, scale: 1.4 },
      { kind: 'hauler', at: 0.52, off: -140, y: 16, scale: 1.2 },
    ],
  },
  {
    id: 'freeport',
    name: 'Freeport Market',
    where: 'Through a free station’s market',
    line: 'Cargo swings over tight streets: learn the short lines',
    seed: 0xf2e0,
    path: [
      ['s', 0, 28], ['l', 45, 120, 24, { bank: 12 }], ['r', 50, 60, 24, { bank: 10 }], ['l', 45, 90, 24, { bank: 12 }], ['s', 60, 26],
      ['r', 40, 90, 24, { bank: 12 }], ['s', 260, 26, { rise: 8 }], ['l', 35, 120, 24, { bank: 14 }], ['s', 150, 26], ['r', 45, 90, 24, { bank: 12 }],
      ['l', 40, 180, 24, { bank: 14 }], ['s', 150, 26, { rise: -8 }], ['r', 50, 90, 24, { bank: 12 }], ['s', 100, 26], ['l', 45, 180, 24, { bank: 14 }],
      ['s', 200, 26],
    ],
    close: [0, 11],
    lineAt: 120,
    // three short lines: across the first bend, the left after the crane street, and the last hairpin
    cuts: [{ piece: 1, lead: 35, tail: 30 }, { piece: 7, lead: 35, tail: 35 }, { piece: 14, lead: 35, tail: 35 }],
    strips: [{ at: 0.005, len: 20, off: 0, w: 9 }, { at: 0.195, len: 20, off: 0.3, w: 9 }, { at: 0.75, len: 20, off: -0.3, w: 9 }],
    rocks: [],
    crates: [0.13, 0.28, 0.52, 0.88],
    // cargo pods swinging from cranes over the streets: one up the crane street, one after the left, three down the
    // long street (a pair swinging in and out together, then one across the middle)
    movers: [
      { at: 0.24, kind: 'sway', look: 'pod', r: 2.8, period: 4.4, phase: 0, off: 0, amp: 8 },
      { at: 0.37, kind: 'sway', look: 'pod', r: 2.8, period: 3.8, phase: 1, off: 0, amp: -7 },
      { at: 0.56, kind: 'sway', look: 'pod', r: 2.8, period: 4.2, phase: 0, off: -6, amp: 5 }, { at: 0.56, kind: 'sway', look: 'pod', r: 2.8, period: 4.2, phase: 0, off: 6, amp: -5 },
      { at: 0.65, kind: 'sway', look: 'pod', r: 2.8, period: 5, phase: 2, off: 0, amp: 8 },
    ],
    kit: 'crown',
    // the market: crowds at the start and the long street, the free station itself, its yards and haulers
    dress: [
      { kind: 'crowd', at: 0.02, off: 58, scale: 1.2 }, { kind: 'crowd', at: 0.6, off: -60 },
      { kind: 'panel', at: 0.06, off: -44, text: 'Freeport Market' },
      { kind: 'panel', at: 0.205, off: 44, text: 'Cargo swinging', sub: 'Time the cranes', tone: 'gold' },
      { kind: 'guild', at: 0.45, off: 200, y: -20, scale: 1.4 },
      { kind: 'yard', at: 0.28, off: 95, y: -8, scale: 1.6 }, { kind: 'rig', at: 0.75, off: 90, y: 6, scale: 1.4 },
      { kind: 'hauler', at: 0.9, off: 120, y: 12, scale: 1.2 }, { kind: 'hauler', at: 0.55, off: 130, y: -10 },
    ],
  },
  {
    id: 'flare',
    name: 'Flare Sprint',
    where: 'Close by a burning star',
    line: 'Flares blow across the lane: ride them, don’t fight them',
    seed: 0xf1a7,
    path: [
      ['s', 0, 28], ['l', 100, 90, 28, { bank: 8 }], ['s', 300, 30, { rise: 14 }], ['l', 60, 90, 28, { bank: 12 }], ['s', 100, 30],
      ['l', 120, 60, 28, { bank: 8 }], ['s', 100, 30], ['r', 120, 90, 28, { bank: 10 }], ['s', 200, 30], ['l', 120, 120, 28, { bank: 10 }],
      ['s', 200, 30], ['l', 120, 90, 28, { bank: 8 }], ['s', 400, 30, { rise: -14 }],
    ],
    close: [0, 10],
    lineAt: 120,
    // one shortcut: across the hairpin-like left after the first flare (the big sweepers are too long to cut in dust)
    cuts: [{ piece: 3, lead: 35, tail: 40 }],
    strips: [{ at: 0.04, len: 22, off: 0, w: 9 }, { at: 0.36, len: 20, off: 0.3, w: 9 }, { at: 0.66, len: 20, off: -0.3, w: 9 }],
    rocks: [],
    crates: [0.27, 0.42, 0.6, 0.93],
    // the star's flares: up the first straight (to the right), along the one after the right-hander (to the left) and
    // down the long run to the line (to the right)
    flares: [
      { at: 0.115, len: 250, period: 7, phase: 0, dir: 1 },
      { at: 0.478, len: 170, period: 6.5, phase: 2, dir: -1 },
      { at: 0.8, len: 330, period: 8, phase: 4, dir: 1 },
    ],
    kit: 'crown',
    dress: [
      { kind: 'crowd', at: 0.02, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.5, off: 64 },
      { kind: 'panel', at: 0.06, off: -46, text: 'Flare Sprint' },
      { kind: 'panel', at: 0.1, off: 46, text: 'Flares', sub: 'Ride them across', tone: 'gold' },
      { kind: 'relay', at: 0.3, off: -120, y: 12, scale: 1.2 }, { kind: 'beacon', at: 0.62, off: 90, scale: 1.4 },
      { kind: 'hauler', at: 0.75, off: -130, y: 14, scale: 1.2 },
    ],
  },
  {
    id: 'well',
    name: 'Gravity Well',
    where: 'Round a black hole',
    line: 'Hug the hole for a sling: over the edge, it drags you in',
    // (a seed whose sky has no black hole of its own)
    seed: 0xb04e,
    // a left and a right up to the hole, the long banked left round it (its inside open: the well), down the long
    // straight away from it, a right (shortcut), a sweeping left and three lefts home (the second a shortcut)
    path: [
      ['s', 0, 28], ['l', 80, 60, 26, { bank: 10 }], ['s', 60, 28], ['r', 80, 45, 26, { bank: 8 }], ['s', 120, 28],
      ['l', 110, 200, 30, { bank: 14 }], ['s', 320, 28, { rise: 10 }], ['r', 60, 60, 26, { bank: 12 }], ['s', 240, 28, { rise: -10 }],
      ['l', 100, 90, 26, { bank: 10 }], ['s', 180, 28], ['l', 80, 45, 26, { bank: 8 }], ['s', 120, 28], ['l', 100, 70, 26, { bank: 10 }],
      ['s', 120, 28],
    ],
    close: [0, 2],
    lineAt: 120,
    cuts: [{ piece: 7, lead: 35, tail: 35 }, { piece: 11, lead: 35, tail: 35 }],
    strips: [{ at: 0.015, len: 22, off: 0, w: 9 }, { at: 0.425, len: 22, off: 0, w: 9 }, { at: 0.735, len: 20, off: -0.3, w: 9 }],
    rocks: [],
    crates: [0.12, 0.47, 0.6, 0.83],
    well: { piece: 5 },
    kit: 'crown',
    dress: [
      { kind: 'crowd', at: 0.01, off: 62, scale: 1.2 }, { kind: 'crowd', at: 0.6, off: -64 },
      { kind: 'panel', at: 0.05, off: 48, text: 'Gravity Well' },
      { kind: 'panel', at: 0.21, off: 46, text: 'Black hole', sub: 'Hug it, don’t cross it', tone: 'gold' },
      { kind: 'wreck', at: 0.47, off: 120, y: -30, scale: 1.3 }, { kind: 'relay', at: 0.7, off: 110, y: 14, scale: 1.2 },
      { kind: 'beacon', at: 0.88, off: 90, scale: 1.3 }, { kind: 'hauler', at: 0.15, off: -130, y: 12, scale: 1.2 },
    ],
  },
  {
    id: 'crown',
    name: 'Threshold Crown',
    where: 'At the Threshold, the last gate',
    line: 'Twists, two warps and a lap round the Threshold',
    seed: 0xc7a0,
    // a left, a warp turning right, then through the Threshold's face into the half-circle round behind it and back out
    // through it; a long straight that rolls right over, a right (shortcut), a climb, a warp turning left, a straight
    // that rolls back, a left (shortcut), the drop and a last left onto the line
    path: [
      ['s', 0, 30], ['l', 80, 90, 28, { bank: 10 }], ['s', 150, 28], ['w', 240, -45], ['s', 120, 28],
      ['l', 160, 180, 30, { bank: 8 }], ['s', 220, 28, { twist: 1 }], ['r', 70, 60, 26, { bank: 12 }], ['s', 120, 26, { rise: 12 }],
      ['w', 220, 90], ['s', 300, 26, { twist: -1 }], ['l', 80, 75, 26, { bank: 12 }], ['s', 160, 28, { rise: -12 }],
      ['l', 100, 30, 28, { bank: 6 }], ['s', 100, 30],
    ],
    close: [0, 2],
    lineAt: 120,
    cuts: [{ piece: 7, lead: 35, tail: 35 }, { piece: 11, lead: 35, tail: 35 }],
    strips: [{ at: 0.015, len: 22, off: 0, w: 9 }, { at: 0.272, len: 22, off: -0.3, w: 9 }, { at: 0.456, len: 22, off: 0, w: 9 }],
    rocks: [],
    crates: [0.11, 0.36, 0.585, 0.865],
    threshold: { piece: 5 },
    kit: 'crown',
    dress: [
      { kind: 'crowd', at: 0.01, off: 64, scale: 1.2 }, { kind: 'crowd', at: 0.75, off: -62 },
      { kind: 'panel', at: 0.05, off: -48, text: 'Threshold Crown' },
      { kind: 'panel', at: 0.235, off: 46, text: 'The Threshold', sub: 'Through it and round' },
      { kind: 'relay', at: 0.6, off: 110, y: 14, scale: 1.2 }, { kind: 'beacon', at: 0.9, off: -90, scale: 1.3 },
      { kind: 'hauler', at: 0.72, off: 130, y: 16, scale: 1.3 },
    ],
  },
];

/** The bench's tracks (`?race&go&track=ribbon`): each proves something the cups' tracks lean on. */
export const BENCH_TRACKS: readonly TrackDef[] = [
  {
    id: 'ribbon',
    name: 'Ribbon Test',
    where: 'The bench',
    line: 'A climb, banked bends, a whole twist and a banked drop',
    seed: 0x71b0,
    // a banked left, a climb to a banked right at the top, a long straight that rolls right over, a banked hairpin down,
    // the long way back down to the floor and two lefts home
    path: [
      ['s', 0, 28], ['l', 60, 90, 28, { bank: 18 }], ['s', 140, 26, { rise: 26 }], ['r', 44, 90, 26, { bank: 24 }],
      ['s', 170, 26, { twist: 1 }], ['l', 46, 180, 26, { bank: 30, rise: -10 }], ['s', 380, 26, { rise: -16 }],
      ['l', 40, 90, 26, { bank: 14 }], ['s', 0, 28], ['l', 50, 90, 28],
    ],
    close: [0, 8],
    lineAt: 90,
    strips: [{ at: 0.3, len: 22, off: 0, w: 9 }, { at: 0.86, len: 20, off: 0.35, w: 9 }],
    rocks: [],
    crates: [0.16, 0.42, 0.62, 0.88],
  },
];

export function trackDef(id: TrackId): TrackDef {
  return TRACKS.find((x) => x.id === id) ?? BENCH_TRACKS.find((x) => x.id === id) ?? TRACKS[0]!;
}
