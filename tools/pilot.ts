import { angleDelta, clamp } from '../src/core/math';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { UPGRADE, type Branch } from '../src/content/upgrades';
import { ALIEN_TYPES, beamLive, cloaked, FIRE_RANGE, rayDist } from '../src/sim/enemies';
import { identity } from '../src/sim/build';
import { thrustPerStep, topSpeed, turnPerStep } from '../src/sim/ship';
import { BASE } from '../src/sim/stats';
import { SHIP_R } from '../src/sim/tuning';
import { World } from '../src/sim/world';
import { PATCH_COST } from '../src/sim/breakout';
import { paintAt } from '../src/sim/postjump';
import type { Tone } from '../src/sim/comms';
import type { RunStats } from '../src/sim/run';
import type { GameEvent } from '../src/sim/events';
import { blockOf, budgets, cost, reachable, wayFor } from '../src/sim/bay';
import { live } from '../src/sim/encounters';
import { ARCADE_PRICE, FITTING } from '../src/content/web';
import { MODULE_BY_ID } from '../src/content/modules';
import type { SurvivalId } from '../src/content/survival';
import { STARVED } from '../src/sim/uplink';
import { inSight, planRoute } from '../src/sim/route';
import { solidsOf } from '../src/sim/solids';

/** The arcade pilot presses B in a quiet moment (as a player who knows the key would); PILOT_NO_B=1 leaves it to the bay's own openings. */
const B_KEY = process.env.PILOT_NO_B !== '1';

// ── the scripted pilot ────────────────────────────────────────────────────
// A competent, unspectacular player, for balancing. It picks a goal (nose
// on a target at its weapon's range, leading it; else toward krail,
// pickups and objectives), then keeps that goal safe with a short look-ahead:
// ten times a second it flies a dozen candidate headings 1.2s forward
// against where rock, hulls, fire, beams, telegraphed charges and landing
// circles will be, and takes the safest that still serves the goal. It sees
// new fire only after a person's reaction time, shoots what is in front of
// it, rolls when the look-ahead finds no clean line, and builds the ship to a strategy from the cards
// it is dealt, and answers comms cards by a policy. It plays through the same
// API the app does (step, choose, answerHail, answer), so a balance number
// here is a number in the game.

export type Strategy =
  | { kind: 'random' }
  | { kind: 'focus'; branch: Branch; second?: Branch }
  /** Spreads over guns, torpedoes, defence, handling and kit, so it has to keep balancing power, heat and mass. */
  | { kind: 'wide' };

/** How the pilot answers comms cards: by the kind of answer it reaches for first. */
export type Policy = 'fight' | 'run' | 'pay' | 'bluff' | 'take';
const PREFER: Record<Policy, Tone[]> = {
  fight: ['fight', 'help', 'trade', 'refuse', 'pay', 'bluff', 'run'],
  run: ['run', 'refuse', 'trade', 'pay', 'help', 'bluff', 'fight'],
  pay: ['pay', 'trade', 'help', 'refuse', 'bluff', 'run', 'fight'],
  bluff: ['bluff', 'trade', 'help', 'pay', 'refuse', 'run', 'fight'],
  // a person who says yes: helps, then fights, and takes every job it is offered
  take: ['help', 'fight', 'trade', 'bluff', 'pay', 'refuse', 'run'],
};

/** One answered card, and what it did to the ship there and then. */
export interface Answer {
  card: string;
  choice: string;
  won: boolean;
  krail: number;
  chits: number;
  heat: number;
  /** Hostile hulls it brought, or the blockade it started. */
  fight: boolean;
}

export interface PilotOptions {
  maxTime?: number;
  /** Evade every hail that can be evaded. */
  evade?: boolean;
  unlocked?: string[];
  /** The survival mode (content/survival.ts), the baseline unless given. */
  survival?: SurvivalId;
  /** Fly with the environment's features on (docs/ENVIRONMENT.md). */
  space?: boolean;
  /** Input lag in steps (reaction to new fire is modelled separately, REACT). */
  lag?: number;
  /** Fly the Breakout instead of the endless arcade run. */
  breakout?: boolean;
  /** How to answer comms cards (the Breakout). Bluff by default. */
  policy?: Policy;
  /** Docked at a port (once a dock, before trading): the journey's chance to plot again. */
  onDock?: (w: World) => void;
  /** An answer to take before the policy's, when it has one (the ship pilot uses what it built). */
  answer?: (w: World) => string | null;
  /** Sees every event and the world after each step, for the measuring tools. */
  watch?: (w: World, events: readonly GameEvent[]) => void;
  /** The yard's modules the pilot wants at a port (the Story mode), most wanted first; others it leaves. */
  modules?: string[];
  /** Fit nothing in the bay: the Story ship as it left Cerro (the upgrade report's baseline). */
  noShop?: boolean;
  /** Fly a taken job's goal: to its mark, and hold there, before the Jump Gate (the person-like pilot). */
  chase?: boolean;
  /** Mine on until the hold has this much Cyrite before heading for the gate, or `linger` seconds pass (the person-like pilot). */
  linger?: { cyrite: number; secs: number };
  /** In a hub system (content/hubs.ts): fly to every point of interest on the scan before the gate. */
  visit?: boolean;
  /** What to do when the Scrapgate's patrol says stop (sim/standoff.ts). By seed unless given: a third stop, a third run, a third shoot. */
  patrol?: 'stop' | 'run' | 'shoot';
}

export interface PilotResult {
  run: RunStats;
  strategy: string;
  identity: string;
  /** Plates lost and gained in each minute. */
  lostByMinute: number[];
  gainedByMinute: number[];
  /** Run time at which refits 1, 5, 10 and 15 came. */
  refitAt: Record<number, number>;
  bossFights: Array<{ faction: string; outcome: 'killed' | 'escaped' | 'died'; seconds: number; hpLeft: number; refit: number }>;
  /** Seconds with a hostile in firing range, or a capital ship fighting. */
  combat: number;
  /** Seconds with three or more hostiles in firing range at once, and the most there ever were. */
  crowd: number;
  peak: number;
  /** The longest stretch, in seconds, with no hostile in firing range and no capital ship fighting, and how many times a hostile came into range from nothing. */
  longestCalm: number;
  contacts: number;
  /** The arcade's refit bay at the end: the budgets drawn against the ratings. */
  budget: { use: { load: number }; cap: { load: number } };
  answers: Answer[];
  /** The arcade's bay: when a refit's price was first aboard, when the bay first opened, how often it opened, the picks it took per opening, and the mean wait from a price aboard to the bay open. */
  bay: { earned: number; offered: number; opens: number; picks: number; wait: number };
  /** The first capital ship: when it was sighted or arrived, and how it ended (killed, avoided: it jumped out unprovoked, escaped: it left the fight, none). */
  firstCapital: { at: number; outcome: string };
  /** When the first specialisation was fitted (or -1). */
  firstSpec: number;
  /** Plates the self-repair mended, and the mean seconds from a plate lost to the hull back at that count (plates never restored are left out). */
  mended: number;
  hitToPlate: number;
  /** Seconds with a wave in, a sector event live and a capital ship about, all at once. */
  overlap: number;
}

/**
 * The comms answer. The policy's favourite kind of answer the ship can take
 * (a bluff only if the odds are at least even), then the next kind. It never
 * reads the intent estimate: the report shows what a player who always
 * answers the same way gets.
 */
export function pickAnswer(w: World, policy: Policy): string {
  const o = (w.comms ?? w.call)!;
  // the Board (content/board.ts): the pilot has read the Wall, as a player who found the clues has; BOARD=wrong answers it blind
  if (o.def.id.startsWith('board_') && process.env.BOARD !== 'wrong') {
    const right = o.def.choices.find((ch) => [ch.win.flag ?? []].flat().includes(`${o.def.id}_right`));
    if (right) return right.id;
  }
  for (const tone of PREFER[policy]) {
    const c = o.choices.find((ch) => ch.ok && ch.tone === tone && (tone !== 'bluff' || ch.odds === null || ch.odds >= 0.4));
    if (c) return c.id;
  }
  return o.choices.find((ch) => ch.ok)!.id;
}

const blank = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });

export function stratName(s: Strategy): string {
  return s.kind === 'random' || s.kind === 'wide' ? s.kind : `${s.branch}${s.second ? `+${s.second}` : ''}`;
}

const KIND_BONUS: Record<string, number> = { system: 4, spec: 5, synergy: 4, tech: 5, stat: 1 };
const WIDE_BRANCHES = new Set<string>(['laser', 'torpedo', 'defence', 'mobility', 'utility']);
const WEAPON_BRANCHES = new Set<string>(['laser', 'torpedo', 'mine', 'plasma', 'close']);

/** How much the strategy wants a module of the bay: its branch, then its second, a little defence, tech and synergies; fittings when their budget is short; the yard's modules it was told to want. */
function want(w: World, s: Strategy, id: string, modules: readonly string[] = []): number {
  if (MODULE_BY_ID[id]) { const i = modules.indexOf(id); return i < 0 || (w.bk && (w.levels[id] ?? 0) >= 3) ? -1 : 16 - i; }
  if (FITTING[id]) {
    // the reactor when the load is near its rating
    const { use, cap } = budgets(w.levels);
    return cap.load - use.load < 2 ? 14 : 0.5;
  }
  const u = UPGRADE[id]!;
  if (s.kind === 'random') return 1;
  if (s.kind === 'wide') {
    const v = WIDE_BRANCHES.has(u.branch) ? 8 : 2;
    return (v + (KIND_BONUS[u.kind] ?? 0)) / (1 + 0.2 * (w.levels[id] ?? 0));
  }
  let v = u.branch === s.branch ? 10 : u.branch === s.second ? 6 : 0;
  if (!WEAPON_BRANCHES.has(s.branch) && !(s.second && WEAPON_BRANCHES.has(s.second)) && u.branch === 'laser') v += 8;
  if (u.branch === 'defence') v += 3;
  if (u.branch === s.branch || u.branch === s.second || u.kind === 'tech' || u.kind === 'synergy') v += KIND_BONUS[u.kind] ?? 0;
  else if (u.kind === 'system') v -= 3;
  // the Story's ladders have no end and climb in price: a player spreads their Cyrite over them rather than pour it all into one
  return w.bk ? v / (1 + 0.2 * (w.levels[id] ?? 0)) : v;
}

/**
 * How seen she would be (0 to 1, and past) if she went in from `d` to `at` now on her own bearing from the middle, sat there for `hold` seconds
 * and came back out to `out`, at `v` units a second: the patrols swing round at the rate they have now (sim/stage.ts `patrol`), as anybody
 * watching their circles can tell.
 */
function sweptIn(w: World, c: { x: number; z: number }, me: number, d: number, at: number, out: number, hold: number, v: number): number {
  const ps = w.aliens.filter((a) => a.ward?.act === 'patrol').map((a) => ({ r: Math.hypot(a.x - c.x, a.z - c.z), th: Math.atan2(a.z - c.z, a.x - c.x), dir: Math.sign((a.x - c.x) * a.vz - (a.z - c.z) * a.vx) || 1 }));
  const inT = (d - at) / v, outT = (out - at) / v;
  let seen = 0, most = 0;
  for (let t = 0; t < inT + hold + 0.6 + outT; t += 0.1) {
    const rho = t < inT ? d - (d - at) * (t / inT) : t < inT + hold + 0.6 ? at : at + (out - at) * ((t - inT - hold - 0.6) / outT);
    const x = Math.cos(me) * rho, z = Math.sin(me) * rho;
    const hit = ps.some((p) => Math.hypot(Math.cos(p.th + p.dir * 0.22 * t) * p.r - x, Math.sin(p.th + p.dir * 0.22 * t) * p.r - z) < 64);
    seen = Math.max(0, seen + (hit ? 0.3 : -0.18) * 0.1);
    most = Math.max(most, seen);
  }
  return most;
}

/**
 * The refit bay, in a quiet moment (or as it opens by itself, in the arcade): the module the strategy wants most of
 * those it could fit with Krail enough. Bought if the Krail is there; if
 * power is what stops it, the reactor core first; otherwise the pilot saves
 * for it. A random pilot buys whatever it can afford, at random. A pilot
 * told to want some of the yard's modules fits them first at a port, and
 * away from one keeps back the Krail the next of them costs.
 */
export function shop(w: World, s: Strategy, rngPick: () => number, modules: readonly string[] = []): void {
  if (w.phase !== 'bay' && !w.openBay()) return;
  // the arcade's bay shuts itself after one pick, and opens again when the Krail is there
  // the arcade: one pick, then Fit another while the Cyrite pays for one (a player who always says yes: the most menu time)
  for (let i = 0; i < (w.bk ? 6 : Math.max(1, w.refitsAffordable)); i++) {
    const ctx = w.bayCtx();
    const open = reachable(ctx);
    if (!open.length) break;
    let pick: string | null;
    // the yard's modules it was told to want come first, whenever one can be fitted
    // (a module that has no top mark in the Story is wanted up to the second only: past it, it competes with the rest)
    const wanted = modules.find((id) => blockOf(id, ctx) === null && (!w.bk || (w.levels[id] ?? 0) < 3));
    if (wanted) pick = wanted;
    else if (s.kind === 'random') {
      const now = open.filter((n) => blockOf(n.id, ctx) === null && !MODULE_BY_ID[n.id]);
      pick = now.length ? now[Math.floor(rngPick() * now.length)]!.id : null;
    } else {
      const best = open.map((n) => ({ id: n.id, v: want(w, s, n.id, modules) + rngPick() })).sort((a, b) => b.v - a.v)[0]!;
      const why = blockOf(best.id, ctx);
      pick = why === null ? best.id : null;
    }
    // a Mark's level is taken one of its ways: the pilot spreads them (sim/bay.ts wayFor)
    if (pick && pick.startsWith('mk_')) pick = wayFor(pick, ctx) ?? pick;
    // away from a port, keep back the Krail the next wanted yard module will cost, as a player saving for the yard would
    if (pick && !MODULE_BY_ID[pick] && !w.docked && w.purse - price(w, pick) < saveFor(w, modules)) break;
    if (!pick || w.install(pick)) break;
  }
  w.closeBay();
}

/** What the next level of a node takes from the purse. */
function price(w: World, id: string): number {
  return cost(id, (w.levels[id] ?? 0) + 1, !w.bk, w.levels);
}

/** The Krail to keep for the first wanted yard module that a port could fit (nothing once they are all in). */
function saveFor(w: World, modules: readonly string[]): number {
  const port = { ...w.bayCtx(), docked: true, krail: Infinity };
  const next = modules.find((id) => blockOf(id, port) === null);
  return next ? price(w, next) : 0;
}

/**
 * What a ram would do right now, at this speed, with a little margin: a
 * steady player knows a nudge from a ram, and does not fly into a hull the
 * prow will not break.
 */
function ramNow(w: World): number {
  const st = w.stats, s = w.ship;
  const f = Math.min(1, Math.hypot(s.vx, s.vz) / topSpeed(w.hull));
  return Math.max(BASE.ramDamage, st.ramDamage * (st.ramjet ? 0.5 + f : 0.5 + 0.5 * f)) * w.dmgMult * 0.9;
}

/** Reaction time to new fire: a shot is invisible to the pilot until it has existed this long. */
const REACT = 0.2;

/** What the pilot remembers between steps: when each shot was first seen, and the current plan. */
interface Memo { patrol?: 'stop' | 'run' | 'shoot'; out?: { heading: number; until: number }; seen: Map<number, number>; plan: { heading: number; thrust: number; until: number } | null; portWait?: number; chase?: boolean; linger?: { cyrite: number; secs: number }; visit?: boolean; dwell?: Map<string, number>; pin?: { x: number; z: number; at: number }; round?: { until: number; side: number } }

/** How near a port (units) the pilot minds what it is built of on its way out, and how long it keeps to the way it chose (seconds). */
const DOCK_NEAR = 80, DOCK_WAY = 0.25, DOCK_BACK = 1.5;
/**
 * Off the dock, round what it is built of. The look-ahead reads rock and hulls, not built things, and the next leg may lie behind the hub: the
 * pilot sat against Kessel's claim hall for quarter of an hour once Ma Saffi came straight after it (1 January 2027). Hard up against a part of
 * it there is no way round to be found, so it backs straight off first (a depot's arm at Ringhold, 2 January 2027).
 */
function offTheDock(w: World, want: number, memo: Memo): number {
  const p = w.bk?.port, s = w.ship;
  if (!p || Math.hypot(p.x - s.x, p.z - s.z) > DOCK_NEAR) return want;
  if (memo.out && w.time < memo.out.until) return memo.out.heading;
  const built = solidsOf(w, false), gx = s.x + Math.cos(want) * 140, gz = s.z - Math.sin(want) * 140;
  if (inSight(s.x, s.z, gx, gz, built)) return want;
  const way = planRoute(s.x, s.z, gx, gz, 4, built)?.filter((q) => inSight(s.x, s.z, q.x, q.z, built) && Math.hypot(q.x - s.x, q.z - s.z) > 1), next = way?.[way.length - 1];
  const from = next ? null : built.reduce((a, b) => (Math.hypot(b.x - s.x, b.z - s.z) - b.r < Math.hypot(a.x - s.x, a.z - s.z) - a.r ? b : a));
  memo.out = next ? { heading: Math.atan2(-(next.z - s.z), next.x - s.x), until: w.time + DOCK_WAY } : { heading: Math.atan2(-(s.z - from!.z), s.x - from!.x), until: w.time + DOCK_BACK };
  return memo.out.heading;
}

/** Seconds the visiting pilot stays in a hub system's point of interest, for its story to come to it: a look round, and longer while its job is still to ring. */
const DWELL = 75, LOOK = 30;
const seenIt = (w: World, memo: Memo, place: string): boolean => (memo.dwell?.get(place) ?? 0) >= (w.areaJobWaits ? DWELL : LOOK);

/** Seconds near a port without docking before the pilot gives it up for the sortie (a crowd at the clamps can hold it off for good). */
const PORT_PATIENCE = 60;

const PLAN_DT = 0.1, PLAN_STEPS = 12, PLAN_EVERY = 5;
const OFFSETS = [0, 0.4, -0.4, 0.8, -0.8, 1.25, -1.25, 1.7, -1.7, 2.3, -2.3, Math.PI];

interface Obstacle { x: number; z: number; vx: number; vz: number; r: number; /** live from, until (seconds ahead) */ from: number; to: number; }

/**
 * A short look ahead: try a dozen headings, with and without thrust, fly
 * each 1.2s forward against where everything will be, and score it by how
 * close it comes to something that hurts, plus how far it strays from what
 * the pilot wants. Returns the best, and the risk it still carries.
 */
function plan(w: World, goal: number, goalThrust: number, seen: Map<number, number>, close: boolean): { heading: number; thrust: number; risk: number } {
  const s = w.ship, hull = w.hull, st = w.stats, ram = ramNow(w);
  const obs: Obstacle[] = [];
  const near = (x: number, z: number, m: number) => Math.abs(x - s.x) < m && Math.abs(z - s.z) < m;
  for (const r of w.field.rocks) {
    if (close && st.ramSafe && r.size > 0) continue;
    if (near(r.x, r.z, 40)) obs.push({ x: r.x, z: r.z, vx: r.vx, vz: r.vz, r: r.r * 0.88, from: 0, to: 9 });
  }
  for (const b of w.field.bulwarks) if (near(b.x, b.z, 60)) obs.push({ x: b.x, z: b.z, vx: b.vx, vz: b.vz, r: b.r * 0.88, from: 0, to: 9 });
  for (const a of w.aliens) {
    if (close && st.ramSafe && a.hp < ram) continue;
    if (near(a.x, a.z, 40) && Math.abs(a.y + a.vy * 0.5) < 3.2) obs.push({ x: a.x, z: a.z, vx: a.vx, vz: a.vz, r: a.r, from: 0, to: 9 });
  }
  for (const sh of w.shots) {
    const first = seen.get(sh.id) ?? w.time;
    if (!seen.has(sh.id)) seen.set(sh.id, first);
    if (w.time - first < REACT || !near(sh.x, sh.z, 45)) continue;
    // only while it is down near the plane
    const vy = sh.vy, y = sh.y;
    let from = 0, to = 9;
    if (Math.abs(vy) > 0.01) { const t0 = (-2 - y) / vy, t1 = (2 - y) / vy; from = Math.max(0, Math.min(t0, t1)); to = Math.max(t0, t1); }
    else if (Math.abs(y) > 2) continue;
    obs.push({ x: sh.x, z: sh.z, vx: sh.vx, vz: sh.vz, r: sh.r, from, to });
  }
  for (const wb of w.webs) if (wb.r > 1 && near(wb.x, wb.z, 40)) obs.push({ x: wb.x, z: wb.z, vx: 0, vz: 0, r: wb.r * 0.92, from: 0, to: wb.life });
  for (const k of w.strikes) if (k.kind !== 'web' && near(k.x, k.z, 30)) obs.push({ x: k.x, z: k.z, vx: 0, vz: 0, r: k.r, from: k.t - 0.15, to: k.t + 0.1 });
  const boss = w.command.boss;
  if (boss && !boss.arriving && boss.cloak < 0.5) obs.push({ x: boss.x, z: boss.z, vx: boss.vx, vz: boss.vz, r: boss.r * 0.85, from: 0, to: 9 });
  // a telegraphed charge or strafe: the capital ship will come down that line when the telegraph runs out
  if (boss && boss.windT > 0 && (boss.attack === 'charge' || boss.attack === 'strafe')) {
    const sp = boss.attack === 'charge' ? 44 : 30, ang = boss.aimLock;
    obs.push({ x: boss.x, z: boss.z, vx: Math.cos(ang) * sp, vz: -Math.sin(ang) * sp, r: boss.r * 0.85 + 1, from: boss.windT, to: boss.windT + 1.3 });
  }
  // beams: the ray, while it burns (and a little before)
  const beams: Array<{ x: number; z: number; a: number; from: number; to: number }> = [];
  for (const a of w.aliens) if (a.beamT > 0 && Math.abs(a.y) < 3) beams.push({ x: a.x, z: a.z, a: a.beamAng, from: Math.max(0, a.beamT - 1.35 - 0.2), to: a.beamT });
  for (const bm of boss?.beams ?? []) if (bm.beamT > 0) beams.push({ x: bm.x, z: bm.z, a: bm.beamAng, from: Math.max(0, bm.beamT - 1.35 - 0.2), to: bm.beamT });

  const acc = thrustPerStep(hull) * 60, turn = turnPerStep(hull) * 60, drag = Math.pow(hull.drag, PLAN_DT * 60);
  let best = { heading: goal, thrust: goalThrust, risk: Infinity }, bestCost = Infinity;
  const candidates: Array<[number, number]> = [];
  for (const o of OFFSETS) for (const t of [1, 0]) candidates.push([s.heading + o, t]);
  for (const t of [1, 0]) candidates.push([goal, t]);
  for (const [hc, thr] of candidates) {
    let x = s.x, z = s.z, vx = s.vx, vz = s.vz, h = s.heading, risk = 0;
    for (let i = 1; i <= PLAN_STEPS; i++) {
      const t = i * PLAN_DT;
      h += clamp(angleDelta(h, hc), -turn * PLAN_DT, turn * PLAN_DT);
      if (thr) { vx += Math.cos(h) * acc * PLAN_DT * thr; vz -= Math.sin(h) * acc * PLAN_DT * thr; }
      vx *= drag; vz *= drag;
      x += vx * PLAN_DT; z += vz * PLAN_DT;
      const wgt = 1 - 0.55 * (t / (PLAN_STEPS * PLAN_DT));
      for (const o of obs) {
        if (t < o.from || t > o.to) continue;
        const c = Math.hypot(o.x + o.vx * t - x, o.z + o.vz * t - z) - o.r - SHIP_R;
        if (c < 0) risk += 60 * wgt;
        else if (c < 1.6) risk += (1.6 - c) * 8 * wgt;
      }
      for (const b of beams) {
        if (t < b.from || t > b.to) continue;
        const c = rayDist(x, z, b.x, b.z, b.a, 54) - 0.7 - SHIP_R;
        if (c < 0) risk += 60 * wgt;
        else if (c < 2) risk += (2 - c) * 6 * wgt;
      }
    }
    const stray = Math.abs(angleDelta(hc, goal)) * 2.5 + (thr !== (goalThrust > 0.5 ? 1 : 0) ? 0.8 : 0);
    const cost = risk + stray;
    if (cost < bestCost) { bestCost = cost; best = { heading: hc, thrust: thr, risk }; }
  }
  return best;
}

/** One step of flying: the goal, the look-ahead that keeps it safe, the trigger and the roll. */
function control(w: World, close: boolean, memo: Memo): InputFrame {
  const seen = memo.seen;
  const f = blank();
  const s = w.ship, st = w.stats;
  let ax = 0, az = 0;
  /** The pull of what it wants and the push of what hurts, summed into the goal direction. */
  const push = (dx: number, dz: number, k: number) => { ax += dx * k; az += dz * k; };
  const flee = push;

  // pulled toward krail and pickups
  for (const p of w.pickups) {
    const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz) || 1;
    if (d > 45) continue;
    const want = p.kind === 'crystal' ? 0.6 : p.kind === 'repair' ? (w.plates < st.maxPlates ? 4 : 0.3) : 2.5;
    push(dx / d, dz / d, want * (1 - d / 50));
  }
  // the Breakout: the course. Port when the hold is nearly full or the hull wants patching and there is
  // money for it; the Jump Gate when nothing else is wanted (a jump takes no fluid since 28 November 2026); drifting lane-ward meanwhile
  const bk = w.bk;
  // a taken job comes first: its mark, until it is settled
  const job = memo.chase && w.stage?.taken && !w.stage.result && w.encounter?.id === 'scene' ? w.encounter : null;
  // a person mines a while before the gate: until the hold has enough, or it has lingered long enough
  const linger = !!memo.linger && !!bk && w.cyrite < memo.linger.cyrite && w.runTime < memo.linger.secs;
  const need = !!bk && (linger || !!job);
  const pr = w.prices;
  // the purse is what the port and the bay can have; the tank is the jump's
  const over = bk ? w.cyrite : 0;
  const hungry = !!bk && w.supplies < 9 && over >= pr.supplies * 3;
  // Ned's yard paints the hull and the first Jump Gate waits for it (sim/postjump.ts): the pilot goes there first
  const paint = !!bk?.yard && paintAt(w);
  const nearPort = !!bk?.port && Math.hypot(bk.port.x - s.x, bk.port.z - s.z) < 120;
  if (nearPort && bk!.docks === 0) memo.portWait = (memo.portWait ?? 0) + STEP;
  // (a gate that waits for her to dock is not given up on: the pilot that sits a while in every place used its patience up beside Halden's fuel dock)
  const mustDock = w.hubNeed?.at === 'port';
  const goPort = !!bk && !!bk.port && !paint && bk.docks === 0 && (mustDock || ((memo.portWait ?? 0) < PORT_PATIENCE
    && (hungry || over >= 24 || (w.plates < st.maxPlates && w.supplies < PATCH_COST + 2 && over >= pr.plate))));
  // the job she took off a dock's board (sim/postings.ts): there first, as her course says
  const post = memo.chase && !job ? w.jobBoard.waiting(w) : null;
  const dest = bk ? (paint ? bk.yard : goPort ? bk.port : post ? { x: post.x, z: post.z, r: 30 } : !need ? bk.lane : null) : null;
  if (bk) {
    const wp = dest ?? bk.lane, dx = wp.x - s.x, dz = wp.z - s.z, d = Math.hypot(dx, dz) || 1;
    push(dx / d, dz / d, dest ? 3 : 0.5);
  }
  if (job) {
    const dx = job.x - s.x, dz = job.z - s.z, d = Math.hypot(dx, dz) || 1;
    push(dx / d, dz / d, d > job.r * 0.5 ? 5 : 0);
  }
  // objectives
  const e = w.encounter;
  // (in a hub, only the visiting pilot goes: the Story's course never leads to an event, so a person after the story flies past)
  if (e && !e.done && (e.id === 'distress' || e.id === 'derelict') && (!w.bk?.def.hub || memo.visit)) {
    const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || 1;
    push(dx / d, dz / d, d > e.r * 0.6 ? 2.5 : 0);
  }
  // weather pinned to a feature in the sky (a storm cell, a shroud): worth the diversion when the hull is whole, and the time inside is what pays
  if (e && !e.done && e.anchored && e.id !== 'anomaly' && w.plates >= st.maxPlates - 1) {
    const dx = e.x - s.x, dz = e.z - s.z, d = Math.hypot(dx, dz) || 1;
    push(dx / d, dz / d, d > e.r * 0.4 ? 2.5 : 0);
  }
  if (e && !e.done && e.id === 'anomaly' && !e.dormant) {
    const dx = s.x - e.x, dz = s.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d < 20) push(dx / d, dz / d, 6 * (1 - d / 20));
  }

  // a target at our range: hulls first, then rock
  const targets = w.targets();
  const prefer = close ? 6 : 30;
  let tgt: { x: number; z: number; y?: number; vx: number; vz: number } | null = targets.boss;
  let td = tgt ? Math.hypot(tgt.x - s.x, tgt.z - s.z) : Infinity;
  // (the run out of Cerro is a run: told to escape to the gate, it flies there flat out and turns on nobody)
  const running = !!bk?.chase;
  if (!running) for (const a of targets.ships) {
    // a ward (traffic, a visitor) is not shot at: the pilot has no quarrel with it
    if (w.aliens.some((x) => x.id === (a as { id?: number }).id && x.ward)) continue;
    const d = Math.hypot(a.x - s.x, a.z - s.z);
    if (d < td && d < (bk ? 32 : 55) && Math.abs(a.y ?? 0) < 12) { td = d; tgt = a; }
  }
  // no hull in reach: mine the field, nearest first, the rich before the rest
  // (the Breakout: only while there is mining to do; on the way to a berth it keeps going)
  let mining: (typeof w.field.rocks)[number] | null = null;
  if (!tgt && !(bk && dest) && !job) {
    let best = Infinity;
    for (const r of w.field.rocks) {
      const d = Math.hypot(r.x - s.x, r.z - s.z);
      const veined = r.kind === 'rich';
      const k = d * (veined ? (need ? 0.25 : 0.6) : r.kind === 'volatile' ? 2 : 1);
      if (k < best && d < 50) { best = k; td = d; tgt = r; mining = r; }
    }
  }
  const aimAt = tgt, aimD = td;
  const standoff = bk && mining ? mining.r + 6 : prefer;
  if (tgt) {
    const dx = tgt.x - s.x, dz = tgt.z - s.z, d = Math.hypot(dx, dz) || 1;
    push(dx / d, dz / d, d > standoff ? 0.8 : -0.8);
  }

  // pushed away from what hurts: rock and hulls by where they will be, not where they are
  let dodge = false;
  const avoid = (x: number, z: number, vx: number, vz: number, r: number, k: number, horizon: number) => {
    const rx = x - s.x, rz = z - s.z, d = Math.hypot(rx, rz) - r - SHIP_R;
    if (d > 40) return;
    const wx = vx - s.vx, wz = vz - s.vz, vv = wx * wx + wz * wz || 1;
    const t = clamp(-(rx * wx + rz * wz) / vv, 0, horizon);
    const cx = rx + wx * t, cz = rz + wz * t, miss = Math.hypot(cx, cz) - r - SHIP_R;
    if (miss > 2.5 && d > 3) return;
    const m = Math.hypot(cx, cz) || 1, urgency = (1 - t / horizon) * (miss < 0.5 ? 1.6 : 1);
    // sideways off the line of approach, and back from it when it is close
    flee(-cx / m, -cz / m, k * urgency);
    if (d < 4) flee(-rx / (d + r + SHIP_R), -rz / (d + r + SHIP_R), k * 0.8);
    if (t < 0.3 && miss < 0.6) dodge = true;
  };
  for (const r of w.field.rocks) {
    if (close && st.ramSafe && r.size === 2) continue;
    avoid(r.x, r.z, r.vx, r.vz, r.r * 0.88, 5, 1.1);
  }
  for (const b of w.field.bulwarks) {
    avoid(b.x, b.z, b.vx, b.vz, b.r * 0.88, 7, 1.4);
    const dx = s.x - b.x, dz = s.z - b.z, d = Math.hypot(dx, dz) - b.r;
    if (d < 6) flee(dx / (d + b.r), dz / (d + b.r), 6 * (1 - d / 6));
  }
  for (const sh of w.shots) {
    const first = seen.get(sh.id) ?? w.time;
    if (!seen.has(sh.id)) seen.set(sh.id, first);
    if (w.time - first < REACT) continue;
    // closest approach in the next 0.9s
    const rx = sh.x - s.x, rz = sh.z - s.z, vx = sh.vx - s.vx, vz = sh.vz - s.vz, vv = vx * vx + vz * vz || 1;
    const t = clamp(-(rx * vx + rz * vz) / vv, 0, 0.9);
    const cx = rx + vx * t, cz = rz + vz * t, miss = Math.hypot(cx, cz);
    if (miss < sh.r + SHIP_R + 1.8 && Math.abs(sh.y + sh.vy * t) < 2) {
      const m = miss || 1;
      flee(-cx / m, -cz / m, 5);
      if (t < 0.28 && miss < sh.r + SHIP_R + 0.4) dodge = true;
    }
  }
  const ram = ramNow(w);
  for (const a of w.aliens) {
    if (cloaked(a)) continue;
    // where it will be: height too, since divers come down onto the plane
    if (a.y + a.vy * 0.6 < 4 && !(close && st.ramSafe && a.hp < ram)) avoid(a.x, a.z, a.vx, a.vz, a.r, 4.5, 0.9);
    if (a.beamT > 0 && Math.abs(a.y) < 3) {
      const ang = a.beamAng, nx = -Math.sin(ang), nz = -Math.cos(ang);
      const side = Math.sign((s.x - a.x) * nx + (s.z - a.z) * nz) || 1;
      flee(nx * side, nz * side, beamLive(a) ? 5 : 3);
    }
  }
  const boss = w.command.boss;
  if (boss) {
    for (const bm of boss.beams) {
      if (bm.beamT <= 0) continue;
      const nx = -Math.sin(bm.beamAng), nz = -Math.cos(bm.beamAng);
      const side = Math.sign((s.x - bm.x) * nx + (s.z - bm.z) * nz) || 1;
      flee(nx * side, nz * side, 5);
    }
    avoid(boss.x, boss.z, boss.vx, boss.vz, boss.r * 0.85, 7, 1.2);
    const dx = s.x - boss.x, dz = s.z - boss.z, d = Math.hypot(dx, dz);
    if (d < 16) flee(dx / d, dz / d, 4);
  }
  for (const k of w.strikes) {
    const dx = s.x - k.x, dz = s.z - k.z, d = Math.hypot(dx, dz) || 1;
    if (d < k.r + 4) flee(dx / d, dz / d, 7);
  }
  for (const t of w.tele) {
    if (t.kind !== 'line') continue;
    const nx = -Math.sin(t.ang), nz = -Math.cos(t.ang);
    const off = (s.x - t.x) * nx + (s.z - t.z) * nz;
    if (Math.abs(off) < 5) flee(nx * Math.sign(off || 1), nz * Math.sign(off || 1), 4);
  }
  for (const wb of w.webs) {
    const dx = s.x - wb.x, dz = s.z - wb.z, d = Math.hypot(dx, dz) - wb.r;
    if (d < 6) flee(dx / (d + wb.r || 1), dz / (d + wb.r || 1), 7 * (1 - d / 6));
  }

  // the goal: nose on a target in reach, leading it; otherwise toward whatever pulls (krail, pickups, objectives)
  const speed = Math.hypot(s.vx, s.vz) / topSpeed(w.hull);
  let want = s.heading, thrust = 0;
  const berth = dest ? Math.hypot(dest.x - s.x, dest.z - s.z) : Infinity;
  if (dest && berth < 70) {
    // coming in to a berth: point at it and come in slowly, to stop inside the ring
    want = Math.atan2(-(dest.z - s.z), dest.x - s.x);
    thrust = berth > dest.r * 0.5 && speed < Math.min(0.3, berth / 160) ? 1 : 0;
  } else if (aimAt && aimD < st.laserSpeed * st.laserLife * 0.85) {
    const lead = aimD / st.laserSpeed;
    want = Math.atan2(-(aimAt.z + aimAt.vz * lead - s.z), aimAt.x + aimAt.vx * lead - s.x);
    // hold standoff: close in if far, coast if near
    thrust = aimD > standoff + 8 && speed < 0.5 ? 1 : speed < 0.12 ? 0.3 : 0;
  } else if (Math.hypot(ax, az) > 0.05) {
    want = Math.atan2(-az, ax);
    thrust = speed < (running ? 1 : 0.55) ? 1 : 0;
  }
  // the look-ahead keeps the goal safe, ten times a second
  if (!memo.plan || w.time >= memo.plan.until) {
    const p = plan(w, want, thrust, seen, close);
    memo.plan = p.risk > 0.5 ? { heading: p.heading, thrust: p.thrust, until: w.time + PLAN_EVERY / 60 } : null;
    if (p.risk > 30 && s.rollCooldown === 0) dodge = true;
  }
  if (memo.plan) { want = memo.plan.heading; thrust = memo.plan.thrust; }
  // a taken job flown as a person flies it: a race at full throttle; a drop past patrols through a gap in the sweep, braking at the drop
  const kind = job ? w.stage!.def.goal.kind : null;
  if (job && kind === 'race') thrust = 1;
  const v = Math.hypot(s.vx, s.vz) / topSpeed(w.hull);
  const run = w.stage?.run as unknown as { reads: number; maxReads: number; points: Array<{ x: number; z: number; on: boolean }> } | null | undefined;
  // (a survey's pull and core are there whatever event holds the sector, so it is flown from the stage itself)
  if (w.stage?.taken && !w.stage.result && w.stage.def.goal.kind === 'survey' && run) {
    // each reading inside its ring, held slow, never into the burning core; then out
    const g = w.stage!.def.goal, rings = g.rings ?? [250, 170, 100];
    const ring = rings[Math.min(run.reads, rings.length - 1)]!, core = rings[rings.length - 1]! * 0.6;
    const st0 = w.stage!, dx = st0.x - s.x, dz = st0.z - s.z, d = Math.hypot(dx, dz) || 1;
    // a patrol she is listening in on: just inside each ring, and into the next only while no sweep is coming round to her
    if (g.hush && run.reads < run.maxReads) {
      const at = ring * 0.95, out = rings[0]! * 0.94;
      const wait = run.reads > 0 && d > out - 14 && sweptIn(w, st0, Math.atan2(s.z - st0.z, s.x - st0.x), d, at, out, g.hold, 22) > 0.55;
      const to = wait ? out : at;
      want = d > to ? Math.atan2(-dz, dx) : Math.atan2(dz, -dx);
      thrust = Math.abs(d - to) > 9 ? (v < Math.min(0.9, Math.abs(d - to) / 40) ? 1 : 0) : 0;
      if (Math.abs(d - to) < 22 && v > 0.12) f.brk = true;
    } else if (run.reads < run.maxReads) {
      const at = Math.max(core + 12, ring * 0.75);
      want = d > at ? Math.atan2(-dz, dx) : Math.atan2(dz, -dx);
      thrust = Math.abs(d - at) > ring * 0.12 ? (v < 0.4 ? 1 : 0) : (d < at ? 0.6 : 0);
      if (d < ring && v > 0.25) f.brk = d > at;
    } else { want = Math.atan2(dz, -dx); thrust = 1; }
  }
  if (job && kind === 'recover' && run) {
    // each case: come alongside slowly
    const open = run.points.filter((p) => p.on).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
    if (open) {
      const dx = open.x - s.x, dz = open.z - s.z, d = Math.hypot(dx, dz) || 1;
      want = Math.atan2(-dz, dx);
      thrust = d > 14 ? (v < Math.min(0.6, d / 120) ? 1 : 0) : 0;
      if (d < 30 && v > 0.25) f.brk = true;
    }
  }
  // the favours (content/favours.ts). Past patrols with searchlights: engine off while one is on it, or about to be
  const favour = w.stage?.run ?? null;
  if (job && kind === 'slip' && favour) {
    const dx = job.x - s.x, dz = job.z - s.z, d = Math.hypot(dx, dz) || 1;
    const on = favour.lights(w).some((l) => Math.hypot(s.x + s.vx * 0.5 - l.x, s.z + s.vz * 0.5 - l.z) < l.r + 6 || Math.hypot(s.x - l.x, s.z - l.z) < l.r + 2);
    want = Math.atan2(-dz, dx);
    thrust = on ? 0 : d > 30 ? (v < Math.min(0.9, d / 120) ? 1 : 0) : 0;
  }
  // leading something that follows her: near it until it comes, then off to where it is wanted, no faster than it can keep up
  if (job && kind === 'lure' && favour) {
    const at = favour.at, to = favour.points[1]!, near = Math.hypot(at.x - s.x, at.z - s.z), go = favour.following && near < 105 ? to : at;
    const dx = go.x - s.x, dz = go.z - s.z, d = Math.hypot(dx, dz) || 1;
    want = Math.atan2(-dz, dx);
    thrust = go === at && d < 50 ? 0 : v < (go === to ? 0.6 : Math.min(0.9, d / 120)) ? 1 : 0;
    if (go === at && d < 50 && v > 0.15) f.brk = true;
  }
  // a story place (sim/places.ts): a person flies to it before the gate, sits still inside a hold's ring, or flies over a pickup
  // (what she is saving at Yard Nine is the story's own places, so the job sends it to them)
  const sp = (!job || kind === 'gather') && bk && !bk.chase && !paint ? w.courseStory : null;
  // (in a hub system's long flights, a rock in the way comes first: the look-ahead's plan stands)
  if (sp && !targets.boss && !targets.ships.some((a) => Math.hypot(a.x - s.x, a.z - s.z) < 60) && !(bk?.areas && memo.plan)) {
    const dx = sp.x - s.x, dz = sp.z - s.z, d = Math.hypot(dx, dz) || 1;
    const pickup = 'pickup' in sp.def.act, stop = pickup ? 0 : sp.def.r * 0.5;
    want = Math.atan2(-dz, dx);
    thrust = d > stop + 4 ? (v < Math.min(0.6, d / 160) ? 1 : 0) : 0;
    if (!pickup && d < sp.def.r + 30 && v > 0.08) f.brk = true;
  }
  // a relay to wake (sim/uplink.ts): fly into its ring and sit there while it charges, fighting what comes; a buried one's rock is shot away
  // (a hungry relay's starved core waits while she mines to feed it)
  // (a visiting pilot in a hub system sees its points of interest first, and wakes the relay on the way out)
  // (...and the dock before them all, where the system sends her first; on an odd seed it flies on past, and the dock's own boat comes after her)
  const touring = memo.visit && !!bk?.areas?.some((a) => !seenIt(w, memo, a.script)) && !(w.seed % 2 === 0 && w.hubNeed?.at === 'port' && !w.portShut);
  const rl = !job && bk && !bk.chase && !paint && !sp && !touring && w.uplinkBlock !== STARVED ? w.wakeRelay : null;
  if (rl && !targets.boss) {
    const dx = rl.x - s.x, dz = rl.z - s.z, d = Math.hypot(dx, dz) || 1;
    want = Math.atan2(-dz, dx);
    thrust = d > 24 ? (v < Math.min(0.6, d / 160) ? 1 : 0) : 0;
    if (d < 70 && v > 0.1) f.brk = true;
  }
  // a hub system's points of interest (content/hubs.ts): the visiting pilot goes to each in turn, nearest first, then on to the gate;
  // inside one, it sits still while the place's story comes to it
  // (and any pilot goes to the one the gate's next need names, as the guide does: Mirren's Pier at Yard Nine)
  const gateNeed = w.hubNeed;
  const needed = gateNeed?.at === 'area' && !job && !sp && !rl && !targets.boss && !bk?.chase ? bk?.areas?.find((a) => a.script === gateNeed.area) : undefined;
  const area = needed ?? (touring && !job && bk?.areas && !sp && !rl && !targets.boss
    ? bk.areas.filter((a) => !seenIt(w, memo, a.script)).sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0] : undefined);
  // ...and to its favour, while nothing has started it yet (the Kestrel's wreck, until she is in sight of it)
  const fav = gateNeed?.at === 'favour' && !job && !sp && !targets.boss && !bk?.chase && !memo.plan ? w.favourAt : null;
  if (fav) {
    const dx = fav.x - s.x, dz = fav.z - s.z, d = Math.hypot(dx, dz) || 1;
    want = Math.atan2(-dz, dx);
    thrust = d > 30 ? (v < Math.min(0.8, d / 160) ? 1 : 0) : 0;
  }
  if (post && !targets.boss && !bk?.chase && !memo.plan) {
    const dx = post.x - s.x, dz = post.z - s.z, d = Math.hypot(dx, dz) || 1;
    want = Math.atan2(-dz, dx);
    thrust = d > 30 ? (v < Math.min(0.95, d / 120) ? 1 : 0) : 0;
  }
  if (area && !post && !memo.plan) {
    const dx = area.x - s.x, dz = area.z - s.z, d = Math.hypot(dx, dz) || 1;
    if (d < area.r) (memo.dwell ??= new Map()).set(area.script, (memo.dwell.get(area.script) ?? 0) + 1 / 60);
    // half way in is inside: a place's job may sit on its centre (the Ring's Centre's burning core at Gaunt Watch), so it parks short
    const stop = area.r * 0.5;
    want = Math.atan2(-dz, dx);
    thrust = d > stop ? (v < Math.min(0.8, (d - stop) / 160 + 0.1) ? 1 : 0) : 0;
    if (d < stop + 40 && v > 0.1) f.brk = true;
  }
  // a hold at the site (a wreck's log, a drop): come in and sit still
  if (job && !['follow', 'sneak', 'survey', 'recover', 'race', 'slip', 'lure', 'gather'].includes(kind!) && ((w.stage!.def.goal.hold ?? 0) > 0 || w.stage!.run?.towing)) {
    const dx = job.x - s.x, dz = job.z - s.z, d = Math.hypot(dx, dz) || 1;
    if (d < job.r * 0.7) { thrust = 0; if (v > 0.25) f.brk = true; }
  }
  if (job && kind === 'sneak') {
    const dx = job.x - s.x, dz = job.z - s.z, d = Math.hypot(dx, dz) || 1;
    want = Math.atan2(-dz, dx);
    if (d < 6) { thrust = 0; f.brk = true; }
    else if (d > 200 && d < 250 && sweptIn(w, job, Math.atan2(s.z - job.z, s.x - job.x), d, 0, 0, 0, 32) > 0.6) { thrust = 0; f.brk = d < 240; }
    else thrust = d < 40 ? 0 : 1;
    if (d < 40 && Math.hypot(s.vx, s.vz) > topSpeed(w.hull) * 0.3) f.brk = true;
  }
  // a survey's burning core is left whatever else pulls (a place's centre, a relay, a fight): out past the pull once the readings are in
  if (w.stage?.taken && !w.stage.result && w.stage.def.goal.kind === 'survey' && run) {
    const g = w.stage.def.goal, rings = g.rings ?? [250, 170, 100], core = rings[rings.length - 1]! * 0.6;
    const dx = w.stage.x - s.x, dz = w.stage.z - s.z, d = Math.hypot(dx, dz) || 1;
    if (run.reads >= run.maxReads || d < core + 10) { want = Math.atan2(dz, -dx); thrust = 1; f.brk = false; }
  }
  // nose against the back of a dock: a person sees it and flies round, first one way, then the other
  if (goPort) {
    if (!memo.pin || Math.hypot(memo.pin.x - s.x, memo.pin.z - s.z) > 2) memo.pin = { x: s.x, z: s.z, at: w.time };
    else if (thrust > 0 && w.time - memo.pin.at > 2 && !(memo.round && w.time < memo.round.until)) memo.round = { until: w.time + 3, side: -(memo.round?.side ?? -1) };
    if (memo.round && w.time < memo.round.until) { want += memo.round.side * 1.8; thrust = 1; f.brk = false; }
  }
  if (!goPort) want = offTheDock(w, want, memo);
  // a patrol has told her to stop (sim/standoff.ts): the engine off, or full ahead, or the nose on the nearest of them
  const told = w.standoff?.live ? memo.patrol : undefined;
  if (told === 'stop') { thrust = 0; f.brk = v > 0.1; } else if (told === 'run') { thrust = 1; f.brk = false; }
  const mark = told === 'shoot' ? [...w.standoff!.hulls].sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0] : undefined;
  if (mark) want = Math.atan2(-(mark.z - s.z), mark.x - s.x);
  const off = angleDelta(s.heading, want);
  f.turn = clamp(-off * 4, -1, 1);
  f.thrust = Math.abs(off) < 1.3 ? thrust : Math.min(thrust, 0.3);
  if (dodge && s.rollCooldown === 0) f.roll = true;

  // fire: whatever is in front, within reach
  const reach = st.laserSpeed * st.laserLife;
  const inFront = (x: number, z: number, r: number, range: number) => {
    const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz);
    return d < range && Math.abs(angleDelta(s.heading, Math.atan2(-dz, dx))) < Math.max(0.06, st.laserLances > 1 ? 0.3 : 0.05) + r / Math.max(1, d);
  };
  // (never a ward in front: a wary swarm or a patrol turns only if shot, and the pilot has no quarrel with it, as above)
  const ward = (a: { id?: number }) => w.aliens.some((x) => x.id === a.id && x.ward);
  f.fire = targets.ships.some((a) => !ward(a as { id?: number }) && inFront(a.x, a.z, a.r, reach)) || (!!targets.boss && inFront(targets.boss.x, targets.boss.z, targets.boss.r, reach))
    || w.field.rocks.some((r) => inFront(r.x, r.z, r.r, bk ? 9 : reach * 0.7));
  if (mark && inFront(mark.x, mark.z, mark.r, reach)) f.fire = true;
  // a buried relay's rock: fire on it from the ring
  if (rl && w.uplinkBlock === 'Mine the Sentinel clear' && inFront(rl.x, rl.z, 10, reach)) f.fire = true;
  // the lasers mine: fire on the rock it is working once in reach
  if (bk && mining && inFront(mining.x, mining.z, mining.r, reach * 0.8)) f.fire = true;
  if (w.arms.bank < st.bankShot * 2 && !f.fire) f.fire = false;
  // torpedoes at hulls, or rock when the rack is full
  if (st.torpedoes && w.lock !== null) {
    const ship = targets.ships.some((a) => a.id === w.lock) || targets.boss?.id === w.lock;
    if (ship || w.arms.rack === st.torpRack) f.torpedo = true;
  }
  return f;
}

/** Fly one run to the end (or maxTime) and report it. */
export function fly(seed: number, strategy: Strategy, o: PilotOptions = {}): PilotResult {
  const w = new World(seed, { unlocked: o.unlocked ?? [], survival: o.survival, mode: o.breakout ? 'breakout' : 'arcade', space: o.space });
  return flyWorld(w, seed, strategy, o);
}

/** Fly a world already set up (a sortie of a journey) to the end, or maxTime. */
export function flyWorld(w: World, seed: number, strategy: Strategy, o: PilotOptions = {}): PilotResult {
  const g = flySteps(w, seed, strategy, o);
  for (;;) { const r = g.next(); if (r.done) return r.value; }
}

/** The pilot as a generator: it yields after every simulated step, so the frame bench (tools/framebench.ts) can draw and let the browser paint between steps. */
export function* flySteps(w: World, seed: number, strategy: Strategy, o: PilotOptions = {}): Generator<void, PilotResult, void> {
  const maxTime = o.maxTime ?? 900;
  let r = seed * 9301 + 49297;
  const rngPick = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  const close = strategy.kind === 'focus' && strategy.branch === 'close';
  const lostByMinute: number[] = [], gainedByMinute: number[] = [];
  const refitAt: Record<number, number> = {};
  const bossFights: PilotResult['bossFights'] = [];
  const answers: Answer[] = [];
  let fightStart = -1, fightFaction = '';
  let combat = 0, crowd = 0, peak = 0;
  let calmRun = 0, longestCalm = 0, contacts = 0, wasNear = false;
  let lastLost = 0, lastGained = 0;
  const lag = o.lag ?? 1;
  const queue: InputFrame[] = [];
  const memo: Memo = { seen: new Map(), plan: null, chase: o.chase, linger: o.linger, visit: o.visit, patrol: o.patrol ?? (['stop', 'run', 'shoot'] as const)[w.seed % 3] };
  const seen = memo.seen;
  let docks = 0;
  let nextShop = 0, fitted = 0;
  const bay = { earned: -1, offered: -1, opens: 0, picks: 0, wait: 0 };
  let owed = -1, waits = 0, waitSum = 0;
  const firstCapital = { at: -1, outcome: 'none' };
  let firstSpec = -1, overlap = 0;
  const lostAt: Array<{ plates: number; t: number }> = [];
  let hitSum = 0, hitN = 0;
  while (w.phase !== 'over' && w.runTime < maxTime) {
    // the arcade's bay opens by itself; the Story mode's pilot looks into it every couple of seconds, when it will open
    if (w.phase === 'bay') {
      if (!w.bk) {
        bay.opens++;
        if (bay.offered < 0) bay.offered = w.runTime;
        if (owed >= 0) { waitSum += w.runTime - owed; waits++; owed = -1; }
      }
      const before = w.refit;
      if (o.noShop) w.closeBay(); else shop(w, strategy, rngPick, o.modules);
      if (!w.bk) bay.picks += w.refit - before;
      continue;
    }
    if (!w.bk && w.krail >= ARCADE_PRICE) { if (bay.earned < 0) bay.earned = w.runTime; if (owed < 0) owed = w.runTime; }
    else if (owed >= 0 && !w.bk) owed = -1;
    if (w.phase === 'play' && w.bk && !o.noShop && w.runTime >= nextShop) { nextShop = w.runTime + 2; shop(w, strategy, rngPick, o.modules); }
    // the arcade: a player who knows B opens the bay in a quiet moment when a refit is paid for (PILOT_NO_B=1: only when it opens itself)
    if (!w.bk && B_KEY && !o.noShop && w.phase === 'play' && w.runTime >= nextShop && w.krail >= ARCADE_PRICE && w.pace.state === 'quiet' && w.command.state === 'idle' && w.alert() === 'clear') { nextShop = w.runTime + 4; w.openBay(); continue; }
    if (w.command.state === 'sighted' && !o.evade) w.provoke();
    if (w.phase === 'hail') { w.answerHail(!o.evade || !w.command.pending?.canEvade); continue; }
    if (w.phase === 'comms' || (w.phase === 'play' && w.call)) {
      const before = { krail: w.cyrite + w.fuel, chits: w.chits, heat: w.bk?.heat ?? 0, aliens: w.aliens.length, card: (w.comms ?? w.call)!.def.id };
      w.answer(o.answer?.(w) ?? pickAnswer(w, o.policy ?? 'bluff'));
      const last = w.run.cards[w.run.cards.length - 1]!;
      answers.push({
        card: before.card, choice: last.choice, won: last.won, krail: w.cyrite + w.fuel - before.krail, chits: 0,
        heat: (w.bk?.heat ?? 0) - before.heat, fight: w.aliens.length > before.aliens || w.bk?.blockade === 'called',
      });
      continue;
    }
    if (w.phase === 'dock') {
      if (w.bk && w.bk.docks > docks) { docks = w.bk.docks; o.onDock?.(w); }
      // the port: stock the galley for two jumps and patch, from the purse, then the bay
      const spare = (item: 'supplies' | 'plate') => w.cyrite >= w.prices[item];
      while (w.supplies < 12 && spare('supplies') && w.buy('supplies'));
      while (w.plates < w.stats.maxPlates && spare('plate') && w.buy('plate'));
      if (!o.noShop) shop(w, strategy, rngPick, o.modules);
      // on the way out, whoever waits here (content/berths.ts): heard, as a player taps through it, and that casts off
      const b = w.berthDue();
      if (b) w.berthSeen(b.id); else w.undock();
      continue;
    }
    // ...or they have come out to her, past the dock (World.stepBoat)
    if (w.phase === 'meet') { w.berthSeen(w.berthDue()!.id); continue; }
    // react a beat late, as a person does
    queue.push(control(w, close, memo));
    if (seen.size > 2000) for (const id of [...seen.keys()]) if (!w.shots.some((sh) => sh.id === id)) seen.delete(id);
    const input = queue.length > lag ? queue.shift()! : blank();
    w.step(STEP, input);
    const near = w.aliens.filter((a) => !cloaked(a) && !a.ward && ALIEN_TYPES[a.kind].fire !== 'none' && Math.hypot(a.x - w.ship.x, a.z - w.ship.z) < FIRE_RANGE * a.rgK).length;
    if (w.command.state === 'fight' || near > 0) combat += STEP;
    if (near >= 3) crowd += STEP;
    const hot = w.command.state === 'fight' || near > 0;
    if (hot) { calmRun = 0; if (!wasNear) contacts++; } else { calmRun += STEP; longestCalm = Math.max(longestCalm, calmRun); }
    wasNear = hot;
    peak = Math.max(peak, near);
    if (!w.bk && w.pace.state === 'wave' && live(w.encounter) && w.command.state !== 'idle') overlap += STEP;
    // a plate lost: when is the hull back at the count it had?
    while (lostAt.length && w.plates >= lostAt[lostAt.length - 1]!.plates) { hitSum += w.runTime - lostAt.pop()!.t; hitN++; }
    const evs = w.drain();
    o.watch?.(w, evs);
    yield;
    for (const ev of evs) {
      if (ev.type === 'shipHit') lostAt.push({ plates: ev.plates + 1, t: w.runTime });
      if ((ev.type === 'bossSighted' || ev.type === 'bossArrive') && firstCapital.at < 0) firstCapital.at = Math.round(w.runTime);
      if (firstCapital.at >= 0 && firstCapital.outcome === 'none') {
        if (ev.type === 'bossDestroyed') firstCapital.outcome = 'killed';
        else if (ev.type === 'bossLeft') firstCapital.outcome = 'escaped';
        else if (ev.type === 'bossJumped') firstCapital.outcome = 'avoided';
      }
      if (ev.type === 'fitted' && firstSpec < 0 && UPGRADE[ev.id]?.kind === 'spec') firstSpec = Math.round(w.runTime);
      if (ev.type === 'fitted' && [1, 5, 10, 15, 20].includes(++fitted)) refitAt[fitted] = Math.round(w.runTime);
      if (ev.type === 'bossArrive') { fightStart = w.runTime; fightFaction = ev.faction; }
      if (ev.type === 'bossDestroyed') { bossFights.push({ faction: ev.faction, outcome: 'killed', seconds: Math.round(w.runTime - fightStart), hpLeft: 0, refit: w.refit }); fightStart = -1; }
      if (ev.type === 'bossLeft') {
        const b = w.command.boss;
        bossFights.push({ faction: fightFaction, outcome: 'escaped', seconds: Math.round(w.runTime - fightStart), hpLeft: b ? b.hp / b.maxHp : 1, refit: w.refit });
        fightStart = -1;
      }
    }
    const m = Math.floor(w.runTime / 60);
    while (lostByMinute.length <= m) { lostByMinute.push(0); gainedByMinute.push(0); }
    lostByMinute[m]! += w.run.platesLost - lastLost;
    gainedByMinute[m]! += w.run.platesGained - lastGained;
    lastLost = w.run.platesLost;
    lastGained = w.run.platesGained;
  }
  if (firstCapital.at >= 0 && firstCapital.outcome === 'none') firstCapital.outcome = w.phase === 'over' ? 'died' : 'open';
  bay.wait = waits ? waitSum / waits : 0;
  if (fightStart >= 0) {
    const b = w.command.boss;
    bossFights.push({ faction: fightFaction, outcome: 'died', seconds: Math.round(w.runTime - fightStart), hpLeft: b ? b.hp / b.maxHp : 1, refit: w.refit });
  }
  if (w.phase !== 'over') {
    // ran out the clock: record it as the world would
    w.run.time = Math.round(w.runTime);
    w.run.score = w.score;
    w.run.build = { ...w.levels };
    w.run.cause = 'survived';
  }
  return { run: w.run, strategy: stratName(strategy), identity: identity(w.levels).title, lostByMinute, gainedByMinute, refitAt, bossFights, combat, crowd, peak, longestCalm, contacts, budget: budgets(w.levels), answers, bay, firstCapital, firstSpec, mended: w.run.platesMended, hitToPlate: hitN ? hitSum / hitN : -1, overlap };
}
