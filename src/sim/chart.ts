import { clamp } from '../core/math';
import {
  BASE_PRICES, EDGE_NAME, HOLDER_PRICES, HOME_NAME, NAMES, PORT_NAMES, SYSTEMS, type Holder, type Prices, type SystemKind,
} from '../content/systems';
import { PLACE_CHANCE, PLACE_ORDER, PLACES, SIGNAL_REWARDS, type PlaceId, type Reward } from '../content/phenomena';
import { REGIONS, REGION_SETS, NAME_PEOPLE, NAME_PLACES, type RegionDef, type RegionSet } from '../content/regions';
import type { RoadStop } from '../content/road';
import type { Exp } from '../content/profiles';
import { Rng } from './rng';
import { layScatter, RAID_MARKUP, type Fleet } from './scatter';
import { dhypot } from '../core/dmath';

// ── the chart ─────────────────────────────────────────────────────────────
// The way out the Wayward runs across: three regions (content/regions.ts),
// the Reach, the Marches and the Hollows, left to right from Cerro (the
// home system, the Breakout) to the Threshold (the last lane the old charts
// know), each a few columns of systems ending in a single gate, joined by
// lanes. Laid out from a seed and the templates in content/systems.ts, so a
// journey's map is the same every time it loads.
//
//   lanes    · every lane costs Cyrite to jump and days to cross; most run
//              one column on, a few run sideways.
//   the Net  · Continuance control, spreading from Cerro along the lanes a
//              little every day, faster into systems with Cyrite to take.
//              A netted system has a blockade at its Jump Gate, a Custody
//              that starts out looking for you, dearer markets and fewer
//              friendly calls. A stall holds it out of one system for a
//              while.
//   what you know · the Net's edge as it was when you last had news of it
//              (the systems within two jumps of you, each arrival), prices
//              only where you have been, Cyrite as a survey estimate that
//              can be out by a quarter until you have flown the system.
//   places   · most systems past Cerro have something in them (content/
//              phenomena.ts): a storm, a wreck, a beacon, a Thren lane.
//              Storms and nebulae show from anywhere; the rest once you
//              are within sight of them. Each is there until dealt with.
//   breathers · a region's `quiet` row marks some mining and transit systems
//              quiet (layQuiet): no pursuit, no cards, the heat fades. A
//              quiet system the Net has reached is not quiet.
//   the rest · Holdfasts, Drift fleets, Gutter raids, the Voice and the
//              Thren move on their own (sim/scatter.ts).

export interface StarSystem {
  id: string;
  name: string;
  kind: SystemKind;
  col: number;
  /** The region (content/regions.ts); absent in a save from before them, which has only the one. */
  region?: number;
  /** Position on the chart, 0 to 1 both ways. */
  x: number;
  y: number;
  holder: Holder;
  /** Cyrite richness and food supply, 0 to 1. */
  cyrite: number;
  supplies: number;
  /** The port's name and prices (before the Net's mark-up), or no port. */
  port: { name: string; prices: Prices } | null;
  /** World units from the arrival point to the Jump Gate. */
  lane: number;
  /** The survey's estimate of `cyrite`, until it has been flown. */
  survey: number;
  /** A breather: nothing hunts you here and no cards call (see `layQuiet`). Absent in a save from before them. */
  quiet?: boolean;
}

export interface Route {
  a: string;
  b: string;
  /** Cyrite to jump it, and days in the lane. */
  cyrite: number;
  days: number;
}

/** A place in a system: which, whether you know of it, whether it is dealt with, and what a strange signal will turn out to be. */
export interface Place {
  id: PlaceId;
  seen: boolean;
  done: boolean;
  reward: Reward;
}

/** What is going on in a system (content/situations.ts): which, whether you know of it, and how it ended. */
export interface Sit {
  id: string;
  seen: boolean;
  done: boolean;
  /** Promised on the alien thread's timetable (or a guaranteed beat), not rolled. */
  arc?: boolean;
  result?: 'won' | 'lost' | 'declined' | 'ignored';
}

/** Prices round a region move for a while after a delivery was missed or a convoy lost. */
export interface Market { region: number; until: number; mult: Partial<Prices> }

export interface Chart {
  systems: StarSystem[];
  routes: Route[];
  /** The survival mode's multiplier on what a lane costs in Cyrite, already in `routes`; a lane opened later (a shortcut) takes it too. Absent: 1. */
  fuel?: number;
  home: string;
  edge: string;
  /** The Net's progress into each system: at 1, it is netted. */
  net: Record<string, number>;
  /** Days left that a system holds the Net out. */
  stall: Record<string, number>;
  /** What you know: systems flown, the Net as last seen, and the day it was seen. */
  visited: string[];
  seenNet: string[];
  seenDay: number;
  /** The places, by system. */
  places: Record<string, Place>;
  /** What is going on, by system (sim/situations.ts), and the prices it has moved. Absent in a save from before them. */
  situations?: Record<string, Sit>;
  market?: Market[];
  /** The sky each open system was dealt (sim/experience.ts). Absent in a save from before them: composed on load. */
  exp?: Record<string, Exp>;
  /** What the factions are doing on their own (sim/scatter.ts): Drift fleets on the move, Thren by system, Gutter raids (days left). Absent in a save from before them. */
  drifts?: Fleet[];
  thren?: Record<string, number>;
  raid?: Record<string, number>;
  /** The region table it was laid out with (content/regions.ts). Absent: the three regions every journey had before the long one. */
  regionSet?: RegionSet;
}

/**
 * What a lane costs to jump, in jump fluid: a base and so much for each unit of distance. A long lane costs
 * clearly more than a short one (the same mean as before, about 16, over a wider spread), so the choice at a
 * fork is also a choice of what to spend (docs/BALANCE-FORKS.md). A journey already saved keeps its own lanes.
 */
const LANE_COST = { base: 8, perDistance: 20 } as const;

/** The Net's pace: progress a day into a system next to a netted one, before richness. */
export const NET_RATE = 0.45;
/** How much harder each further netted neighbour presses a system. */
const NET_PRESS = 0.5;
/** A Holdfast's claim holds the Net back: its pace there is multiplied by this. */
const HOLDFAST_HOLD = 0.4;
/** How far the news reaches: the Net is seen this many jumps out, each arrival. */
export const SIGHT = 2;
/** What the Net does to a port: dearer Cyrite, supplies and plates. */
export const NET_MARKUP: Partial<Record<keyof Prices, number>> = { cyrite: 1.4, supplies: 1.4, plate: 1.25 };

/** The chart's columns: Cerro, then for each region its columns and its gate, with the region each belongs to. */
const layoutOf = (regions: RegionDef[]): Array<{ kinds: SystemKind[]; n: number; region: number; stop?: RoadStop }> => [
  { kinds: ['home'], n: 1, region: 0 },
  ...regions.flatMap((r, i) => [
    ...r.cols.map((kinds, k) => ({ kinds, n: r.sizes[k]!, region: i, stop: r.road?.[k] })),
    { kinds: [r.last ? 'edge' : 'gate'] as SystemKind[], n: 1, region: i },
  ]),
];

/** Columns on the three-region chart. */
export const COLS = layoutOf(REGIONS).length;

/** The region table a chart was laid out with, a region in it, and the old region it plays as (places, story beats, the act). */
export const regionsOf = (c: Chart): RegionDef[] => REGION_SETS[c.regionSet ?? 'three'];
export const regionDef = (c: Chart, region: number): RegionDef | undefined => regionsOf(c)[region];
export const tierOf = (c: Chart, region: number): number => regionDef(c, region)?.tier ?? region;
/** The columns a chart has, Cerro to the Threshold. */
export const colsOf = (c: Chart): number => 1 + Math.max(...c.systems.map((s) => s.col));

/** The region a system is in (a save from before regions has only the one). A gate is the last system of its region. */
export const regionOf = (s: StarSystem) => s.region ?? 0;
/** The region the chart shows from a system: through a gate, the next one. */
export const viewOf = (c: Chart, id: string) => { const s = sysById(c, id); return s.kind === 'gate' ? regionOf(s) + 1 : regionOf(s); };
/** The way out of a region: its gate, or the Threshold. */
export const gateOf = (c: Chart, region: number): StarSystem =>
  c.systems.find((s) => (s.kind === 'gate' || s.kind === 'edge') && regionOf(s) === region) ?? sysById(c, c.edge);
/** The systems the chart shows for a region: the way in (Cerro or the gate behind), its own, and its gate. */
export function regionSystems(c: Chart, region: number): StarSystem[] {
  return c.systems.filter((s) => regionOf(s) === region || (s.kind === 'gate' && regionOf(s) === region - 1));
}
/** The regions a chart was laid out with (one, for a save from before them). */
export const regionCount = (c: Chart) => 1 + Math.max(0, ...c.systems.map(regionOf));

/** The first columns past Cerro run short (units, about 10 km), so the early game is a hop and not a haul. */
const EARLY_COLS = 4;
const EARLY_LANE = [900, 1100] as const;
/**
 * The Warden's Road keeps every gate close (living-world plan, 22 November 2026): 5.5 to 6.5 km from arrival, so a stop is
 * its scene and not a haul. The owner read a story place as 25 km off when the number was the gate's.
 */
export const ROAD_LANE = [550, 650] as const;

const round5 = (n: number) => Math.max(1, Math.round(n));

function pricesFor(holder: Holder, rng: Rng): Prices {
  const m = HOLDER_PRICES[holder];
  const p = { ...BASE_PRICES };
  for (const k of Object.keys(p) as Array<keyof Prices>) {
    const v = BASE_PRICES[k] * (m[k] ?? 1) * rng.range(0.9, 1.1);
    p[k] = k === 'cyrite' || k === 'supplies' ? Math.max(1, Math.round(v)) : Math.round(v / 5) * 5;
  }
  return p;
}

const joinPlace = (p: string): string => (p.startsWith('’') ? p : ` ${p}`);

/** A name for a system in a region that makes its own: an opening and an ending, not used yet on this chart. */
function nameIn(R: RegionDef, rng: Rng, used: Set<string>): string {
  const { pre, post } = R.names!;
  for (let tries = 0; tries < 40; tries++) {
    const a = rng.int(pre.length), b = rng.int(post.length);
    // about four in ten read as a real name and a place-word; chosen from the same two draws, so the rest of the chart is unchanged
    const name = (a * 7 + b * 3) % 10 < 4 ? NAME_PEOPLE[(a + b * 5) % NAME_PEOPLE.length]! + joinPlace(NAME_PLACES[(a * 3 + b) % NAME_PLACES.length]!) : pre[a]! + post[b]!;
    if (!used.has(name)) { used.add(name); return name; }
  }
  // the pairs ran out: number it
  for (let n = 2; ; n++) { const name = `${pre[rng.int(pre.length)]!}${post[rng.int(post.length)]!} ${n}`; if (!used.has(name)) { used.add(name); return name; } }
}

/** A dealt lane on the road, folded into ROAD_LANE (the same draw, so the rest of the chart is unchanged); off the road, as dealt. */
export function roadLane(set: RegionSet | undefined, dealt: number): number {
  if (set !== 'road') return dealt;
  const lo = ROAD_LANE[0], span = ROAD_LANE[1] - ROAD_LANE[0];
  return lo + Math.round(((dealt * 7919) % (span + 1)) / 50) * 50;
}

/** Lay a chart out from a seed: the three regions every journey had, or (for the long journey) the eight. */
export function makeChart(seed: number, set: RegionSet = 'three', breathers = 1): Chart {
  const rng = new Rng(seed ^ 0x5eed);
  const regions = REGION_SETS[set], LAYOUT = layoutOf(regions), COLS = LAYOUT.length;
  const names = [...NAMES], used = new Set<string>();
  const systems: StarSystem[] = [];
  for (let col = 0; col < COLS; col++) {
    const { n, region, stop } = LAYOUT[col]!;
    const R = regions[region]!;
    // each column deals its kinds from a shuffled list, so a region always has ports and mines spread across it
    const kinds = [...LAYOUT[col]!.kinds];
    for (let i = kinds.length - 1; i > 0; i--) { const j = rng.int(i + 1); [kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]; }
    for (let i = 0; i < n; i++) {
      const kind = kinds[i % kinds.length]!;
      const t = SYSTEMS[kind];
      const pool = R.holders[kind] ?? t.holders;
      // a road stop (content/road.ts) fixes what the seed would have dealt; the draws are still made, so the sky and rock stay seeded
      const dealt = pool[rng.int(pool.length)]!;
      const holder = stop?.holder ?? dealt;
      const dealtName = kind === 'home' ? HOME_NAME : kind === 'edge' ? EDGE_NAME : kind === 'gate' ? R.gate : R.names ? nameIn(R, rng, used) : names.splice(rng.int(names.length), 1)[0]!;
      const name = stop?.name ?? dealtName;
      const cyrite = Math.round(rng.range(t.cyrite[0], t.cyrite[1]) * 100) / 100;
      // the Voice and the Thren keep no docks
      const portNames = PORT_NAMES[holder];
      const rolled = rng.next() < t.port * (kind === 'home' ? 1 : R.port) && portNames.length > 0;
      const hasPort = stop?.port === undefined ? rolled : stop.port !== null;
      const y = n === 1 ? 0.5 : clamp((i + 0.5) / n + rng.range(-0.08, 0.08), 0.08, 0.92);
      systems.push({
        id: `s${systems.length}`, name, kind, col, region, x: col / 5, y, holder, cyrite,
        supplies: Math.round(rng.range(t.supplies[0], t.supplies[1]) * 100) / 100,
        port: hasPort ? { name: kind === 'home' ? 'Frontier Supply' : stop?.port ?? portNames[rng.int(portNames.length)]!, prices: kind === 'home' ? { ...BASE_PRICES } : pricesFor(holder, rng) } : null,
        lane: roadLane(set, Math.round((col <= EARLY_COLS ? rng.range(EARLY_LANE[0], EARLY_LANE[1]) : rng.range(t.lane[0], t.lane[1])) / 50) * 50),
        survey: clamp(Math.round((cyrite + rng.range(-0.25, 0.25)) * 100) / 100, 0, 1),
        ...(stop?.quiet ? { quiet: true } : {}),
      });
    }
  }
  const routes: Route[] = [];
  const link = (a: StarSystem, b: StarSystem) => {
    if (routes.some((r) => (r.a === a.id && r.b === b.id) || (r.a === b.id && r.b === a.id))) return;
    const d = dhypot((a.x - b.x) * 1.6, a.y - b.y);
    routes.push({ a: a.id, b: b.id, cyrite: round5(LANE_COST.base + LANE_COST.perDistance * d + rng.range(-1, 2)), days: d > 0.42 ? 2 : 1 });
  };
  for (let col = 0; col < COLS - 1; col++) {
    const here = systems.filter((s) => s.col === col), next = systems.filter((s) => s.col === col + 1);
    // each system links on to the two nearest in the next column: a real fork at every step, never a list
    for (const s of here) {
      const by = [...next].sort((p, q) => Math.abs(p.y - s.y) - Math.abs(q.y - s.y));
      link(s, by[0]!);
      if (by[1]) link(s, by[1]);
    }
    // and nothing is left without a way in
    for (const t of next) if (!routes.some((r) => r.b === t.id || r.a === t.id)) link([...here].sort((p, q) => Math.abs(p.y - t.y) - Math.abs(q.y - t.y))[0]!, t);
  }
  const home = systems[0]!.id, edge = systems[systems.length - 1]!.id;
  const c: Chart = { systems, routes, home, edge, net: { [home]: 1 }, stall: {}, visited: [home], seenNet: [home], seenDay: 0, places: {} };
  if (set !== 'three') c.regionSet = set;
  c.places = layPlaces(c, seed);
  layQuiet(c, seed, breathers);
  layScatter(c, seed);
  arrive(c, home, 0);
  return c;
}

/**
 * Deal the places out over a laid-out chart. Its own generator, so the
 * systems and lanes of a seed are the same as they were before places, and
 * a save from before them can be given the same ones.
 */
export function layPlaces(c: Chart, seed: number): Record<string, Place> {
  const rng = new Rng(seed ^ 0x91ace);
  const out: Record<string, Place> = {};
  const used = new Map<PlaceId, number>();
  for (const s of c.systems) {
    if (rng.next() >= (PLACE_CHANCE[s.kind] ?? 0)) continue;
    // the ones that fit here, less likely each time one has been dealt already
    const r = tierOf(c, regionOf(s));
    const pool = PLACE_ORDER.filter((id) => { const d = PLACES[id]; return d.kinds.includes(s.kind) && r >= d.regions[0] && r <= d.regions[1]; });
    if (!pool.length) continue;
    const w = (id: PlaceId) => PLACES[id].weight / (1 + 1.5 * (used.get(id) ?? 0));
    let roll = rng.next() * pool.reduce((t, id) => t + w(id), 0);
    let id = pool[pool.length - 1]!;
    for (const p of pool) { roll -= w(p); if (roll <= 0) { id = p; break; } }
    used.set(id, (used.get(id) ?? 0) + 1);
    const d = PLACES[id];
    out[s.id] = { id, seen: d.far, done: false, reward: d.reward === 'unknown' ? SIGNAL_REWARDS[rng.int(SIGNAL_REWARDS.length)]! : d.reward };
  }
  return out;
}

/**
 * Mark a region's breathers: the share of its mining and transit systems its
 * `quiet` row gives. Its own generator, so the systems and lanes of a seed
 * are the same as without them. A region with no `quiet` row has none.
 */
export function layQuiet(c: Chart, seed: number, breathers = 1): void {
  const rng = new Rng(seed ^ 0x9a1e7);
  for (const s of c.systems) {
    const share = Math.min(1, (regionDef(c, regionOf(s))?.quiet ?? 0) * breathers);
    if (share > 0 && (s.kind === 'mining' || s.kind === 'transit') && rng.next() < share) s.quiet = true;
  }
}

/** The place in a system you know of and have not dealt with, if any. */
export function placeAt(c: Chart, id: string): Place | null {
  const p = c.places[id];
  return p && p.seen && !p.done ? p : null;
}

/** Bring the places within `n` jumps of a system onto the chart. */
export function sightPlaces(c: Chart, id: string, n: number): void {
  const near = within(c, id, n);
  for (const s of c.systems) {
    const p = c.places[s.id], q = c.situations?.[s.id];
    if ((p || q) && near.has(s.id)) { if (p) p.seen = true; if (q) q.seen = true; }
  }
}

/** Every system within `n` jumps of `id` (itself included), from one search rather than one per system. */
export function within(c: Chart, id: string, n: number): Set<string> {
  const dist = new Map([[id, 0]]);
  const queue = [id];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!, d = dist.get(at)!;
    if (d >= n) continue;
    for (const { to } of lanesFrom(c, at)) if (!dist.has(to.id)) { dist.set(to.id, d + 1); queue.push(to.id); }
  }
  return new Set(dist.keys());
}

/**
 * A lane the charts never had: from `id` to the nearest system two columns
 * on (one, at the far side) that it has no lane to. Cheap, and a day.
 * Returns the system it reaches, or null if there is nowhere for one to go.
 */
export function openShortcut(c: Chart, id: string): StarSystem | null {
  const s = sysById(c, id);
  const col = Math.min(colsOf(c) - 1, s.col + 2);
  // never past the region's gate: every way on goes through it
  const by = c.systems.filter((t) => (t.col === col || t.col === s.col + 1) && t.kind !== 'home' && regionOf(t) === regionOf(s) && !routeBetween(c, id, t.id))
    .sort((p, q) => (q.col - p.col) || Math.abs(p.y - s.y) - Math.abs(q.y - s.y));
  const to = by[0];
  if (!to) return null;
  c.routes.push({ a: id, b: to.id, cyrite: Math.max(1, Math.round(10 * (c.fuel ?? 1))), days: 1 });
  return to;
}

export const sysById = (c: Chart, id: string): StarSystem => {
  const s = c.systems.find((x) => x.id === id);
  if (!s) throw new Error(`no system ${id}`);
  return s;
};

/** The lanes out of a system, and where they go. */
export function lanesFrom(c: Chart, id: string): Array<{ to: StarSystem; route: Route }> {
  return c.routes.filter((r) => r.a === id || r.b === id).map((r) => ({ to: sysById(c, r.a === id ? r.b : r.a), route: r }));
}

export function routeBetween(c: Chart, a: string, b: string): Route | null {
  return c.routes.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ?? null;
}

export const netted = (c: Chart, id: string) => (c.net[id] ?? 0) >= 1;

/** Jumps between two systems by the lanes (Infinity if there is no way). */
export function jumps(c: Chart, from: string, to: string): number {
  if (from === to) return 0;
  const dist = new Map([[from, 0]]);
  const queue = [from];
  while (queue.length) {
    const id = queue.shift()!;
    for (const { to: n } of lanesFrom(c, id)) {
      if (dist.has(n.id)) continue;
      dist.set(n.id, dist.get(id)! + 1);
      if (n.id === to) return dist.get(n.id)!;
      queue.push(n.id);
    }
  }
  return Infinity;
}

/**
 * The Net spreads for `days`: every system next to a netted one, and not
 * holding it out, falls a little further, faster where there is Cyrite to
 * take. Stepped in quarter days, so a system netted at noon pushes on by
 * evening. Returns the systems newly netted.
 */
export function spreadNet(c: Chart, days: number, rng: Rng): string[] {
  const fell: string[] = [];
  let left = days;
  while (left > 1e-6) {
    const dt = Math.min(0.25, left);
    left -= dt;
    for (const id of Object.keys(c.stall)) if ((c.stall[id]! -= dt) <= 0) delete c.stall[id];
    // the front, and how many netted systems press on each part of it: a broad front pushes harder
    const front = c.systems.filter((s) => !netted(c, s.id) && !c.stall[s.id]).map((s) => ({ s, n: lanesFrom(c, s.id).filter((l) => netted(c, l.to.id)).length })).filter((f) => f.n > 0);
    for (const { s, n } of front) {
      c.net[s.id] = (c.net[s.id] ?? 0) + dt * netPace(c, s) * (1 + NET_PRESS * (Math.min(n, 3) - 1)) * rng.range(0.7, 1.3);
      if (netted(c, s.id)) { c.net[s.id] = 1; fell.push(s.id); }
    }
  }
  return fell;
}

/** The Net gains `days` of its spread in one system at a stroke, front or not (a survey relay left to finish). */
export function pushNet(c: Chart, id: string, days: number): void {
  if (netted(c, id) || c.stall[id]) return;
  c.net[id] = Math.min(1, (c.net[id] ?? 0) + days * netPace(c, sysById(c, id)));
}

/** The Net's pace into a system a day: faster for Cyrite, slower the further out, slower into a Holdfast's claim. */
function netPace(c: Chart, s: StarSystem): number {
  return NET_RATE * (0.5 + s.cyrite) * (regionDef(c, regionOf(s))?.net ?? 1) * (s.holder === 'holdfast' ? HOLDFAST_HOLD : 1);
}

/** Arriving somewhere: the system is flown (its Cyrite is known, its prices too), and the news brings the Net's edge up to date nearby. */
export function arrive(c: Chart, id: string, day: number): void {
  if (!c.visited.includes(id)) c.visited.push(id);
  const near = [...within(c, id, SIGHT)];
  c.seenNet = [...c.seenNet.filter((s) => !near.includes(s)), ...near.filter((s) => netted(c, s))];
  c.seenDay = day;
  sightPlaces(c, id, SIGHT);
}

/** What a port charges now: its own prices, marked up once the Net holds the system, and while the Gutter raids it. */
export function pricesAt(c: Chart, id: string): Prices | null {
  const s = sysById(c, id);
  if (!s.port) return null;
  const net = netted(c, id), raid = (c.raid?.[id] ?? 0) > 0;
  const moved = (c.market ?? []).filter((m) => m.region === regionOf(s) && m.until > c.seenDay);
  if (!net && !raid && !moved.length) return s.port.prices;
  const p = { ...s.port.prices };
  const marks: Array<[keyof Prices, number]> = [
    ...(net ? Object.entries(NET_MARKUP) as Array<[keyof Prices, number]> : []), ...(raid ? [['cyrite', RAID_MARKUP], ['supplies', RAID_MARKUP]] as Array<[keyof Prices, number]> : []),
    ...moved.flatMap((m) => Object.entries(m.mult) as Array<[keyof Prices, number]>),
  ];
  for (const [k, m] of marks) {
    const v = p[k] * m;
    p[k] = k === 'cyrite' || k === 'supplies' ? Math.max(1, Math.round(v)) : Math.round(v / 5) * 5;
  }
  return p;
}

/** The Cyrite you believe is there: the truth once flown, the survey before. */
export const cyriteKnown = (c: Chart, s: StarSystem) => (c.visited.includes(s.id) ? s.cyrite : s.survey);
