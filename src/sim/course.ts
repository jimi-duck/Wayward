import { ABSORBED, HUBS, HUBS_FLAG } from '../content/hubs';
import { GATES, LEGS, NARROWS, ROAD, type RoadStop } from '../content/road';
import type { SystemKind } from '../content/systems';
import { gateOf, netted, regionDef, regionsOf, viewOf, type StarSystem } from './chart';
import { computeStats } from './build';
import { bonded, BONDED_RATE } from './charter';
import { fileCount } from './story';
import { RELAY_BROADCAST } from './calloway';
import { daysUntil, halfDays, PURSUIT } from './hunt';
import { here, options, type Journey } from './journey';
import { legOf, scriptKey, stopIndex } from './road';
import { NETWORK, sentinelState, type SentinelState } from './sofar';
import { accountCalled, debtLeft, ACCOUNT_DEBT } from './threads';

// ── the Course screen's view ──────────────────────────────────────────────
// What the Warden's Road shows between two stops (docs/ROAD.md): the leg goal,
// the next stop and the stop after it, the road as a line of stops, the dark
// lanes that lead nowhere, the pursuit in days and what the jump costs. Plain
// data; ui/course.ts draws it.

export interface Layer { name: string; purpose: string; kind: SystemKind }
type Pip = 'done' | 'here' | 'ahead';
export type Tone = 'calm' | 'amber' | 'red';

export interface Course {
  region: string;
  day: number;
  /** The stop she is at. */
  /** Where she stands; purpose is the stop's line, for the menu's Previously. */
  here: { name: string; kind: SystemKind; purpose: string; /** The stop's brief for the pause card (content/road.ts), '' when it has none. */ brief: string };
  /** The leg goal, with the jumps left to it. */
  goal: Layer & { jumps: number };
  /** What the screen names as the goal: the story's hub while it is ahead (Halden's Reach), else the leg's gate. */
  aim: Layer & { jumps: number };
  next: Layer;
  /** The stop after: none at the last stop. */
  after: Layer | null;
  /** The road: a pip for each stop, the Narrows last. `day`: the day she arrived, once flown; `net`: the Continuance Net holds it. */
  road: Array<{ name: string; kind: SystemKind; state: Pip; job: boolean; day?: number; net: boolean; /** The stop's Gate Sentinel, where the network has one (sim/sofar.ts). */ sentinel?: SentinelState }>;
  /** How many stops behind her the Net's edge is (0: it holds where she is), or null when it holds nothing on this leg behind her. */
  net: number | null;
  /** What the next stop offers: a depot, the Bonded rate there (as a markup), and whether the Net holds it. */
  nextAt: { depot: boolean; bonded: number; net: boolean };
  /** What there is to do where she is: a depot to refuel at, a job pinned here. */
  hereAt: { depot: boolean; job: boolean; bonded: number; net: boolean };
  /** The Wall's file. */
  file: { found: number; of: number };
  /** The ship's stores as the header reads them. */
  stores: { plates: number; maxPlates: number; cyrite: number };
  /**
   * What she is there to do (owner, 12 December 2026: the map is about the objective): the chapter's question at a hub, and its
   * steps in order (the hub's needs, or the Sentinel to reactivate), then the jump on. `done`: already behind her.
   */
  objective: { question: string; steps: Array<{ text: string; done: boolean }> };
  /** The Sentinel network: how many are reactivated (or forced), of how many. */
  network: { awake: number; of: number };
  /** The whole road, leg by leg (the prologue first): where she is in the game, and how far through this leg. */
  legs: { names: string[]; at: number; done: number; of: number; home: string };
  /** Dark lanes off the road: they lead nowhere. */
  lanes: number;
  pursuit: { who: 'custody' | 'calloway'; days: number; tone: Tone; hidden: boolean };
  /** The breach debt Kellern Recovery holds, once its Accounts have called: what is left, and whether it is settled (paid off, or its key taken). */
  debt: { left: number; settled: boolean } | null;
  /** The lane's cost against what is aboard. */
  fuel: { need: number; have: number };
  supplies: { need: number; have: number };
  to: StarSystem;
}

/** The index of a system on the road (0 the audit dock's system), or -1 off it. The Reach's, as the scripts and tests count it. */
const roadIndex = (j: Journey, s: StarSystem): number => (legOf(j.chart, s) === 0 && s.kind !== 'home' ? s.col - 1 : -1);

/**
 * Where she is on the leg the Course shows: the leg (through a gate, the next one) and her place in its stops, counted from 0 at
 * the first stop past the way in (-1 at the way in: the audit dock's system in the Reach, or the gate behind). Null off the road.
 */
function legPlace(j: Journey): { leg: number; pos: number; rows: RoadStop[] } | null {
  const s = here(j), c = j.chart, leg = legOf(c, s);
  if (leg < 0) return null;
  const gate = s.kind === 'gate' || s.kind === 'edge';
  // a hub journey (content/hubs.ts): the stops a hub folds in are not on the road
  const hubs = j.carry.flags.includes(HUBS_FLAG);
  const kept = (rows: RoadStop[]) => (hubs ? rows.filter((r) => !ABSORBED.has(r.name ?? '')) : rows);
  if (gate) { const next = leg + 1; return LEGS[next] && legOf(c, gateOf(c, next)) === next ? { leg: next, pos: -1, rows: kept(LEGS[next]!) } : null; }
  if (leg === 0 && hubs) { const rows = kept(ROAD.slice(1)); return { leg, pos: rows.findIndex((r) => r.name === s.name), rows }; }
  if (hubs && leg > 0) { const rows = kept(LEGS[leg]!); return { leg, pos: rows.findIndex((r) => r.name === s.name), rows }; }
  if (leg === 0) return { leg, pos: roadIndex(j, s) - 1, rows: ROAD.slice(1) };
  return { leg, pos: stopIndex(c, s), rows: LEGS[leg]! };
}

/** Whether the chart to plot from here is the road's: a road journey on a leg of the road, its gate ahead. */
export const onRoad = (j: Journey): boolean => legPlace(j) !== null && viewOf(j.chart, j.at) === legPlace(j)!.leg;

/** Who the pursuit is: the Custody until the relay has broadcast the route, then Calloway. */
export const pursuerOf = (flags: readonly string[]): 'custody' | 'calloway' => (flags.includes(RELAY_BROADCAST) ? 'calloway' : 'custody');

/** How far behind, as the screens read it: the half day, never a jump count. */
export const toneOf = (days: number): Tone => (days <= PURSUIT.red ? 'red' : days <= PURSUIT.amber ? 'amber' : 'calm');

const layer = (r: RoadStop | undefined): Layer | null => (r ? { name: r.name ?? '', purpose: r.purpose ?? '', kind: r.kind } : null);

/** The Course for a road journey at a stop, or null off the road. */
export function courseView(j: Journey): Course | null {
  const p = legPlace(j);
  if (!p || !onRoad(j)) return null;
  const s = here(j), c = j.chart, { leg, pos, rows } = p;
  const R = rows.length;
  const gate = gateOf(c, leg);
  const ada = leg === 0 && j.carry.flags.includes('ada_named');
  const gateLayer: Layer = { name: gate.name, purpose: ada ? NARROWS.ada : GATES[leg]?.purpose ?? '', kind: gate.kind };
  const stop = (i: number): Layer => (i >= R ? gateLayer : layer(rows[i])!);
  const o = options(j)[0];
  if (!o) return null;
  const days = halfDays(daysUntil(j.hunt, c, j.trail));
  const to = o.to;
  const debt = accountCalled(j.carry.flags) ? { left: debtLeft(j.carry.flags), settled: debtLeft(j.carry.flags) === 0 || j.carry.flags.includes('key_taken') || j.carry.flags.includes('account_paid') } : null;
  const hub = rows.findIndex((r, i) => i > pos && r.role === 'hub');
  const aim = hub >= 0 ? { ...layer(rows[hub])!, jumps: hub - pos } : { ...gateLayer, jumps: R - pos };
  const flags = new Set(j.carry.flags);
  const sysOf = (name: string) => c.systems.find((x) => x.name === name);
  const dayAt = (name: string) => { const id = sysOf(name)?.id; const l = j.legs.find((x) => x.system === id); return l ? Math.floor(l.day) + 1 : undefined; };
  const road: Course['road'] = [...rows.map((r, i) => ({ name: r.name ?? '', kind: r.kind, state: (i < pos ? 'done' : i === pos ? 'here' : 'ahead') as Pip, job: !!r.job })), { name: gate.name, kind: gate.kind, state: 'ahead' as Pip, job: false }]
    .map((r) => {
      const sys = sysOf(r.name), id = sys?.id;
      // the network on the map (owner's leftover, 12 December 2026): each stop with a Sentinel shows whether it is awake, dark or offline
      const key0 = sys ? scriptKey(c, sys) : undefined, key = key0 === 'audit' ? 'first' : key0;
      const sentinel = key && NETWORK.includes(key) ? sentinelState(key, flags) : undefined;
      return { ...r, ...(r.state === 'done' ? { day: dayAt(r.name) } : {}), net: !!id && netted(c, id), ...(sentinel ? { sentinel } : {}) };
    });
  let edge = -1;
  for (let i = 0; i <= pos; i++) if (road[i]!.net) edge = i;
  const max = computeStats(j.carry.levels).maxPlates;
  // the objective where she arrives: a hub's question and needs, else its Sentinel, then the jump on
  const key0 = scriptKey(c, s), key = key0 === 'audit' ? 'first' : key0;
  const hubDef = key ? HUBS[key] : undefined;
  const steps: Course['objective']['steps'] = hubDef
    ? hubDef.needs.map((n) => ({ text: n.step, done: n.flags.some((f) => flags.has(f)) }))
    : key && NETWORK.includes(key) ? [{ text: 'Reactivate the Sentinel', done: sentinelState(key, flags) !== 'asleep' }] : [];
  const onward = stop(pos + 1);
  steps.push({ text: `Jump to ${onward.name}`, done: false });
  const legCount = Math.min(LEGS.length, regionsOf(c).length);
  return {
    region: regionDef(c, leg)?.name ?? 'The Reach',
    day: Math.floor(j.day) + 1,
    here: { name: s.name, kind: s.kind, purpose: (pos >= 0 ? rows[pos]?.purpose : '') ?? '', brief: (pos >= 0 ? rows[pos]?.brief : s.kind === 'gate' || s.kind === 'edge' ? GATES[leg - 1]?.brief : '') ?? '' },
    goal: { ...gateLayer, jumps: R - pos },
    aim,
    next: stop(pos + 1),
    after: pos + 2 <= R ? stop(pos + 2) : null,
    road,
    net: edge < 0 ? null : pos - edge,
    nextAt: { depot: !!to.port, bonded: to.port && bonded(flags, to.holder) ? Math.round((BONDED_RATE - 1) * 100) : 0, net: netted(c, to.id) },
    hereAt: { depot: !!s.port && s.kind !== 'gate', job: pos >= 0 && !!rows[pos]?.job, bonded: s.port && s.kind !== 'gate' && bonded(flags, s.holder) ? Math.round((BONDED_RATE - 1) * 100) : 0, net: netted(c, s.id) },
    file: fileCount(flags, c.regionSet ?? 'three'),
    stores: { plates: Math.min(j.carry.plates, max), maxPlates: max, cyrite: Math.floor(j.carry.cyrite) },
    objective: { question: hubDef?.question ?? '', steps },
    network: { awake: NETWORK.filter((k) => sentinelState(k, flags) !== 'asleep').length, of: NETWORK.length },
    legs: { names: Array.from({ length: legCount }, (_, i) => regionDef(c, i)?.name ?? ''), at: leg, done: pos + 1, of: R + 1, home: c.systems.find((x) => x.kind === 'home')?.name ?? '' },
    lanes: 2 + ((pos + 1) % 2),
    pursuit: { who: pursuerOf(j.carry.flags), days, tone: toneOf(days), hidden: !!s.quiet },
    debt: debt && { ...debt, left: debt.settled ? 0 : debt.left },
    fuel: { need: o.fuel, have: Math.floor(j.carry.fuel) },
    supplies: { need: o.supplies, have: j.carry.supplies },
    to,
  };
}

export { ACCOUNT_DEBT };
