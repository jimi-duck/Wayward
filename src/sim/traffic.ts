import { t } from '../i18n';
import { Rng } from './rng';
import { ALIEN_TYPES, arm, leave, provoke, VARIANTS, type Alien } from './enemies';
import { ERRAND, HANDLING, HULL_NAMES } from '../content/traffic';
import { SHIP_R } from './tuning';
import { lockLifted } from './postjump';
import { BONDED_LEAVING } from './charter';
import type { World } from './world';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';

// ── the working traffic of the first system past Cerro ────────────────────
// Haulers, barges and liners going about the trade on routes that run across and
// along the course: believable lines, at their own speeds and distances. They are
// wards (sim/enemies.ts), nobody's enemy and never armed, and they keep clear of
// the Jump Gate, the dock and the depot rings. The director does not count them.
//
// Fire on one and it runs; the ones near it scatter. A second hit within a minute,
// or a kill, calls the dock's security: two Patrol fighters (three after a second
// kill), from the nearer dock and never closer than SECURITY_FROM, who hunt on the
// existing AI and give up after SECURITY_TTL. One dispatch a SECURITY_GAP; no more
// than SECURITY_MAX at once. Nothing else in the system answers.

/** Live traffic hulls kept in the sky. */
export const TRAFFIC_N = 9;
/** No traffic hull starts or spawns inside this of the ship (units). */
export const TRAFFIC_CLEAR = 140;
/** The security dispatch: never nearer than this, gives up after this many seconds, one per this many, at most this many alive. */
export const SECURITY_FROM = 130;
export const SECURITY_TO = 180;
const SECURITY_TTL = 70;
export const SECURITY_GAP = 45;
const SECURITY_MAX = 4;
/** The first system past Cerro is a busy yard: fire on a civilian there and Wanted goes to the top, with a bigger and faster response. */
export const FIRST_SECURITY_MAX = 7;
const FIRST_SECURITY_GAP = 25;
/** Seconds between the shot and the guns arriving. */
export const SECURITY_DELAY = 3.5;
/** A second hit inside this many seconds calls them. */
const STRIKE_WINDOW = 60;
/** Civilians who fire back: at most this many at once, for this many seconds, and the heat one hit on a civilian adds. */
export const GUNNERS_MAX = 3;
const GUN_TTL = 45;
export const HIT_HEAT = 0.5;
/** An opened lane: seconds between hulls through the gate, and how many beyond the system's own traffic. */
export const LANE_GAP = 28;
const LANE_EXTRA = 3;
/** A hub's gate, once open: the first local hull leaves this long after (s), the next ones this far apart, from this far back (units). */
const LEAVE_FIRST = 6;
const LEAVE_GAP = 7;
const LEAVE_BACK = 320;
/** Traffic within this of a shot hull scatters (units). */
const SCATTER_R = 170;

interface Route {
  id: string;
  /** Freight lines run convoys: two or three hulls in line astern. */
  convoy?: boolean;
  /** The line ends at a berth by the port: the hull brakes onto it and moors (`Traffic.berths`). */
  moor?: number;
  /** Runs to or from the port: it may end at the ring's edge (a ship docking) and starts there (one casting off). */
  port?: boolean;
  /** Points as [share of the way to the gate, units off the line (right positive)]. */
  pts: Array<[number, number]>;
  /** Loops forever instead of ending. */
  loop?: boolean;
  /** Hulls that fly it and the pace multiplier they fly it at. */
  ships: string[];
  pace: [number, number];
}

/** Each class's size against a standard freighter's: a courier is small and quick, a passenger liner long. */
export const SIZE: Record<string, number> = { barge: 0.78, liner: 1.18, courier: 0.6, prospector: 0.72, tramp: 1, tanker: 1.05, packet: 1.2 };

/** The lines of the system, in the course's own frame. None pass through the start, the gate, the dock or the depot. */
const ROUTES: Route[] = [
  // the long freight crossing the course ahead, mine to port and the yards to starboard
  { id: 'freight', convoy: true, pts: [[0.3, -1150], [0.4, 1150]], ships: ['hauler', 'liner', 'tramp', 'tanker'], pace: [0.9, 1.1] },
  // and back, further out
  { id: 'return', convoy: true, pts: [[0.5, 1500], [0.2, -1300]], ships: ['hauler', 'barge', 'tramp'], pace: [0.95, 1.15] },
  // the shuttle between the audit dock and the depot
  { id: 'shuttle', pts: [[0.64, 380], [0.7, 120], [0.77, -150], [0.8, -290], [0.7, 40], [0.64, 330]], loop: true, ships: ['barge', 'courier', 'prospector'], pace: [0.9, 1.1] },
  // out of the depot toward the gate, and away
  { id: 'outbound', pts: [[0.82, -230], [0.9, -120], [0.96, -240], [1.3, -300]], ships: ['hauler', 'liner', 'courier', 'packet'], pace: [0.9, 1.1] },
  // in from the gate to the depot
  { id: 'inbound', pts: [[1.12, 330], [0.92, 240], [0.8, -60], [0.76, -330]], ships: ['hauler', 'barge', 'tanker', 'courier'], pace: [0.9, 1.1] },
  // the miners' circuit round what is left of the seam
  { id: 'seam', pts: [[0.48, 480], [0.56, 640], [0.66, 520], [0.58, 380]], loop: true, ships: ['barge', 'prospector', 'prospector', 'hauler'], pace: [0.7, 0.85] },
  // far traffic: the passage, fast and distant
  { id: 'passage', convoy: true, pts: [[0.05, 1750], [0.55, 1550], [1.1, 1700]], ships: ['liner', 'hauler', 'packet', 'tanker'], pace: [1.1, 1.3] },
];


// ── every other system ────────────────────────────────────────────────────
// The sky past the first is busy in proportion to the kind of place it is: a port is a
// crowd, an empty crossing a few freighters, Thren and Voice space nobody at all. The lines
// are laid from the course, so a crossing never runs through the Jump Gate, and a port gets
// its own: ships coming in to dock, ships casting off, and a slow harbour loop about it.
// A Custody patrol drops by now and then to look you over (see `patrolStep`).

/** What a system's traffic is: how many hulls, whether patrols call, and the lines. */
export interface TrafficPlan { n: number; patrols: boolean; routes: Route[]; busy: boolean }

/** Hulls by the kind of place. */
const KIND_N: Record<string, number> = { port: 7, mining: 3, transit: 4, contested: 3, gate: 4, edge: 1 };
/** Who is about silences it: nobody trades in the Hollows, and a raid thins the lanes. */
const here_ = (d: { here?: string[]; thren?: number }): number => (d.here?.some((h) => h === 'voice' || h === 'thren') || (d.thren ?? 0) > 0.3 ? 0 : d.here?.includes('raid') ? 0.5 : 1);

/** A patrol drops by this long after arrival, then again after this many seconds. */
export const PATROL_FIRST: [number, number] = [75, 110];
const PATROL_GAP: [number, number] = [150, 220];
/** Per system, at most this many calls. */
export const PATROL_MAX = 3;
/** The patrol comes alongside to this far and keeps this long on the ship. */
const PATROL_STAND = 55;
export const PATROL_LOOK = 6;
/** The heat at which a patrol finds the ship flagged and turns on it. */
export const PATROL_FLAG = 0.6;

/** The plan for this world's system, or null where there is none (the opening, a scene's stage, a quiet hostile sky). */
export function trafficPlan(w: World): TrafficPlan | null {
  const b = w.bk;
  if (!b) return null;
  const d = b.def;
  if (d.first) return { n: TRAFFIC_N, patrols: false, routes: ROUTES, busy: true };
  if (d.home || (d.situation && !d.home)) return null;
  const n = Math.round((KIND_N[d.kind] ?? 0) * here_(d));
  if (n <= 0) return null;
  return { n, patrols: !d.safe && d.kind !== 'edge' && !d.hub?.quiet, routes: [], busy: false };
}

/** The Custody's relay post (docs/SITES.md): an unmanned beacon off the course that scans a flagged ship and routes a patrol to it. Jammed by slow flight alongside it. */
export interface RelayPost { x: number; z: number; lock: number; jam: number; jammedUntil: number; calledAt: number }
/** How far it scans (units), how near and how slow the ship must be to jam it, how long that takes (s) and holds (s), and the quiet between its calls (s). */
export const RELAY_R = 110;
export const RELAY_JAM_R = 28;
const RELAY_JAM_SPEED = 18;
const RELAY_JAM_T = 4;
export const RELAY_JAMMED = 120;
const RELAY_LOCK_T = 3;
const RELAY_GAP = 45;

/** The convoy's spacing (units astern of the hull ahead) and how wide the line staggers. */
const CONVOY_GAP = 34;
const CONVOY_STAGGER = 7;
/** Berths by a port: how far out from its hub, how long a hull stays moored (s). */
const BERTH_R = 40;
const MOOR_FOR: [number, number] = [30, 75];
/** Giving way: how far ahead a hull looks for the ship (s), how near a pass counts as too near (units beyond both hulls), how long it gives way. */
const YIELD_LOOK = 6;
const YIELD_MARGIN = 14;
const YIELD_T = 2.5;
/** A fight this near sends the trade out of the way, quicker. */
const CLEAR_R = 320;

interface Hull {
  al: Alien; route: Route; leg: number;
  /** It flies into the Jump Gate and jumps at the end of its route. */
  jump?: boolean;
  /** Its own cruise, from its class and its line's pace (units/s). */
  v: number;
  /** In a convoy: the hull it keeps station on, and its place in the line (1 is right astern). */
  lead?: Hull; slot: number;
  /** Moored at a berth, until this time. */
  moored?: number;
  /** Seconds left of giving way, and the side it gives way to (a point it heads for meanwhile). */
  yieldT: number; yx: number; yz: number;
  /** What it is about, before a fight sends it off (`ERRAND`). */
  errand: string;
  /** The name on its hull, and the side of the convoy's line it keeps. */
  name: string; side: number;
}
interface Patrol { al: Alien[]; phase: 'in' | 'look' | 'out'; since: number; side: number }

const now_ = (w: World): number => w.runTime;

/**
 * The first of a hub's locals out through the gate she opened (owner, 11 December 2026), a different one at each: they all said the same line
 * until 25 December 2026. Nothing human lives in the Hollows, so nobody speaks at Hollowforge. And at the Last Toll the Governor is on her way in
 * as it opens (sim/patience.ts), so nobody is cheerful over that.
 */
export const FIRST_THROUGH: Record<string, string> = {
  halden: '“First ship through this gate in twenty-five years. My mother was born on the other side of it. Thank you, Wayward.”',
  m_kessel: '“My dad had a berth booked through this gate, the week it shut. I’ve still got the ticket. Let’s see if they’ll honour it.”',
  b_kessler: '“Salvage barge, going through. I’ve only ever seen the wrecks that didn’t make it. Thank you, Wayward.”',
  d_lantern: '“Twenty-five years we’ve gone round this gate. My lot have come up on deck to watch. Nobody’s saying a word.”',
  y_nine: '“Yard barge, forty hands aboard, and not a Charter between us. Kellern can post our wages.”',
};

export class Traffic {
  private hulls: Hull[] = [];
  private security: Alien[] = [];
  /** Civilian hulls that have turned their guns on the ship. */
  private gunners: Alien[] = [];
  private until = new Map<Alien, number>();
  private pending: Array<{ at: number; n: number }> = [];
  private rng: Rng;
  private fx: number; private fz: number; private rx: number; private rz: number;
  private len: number; private x0: number; private z0: number;
  private respawn = 0;
  private strikes: number[] = [];
  private kills = 0;
  private nextDispatch = 0;
  private warnAt = -Infinity;
  private pick = 0;
  private routes: Route[];
  private n: number;
  private busy: boolean;
  private patrols: boolean;
  private patrol: Patrol | null = null;
  private patrolled = 0;
  private crews: Alien[] = [];
  private nextPatrol = Infinity;
  /** The relay post of a system that has patrols, or null. */
  relayPost: RelayPost | null = null;
  /** A woken relay opened the gate (sim/uplink.ts): hulls come through it now and then, and when the next is due. */
  private laneOpen = false;
  private nextArrival = Infinity;
  /** Hulls that have come through the opened gate. */
  arrived = 0;
  /** Hulls that have jumped out through the gate. */
  jumped = 0;
  /** Locals leaving through a hub's newly opened gate, when each is due (owner, 5 December 2026: the gate opens for everyone). */
  private leaving: number[] = [];
  /** The gate opened with her here: the first of them through says so. */
  private firstOut = false;
  /** The port's berths: where each lies, its bearing out from the hub, and the hull that has it (on its way in or moored). */
  berths: Array<{ x: number; z: number; a: number; by: Hull | null }> = [];
  /** Names in the sky now, so none repeats. */
  private names = new Set<string>();
  /** Hulls that have moored at the port, and cast off again. */
  moorings = 0;
  castOffs = 0;
  /** Times a hull has given way to her. */
  yields = 0;

  constructor(w: World, plan: TrafficPlan) {
    const b = w.bk!, h = w.ship.heading;
    this.fx = dcos(h); this.fz = -dsin(h); this.rx = dsin(h); this.rz = dcos(h);
    this.len = b.def.lane; this.x0 = w.ship.x; this.z0 = w.ship.z;
    this.rng = new Rng(0x7a1f ^ w.seed);
    this.n = plan.n; this.busy = plan.busy; this.patrols = plan.patrols;
    this.routes = plan.routes.length ? plan.routes : this.lay(w);
    // the port's berths, on the far side of its hub from the way she comes in: room to dock, and ships tied up at them
    if (this.routes.some((r) => r.moor !== undefined) && b.port) {
      const a0 = datan2(b.port.z - this.z0, b.port.x - this.x0);
      for (const da of [-0.95, 0, 0.95]) {
        const a = a0 + da;
        this.berths.push({ x: b.port.x + dcos(a) * BERTH_R, z: b.port.z + dsin(a) * BERTH_R, a, by: null });
      }
    }
    if (this.patrols) {
      this.nextPatrol = w.runTime + this.rng.range(PATROL_FIRST[0], PATROL_FIRST[1]);
      // off the line, a good way along: never in the flight path, never on the gate or the port
      const side = this.rng.next() < 0.5 ? -1 : 1, off = 380 + this.rng.range(0, 80);
      this.relayPost = { x: this.x0 + this.fx * this.len * 0.4 + this.rx * side * off, z: this.z0 + this.fz * this.len * 0.4 + this.rz * side * off, lock: 0, jam: 0, jammedUntil: 0, calledAt: -Infinity };
    }
    // a port has ships at it when she arrives: one or two tied up
    const tied = this.berths.length ? Math.min(this.n - 1, 1 + this.rng.int(2)) : 0;
    for (let i = 0; i < tied; i++) this.tieUp(w, this.berths[i * 2 % this.berths.length]!);
    while (this.hulls.length < this.n) { const before = this.hulls.length; this.launch(w, true); if (this.hulls.length === before) break; }
  }

  /** The lines of an ordinary system, from the course: crossings, the miners' circuit and, at a port, its own. */
  private lay(w: World): Route[] {
    const b = w.bk!, len = this.len;
    const rs: Route[] = [
      { id: 'freight', convoy: true, pts: [[0.25, -950], [0.45, 950]], ships: ['hauler', 'liner', 'tramp', 'tanker'], pace: [0.9, 1.1] },
      { id: 'return', convoy: true, pts: [[0.62, 1100], [0.34, -1000]], ships: ['hauler', 'barge', 'tramp', 'courier'], pace: [0.95, 1.15] },
      { id: 'passage', convoy: true, pts: [[0.05, 1750], [0.55, 1550], [1.1, 1700]], ships: ['liner', 'hauler', 'packet', 'tanker'], pace: [1.1, 1.3] },
    ];
    if (b.def.kind === 'mining') rs.push({ id: 'seam', pts: [[0.4, -450], [0.5, -650], [0.6, -480], [0.5, -300]], loop: true, ships: ['barge', 'prospector', 'prospector', 'hauler'], pace: [0.7, 0.85] });
    if (b.port) {
      const dx = b.port.x - this.x0, dz = b.port.z - this.z0;
      const pf = (dx * this.fx + dz * this.fz) / len, po = dx * this.rx + dz * this.rz;
      const rel = (a: number, c: number): [number, number] => [pf + a / len, po + c];
      const ring: Array<[number, number]> = [];
      for (let i = 0; i < 8; i++) { const th = (i / 8) * Math.PI * 2; ring.push(rel(dcos(th) * 170, dsin(th) * 170)); }
      rs.push(
        // ships coming in to a berth (the line is laid when one is free: `dockIn`); they moor, and later cast off
        { id: 'dock-in', port: true, moor: 0, pts: [], ships: ['hauler', 'barge', 'liner', 'tramp', 'courier', 'packet'], pace: [0.9, 1.05] },
        // the slow harbour round it
        { id: 'harbour', port: true, pts: ring, loop: true, ships: ['barge', 'courier', 'prospector'], pace: [0.55, 0.7] },
      );
    }
    // none runs through the Jump Gate, nor (but a port's own) through a dock
    const clear = (r: Route): boolean => {
      if (r.port) return true;
      for (let i = 0; i < r.pts.length - 1; i++) {
        for (let k = 0; k <= 12; k++) {
          const a = this.at(r.pts[i]!), c = this.at(r.pts[i + 1]!), u = k / 12;
          const x = a.x + (c.x - a.x) * u, z = a.z + (c.z - a.z) * u;
          if (this.rings(w).some((q) => dhypot(x - q.x, z - q.z) < q.r + 40)) return false;
        }
      }
      return true;
    };
    return rs.filter(clear);
  }

  /** A point of the world in the course frame. */
  frame(x: number, z: number): [number, number] {
    const dx = x - this.x0, dz = z - this.z0;
    return [(dx * this.fx + dz * this.fz) / this.len, dx * this.rx + dz * this.rz];
  }

  /** A line in to a berth: in from far off on its side of the port, round onto its bearing, and braking onto it. */
  private dockIn(w: World, berth: number, src: Route): Route {
    const P = w.bk!.port!, B = this.berths[berth]!;
    const at = (a: number, r: number): [number, number] => this.frame(P.x + dcos(B.a + a) * r, P.z + dsin(B.a + a) * r);
    return { ...src, moor: berth, pts: [at(0.55, 720), at(0.3, 260), at(0.08, 110), at(0, BERTH_R)] };
  }

  /** And out again: off the berth along its bearing, a slow turn, and away out of the system. */
  private castOff(w: World, berth: number): Route {
    const P = w.bk!.port!, B = this.berths[berth]!;
    const at = (a: number, r: number): [number, number] => this.frame(P.x + dcos(B.a + a) * r, P.z + dsin(B.a + a) * r);
    return { id: 'cast-off', port: true, pts: [at(0, BERTH_R), at(-0.12, 120), at(-0.4, 420), at(-0.55, 1300)], ships: [], pace: [1, 1] };
  }

  /** A hull tied up at a berth when the system is dealt. */
  private tieUp(w: World, B: { x: number; z: number; a: number; by: Hull | null }): void {
    const k = this.berths.indexOf(B), src = this.routes.find((r) => r.moor !== undefined)!;
    const route = this.dockIn(w, k, src);
    const h = this.spawn(w, src.ships[this.rng.int(src.ships.length)]!, B.x, B.z, w.bk!.port!.x, w.bk!.port!.z, route, route.pts.length - 1, 'moored', 1, undefined, undefined, true);
    // moored nose out, ready to leave
    h.al.face = datan2(-dsin(B.a), dcos(B.a));
    h.moored = w.runTime + this.rng.range(MOOR_FOR[0] * 0.3, MOOR_FOR[1]);
    B.by = h;
  }

  /** A point of the course frame in the world. */
  at(p: [number, number]): { x: number; z: number } {
    return { x: this.x0 + this.fx * this.len * p[0] + this.rx * p[1], z: this.z0 + this.fz * this.len * p[0] + this.rz * p[1] };
  }

  get count(): number { return this.hulls.length; }
  /** A hull of a Custody patrol that has not turned on the ship (it reads as Custody, not as a hostile). */
  isPatrol(al: Alien): boolean { return this.crews.includes(al) && !!(al.ward || al.fleeing); }
  get patrolCalls(): number { return this.patrolled; }
  get responders(): number { return this.security.length; }
  owns(al: Alien): boolean { return this.hulls.some((h) => h.al === al); }

  private rings(w: World): Array<{ x: number; z: number; r: number }> {
    const b = w.bk!;
    return [b.lane, ...(b.port ? [b.port] : []), ...(b.audit ? [b.audit] : [])].map((p) => ({ x: p.x, z: p.z, r: 60 }));
  }

  /**
   * The gate is open on a woken relay: the lane is live again, and the trade comes through it. A hull leaves the ring on the
   * system's side and flies down the course and off to one side, a first pair at once, then one every LANE_GAP while the sky
   * holds fewer than the system's own traffic and LANE_EXTRA more.
   */
  openLane(w: World): void {
    if (this.laneOpen) return;
    this.laneOpen = true;
    this.arrive(w, 1); this.arrive(w, -1);
    this.nextArrival = w.runTime + LANE_GAP;
    // (open as she arrives: she is back after a wreck, and the first one through has been)
    this.firstOut = w.runTime > 1;
    if (w.bk?.def.hub) this.leaving = [w.runTime + LEAVE_FIRST, w.runTime + LEAVE_FIRST + LEAVE_GAP, w.runTime + LEAVE_FIRST + LEAVE_GAP * 2];
  }

  /**
   * A hull flies into the Jump Gate from the system's side and jumps: `back` units short of the gate and `off` to one side, in.
   * The gates were locked after the Severance to all but ships with a Charter (owner, 5 December 2026; sim/charter.ts), so while the
   * gate is locked to her this is a Chartered government hull; once she opens it, the Bonded locals leave.
   */
  passGate(w: World, v: string, tag: string, back: number, off: number, pace: number): Alien {
    const G = w.bk!.lane, len = this.len, dx = G.x - this.x0, dz = G.z - this.z0;
    const gf = (dx * this.fx + dz * this.fz) / len, go = dx * this.rx + dz * this.rz;
    const p = (u: number, o: number): [number, number] => [gf - u / len, go + o];
    const route: Route = { id: 'jump', pts: [p(back, off), p(back * 0.4, off * 0.25), p(0, 0)], ships: [v], pace: [pace, pace] };
    const a = this.at(route.pts[0]!), g = this.at(route.pts[1]!);
    // its pace is on its own type's speed, as the story set it
    const h = this.spawn(w, v, a.x, a.z, g.x, g.z, route, 1, 'jump', pace, ALIEN_TYPES[VARIANTS[v]?.kind ?? 'freighter'].speed * pace * 0.9, tag);
    h.jump = true;
    return h.al;
  }

  private arrive(w: World, side: number): void {
    // the gate in the course's frame (it lies ahead along the start's heading, but read it rather than assume it)
    const G = w.bk!.lane, len = this.len, dx = G.x - this.x0, dz = G.z - this.z0;
    const gf = (dx * this.fx + dz * this.fz) / len, go = dx * this.rx + dz * this.rz;
    const p = (u: number, o: number): [number, number] => [gf - u / len, go + side * o];
    // a line of its own (not the system's, so the respawn never picks it): out of the ring, down the course, off to a side
    const route: Route = { id: 'through', pts: [p(70, 12), p(420, 160), p(900, 620), p(1300, 1400)], ships: ['hauler', 'liner', 'barge', 'tramp', 'tanker', 'courier'], pace: [1, 1.15] };
    const a = this.at(route.pts[0]!), g = this.at(route.pts[1]!);
    this.spawn(w, route.ships[this.rng.int(route.ships.length)]!, a.x, a.z, g.x, g.z, route, 1, 'through', this.rng.range(route.pace[0], route.pace[1]));
    this.arrived++;
  }

  /**
   * One hull of the trade, at (x, z) and heading for (gx, gz) on leg `leg` of its line: named, with its errand, flying like a ship
   * (mode `lane`) at its class's cruise times `pace` (or at `cruise`, if given). It is under way already, unless `still` (moored).
   */
  private spawn(w: World, v: string, x: number, z: number, gx: number, gz: number, route: Route, leg: number, errand: string, pace: number, cruise?: number, tag?: string, still = false): Hull {
    const al = w.spawnHostile(v, { x, y: this.rng.range(-1.5, 1.5), z }, null, true);
    al.canCloak = false; al.cloak = 0; al.mode = 'lane'; al.escort = false; al.ttl = 0;
    al.r *= SIZE[v] ?? 1;
    al.hp = al.maxHp = Math.max(4, Math.round(al.maxHp * 0.35));
    al.spK *= pace;
    const H = HANDLING[v] ?? HANDLING.other!;
    const speed = cruise ?? H.v * pace;
    al.lane = { v: speed, turn: H.turn, accel: H.accel };
    al.ax = gx; al.az = gz;
    al.face = datan2(-(gz - z), gx - x);
    const run = still ? 0 : speed;
    al.vx = dcos(al.face) * run; al.vz = -dsin(al.face) * run;
    // a name not in the sky now: from a random place in the list, the first free one
    const k0 = this.rng.int(HULL_NAMES.length);
    let name = HULL_NAMES[k0]!;
    for (let i = 0; i < HULL_NAMES.length; i++) { const c = HULL_NAMES[(k0 + i) % HULL_NAMES.length]!; if (!this.names.has(c)) { name = c; break; } }
    this.names.add(name);
    const label = t(VARIANTS[v]?.label ?? 'Hull');
    al.ward = { act: 'pass', temper: 'meek', hx: gx, hz: gz, ring: 0, warned: 0, tag: tag ?? t('{kind} · {name}', { kind: label, name }), errand: this.errandLine(w, errand) };
    const h: Hull = { al, route, leg, v: speed, slot: 0, yieldT: 0, yx: 0, yz: 0, errand, name, side: 1 };
    this.hulls.push(h);
    return h;
  }

  private errandLine(w: World, key: string): string {
    return t(ERRAND[key] ?? ERRAND.freight!, { port: w.bk?.port?.name ?? t('the port') });
  }

  /** Put a hull on a route: at a random stretch of it when the system is first dealt, else at its start. Freight lines run convoys. */
  private launch(w: World, deal: boolean): void {
    for (let tries = 0; tries < 8; tries++) {
      let route = this.routes[this.pick++ % this.routes.length]!;
      if (route.moor !== undefined) {
        // a berth must be free, and the hull comes in from far off
        const k = this.berths.findIndex((b) => !b.by);
        if (k < 0) continue;
        route = this.dockIn(w, k, route);
        deal = false;
      }
      const leg = deal ? this.rng.int(route.pts.length - 1) : 0;
      const a = this.at(route.pts[leg]!), b2 = this.at(route.pts[Math.min(route.pts.length - 1, leg + 1)]!);
      const k = deal ? this.rng.range(0.05, 0.95) : 0;
      const x = a.x + (b2.x - a.x) * k, z = a.z + (b2.z - a.z) * k;
      if (dhypot(x - w.ship.x, z - w.ship.z) < (deal ? TRAFFIC_CLEAR + 60 : 260)) continue;
      if (this.rings(w).some((r) => dhypot(x - r.x, z - r.z) < r.r)) continue;
      const v = route.ships[this.rng.int(route.ships.length)]!;
      const next = Math.min(route.pts.length - 1, leg + 1);
      const pace = this.rng.range(route.pace[0], route.pace[1]);
      const lead = this.spawn(w, v, x, z, b2.x, b2.z, route, next, route.moor !== undefined ? 'dock-in' : route.id, pace);
      if (route.moor !== undefined) this.berths[route.moor]!.by = lead;
      if (route.convoy) {
        // two or three in line astern, at the leader's pace, a little staggered
        const room = this.n - this.hulls.length, r = this.rng.next();
        const more = Math.min(room, r < 0.3 ? 2 : r < 0.65 ? 1 : 0);
        const ux = b2.x - a.x, uz = b2.z - a.z, ud = dhypot(ux, uz) || 1;
        for (let i = 1; i <= more; i++) {
          const fx = x - (ux / ud) * CONVOY_GAP * i - (uz / ud) * CONVOY_STAGGER * (i % 2 ? 1 : -1), fz = z - (uz / ud) * CONVOY_GAP * i + (ux / ud) * CONVOY_STAGGER * (i % 2 ? 1 : -1);
          if (dhypot(fx - w.ship.x, fz - w.ship.z) < TRAFFIC_CLEAR) break;
          const fv = route.ships[this.rng.int(route.ships.length)]!;
          const f = this.spawn(w, fv, fx, fz, b2.x, b2.z, route, next, route.id, pace, lead.v);
          // the convoy keeps the pace of its slowest, and turns no quicker
          f.lead = i === 1 ? lead : this.hulls[this.hulls.length - 2]!;
          f.slot = i; f.side = i % 2 ? 1 : -1;
          lead.v = Math.min(lead.v, (HANDLING[fv] ?? HANDLING.other!).v * pace);
          const lt = lead.al.lane!, ft = f.al.lane!;
          lt.turn = ft.turn = Math.min(lt.turn, ft.turn);
        }
      }
      return;
    }
  }

  step(w: World, dt: number): void {
    const s = w.ship;
    // the hulls fly their lines
    const fights = w.aliens.filter((a) => w.committed(a));
    for (const h of [...this.hulls]) {
      const al = h.al;
      if (!w.aliens.includes(al)) { this.drop(h); continue; }
      if (!al.ward) {
        // it ran (or turned): not traffic any more; the sky's own rules cull it
        if (al.fleeing && dhypot(al.x - s.x, al.z - s.z) > 400) w.aliens.splice(w.aliens.indexOf(al), 1);
        continue;
      }
      if (!this.fly(w, h, fights, dt)) { w.aliens.splice(w.aliens.indexOf(al), 1); this.drop(h); }
    }
    for (const h of this.hulls) if (!w.aliens.includes(h.al) || !h.al.ward) { this.names.delete(h.name); for (const b of this.berths) if (b.by === h) b.by = null; }
    this.hulls = this.hulls.filter((h) => w.aliens.includes(h.al) && h.al.ward);
    this.security = this.security.filter((a) => w.aliens.includes(a));
    for (const a of this.security) if (now_(w) > (this.until.get(a) ?? Infinity) && !a.fleeing) leave(a);
    this.gunners = this.gunners.filter((a) => w.aliens.includes(a));
    for (const a of this.gunners) if (now_(w) > (this.until.get(a) ?? Infinity) && !a.fleeing) { a.gun = false; leave(a); }
    // keep the sky busy
    if ((this.respawn -= dt) <= 0) {
      this.respawn = 5;
      if (this.hulls.length < this.n) this.launch(w, false);
    }
    // a hub's locals leave through the gate she opened
    while (this.leaving.length && w.runTime >= this.leaving[0]!) {
      const k = 3 - this.leaving.length;
      this.leaving.shift();
      this.passGate(w, (['hauler', 'barge', 'liner'] as const)[k % 3]!, k === 1 ? BONDED_LEAVING.barge : BONDED_LEAVING.hauler, LEAVE_BACK + k * 60, (k % 2 ? -1 : 1) * (160 + k * 40), 1.6);
      // the first through in twenty-five years says so, once (docs/LORE.md: the world answers when a Sentinel wakes)
      const line = FIRST_THROUGH[w.bk?.def.hub?.stop ?? ''];
      if (k === 0 && line && this.firstOut) w.radioLines('traffic_first_through', 'Hauler · leaving', 'frontier', [line], 2);
    }
    // the lane, once a relay has opened it
    if (this.laneOpen && w.runTime >= this.nextArrival) {
      this.nextArrival = w.runTime + LANE_GAP;
      if (this.hulls.length < this.n + LANE_EXTRA) this.arrive(w, this.rng.next() < 0.5 ? -1 : 1);
    }
    // a patrol, now and then
    if (this.patrols) { this.relayStep(w, dt); this.patrolStep(w); }
    // the dock's security, when called
    const now = w.runTime;
    this.strikes = this.strikes.filter((t) => now - t < STRIKE_WINDOW);
    for (const p of [...this.pending]) {
      if (now < p.at) continue;
      this.pending.splice(this.pending.indexOf(p), 1);
      this.send(w, p.n);
    }
  }

  /** The relay post: a flagged ship in its reach for a few seconds calls the patrol now; slow flight alongside jams it for two minutes. */
  private relayStep(w: World, dt: number): void {
    const r = this.relayPost;
    if (!r || !w.alive) return;
    const s = w.ship, now = w.runTime, b = w.bk!;
    if (now < r.jammedUntil) return;
    const d = dhypot(s.x - r.x, s.z - r.z), speed = dhypot(s.vx, s.vz);
    // jamming: close and slow
    if (d < RELAY_JAM_R && speed < RELAY_JAM_SPEED) r.jam += dt; else r.jam = Math.max(0, r.jam - dt);
    if (r.jam >= RELAY_JAM_T) {
      r.jam = 0; r.lock = 0; r.jammedUntil = now + RELAY_JAMMED;
      b.heat = Math.min(1, b.heat + 0.03);
      w.events.push({ type: 'ping', id: `relay_jam_${this.patrolled}`, from: t('Custody lookout'), caller: 'custody', text: t('“Lookout offline. Signal lost.”'), moment: 'calm', system: w.sortie.name });
      return;
    }
    // scanning: a flagged hull in reach
    if (d < RELAY_R && b.heat >= PATROL_FLAG) r.lock += dt; else r.lock = Math.max(0, r.lock - dt);
    if (r.lock >= RELAY_LOCK_T && now - r.calledAt > RELAY_GAP) {
      r.lock = 0; r.calledAt = now;
      if (!this.patrol) { this.nextPatrol = now; this.patrolled = Math.min(this.patrolled, PATROL_MAX - 1); }
      w.events.push({ type: 'ping', id: `relay_call_${Math.floor(now)}`, from: t('Custody lookout'), caller: 'custody', text: t('“Wanted ship in range. Patrol’s on its way.”'), moment: 'calm', system: w.sortie.name });
    }
  }

  /** A Custody patrol comes alongside, looks the ship over and goes. A flagged ship (Wanted high) gets more than a look. */
  private patrolStep(w: World): void {
    const s = w.ship, b = w.bk!, now = w.runTime;
    this.crews = this.crews.filter((a) => w.aliens.includes(a));
    const p = this.patrol;
    if (!p) {
      if (now < this.nextPatrol || this.patrolled >= PATROL_MAX || !w.alive) return;
      // never while there is a fight, a dock, a gate or a scene to mind
      if (w.aliens.some((a) => w.committed(a)) || w.inDanger() || w.stage) return;
      if (this.rings(w).some((r) => dhypot(s.x - r.x, s.z - r.z) < 220)) return;
      this.send2(w);
      return;
    }
    p.al = p.al.filter((a) => w.aliens.includes(a));
    // shot at, or one of them has turned: it is a fight now
    if (!p.al.length) { this.patrol = null; return; }
    if (p.al.some((a) => !a.ward)) { this.turn(w, p.al); return; }
    if (w.aliens.some((a) => w.committed(a) && dhypot(a.x - s.x, a.z - s.z) < 500) || w.inDanger()) { this.part(w, p.al); return; }
    const fx = dcos(s.heading), fz = -dsin(s.heading), rx = dsin(s.heading), rz = dcos(s.heading);
    let near = 0;
    p.al.forEach((a, i) => {
      const k = PATROL_STAND * (1 + 0.7 * i), back = 14 * i;
      const x = s.x + s.vx * 1.2 + rx * p.side * k - fx * back, z = s.z + s.vz * 1.2 + rz * p.side * k - fz * back;
      a.mode = 'drift'; a.ax = x; a.az = z;
      if (a.ward) { a.ward.hx = x; a.ward.hz = z; }
      if (dhypot(a.x - s.x, a.z - s.z) < PATROL_STAND * 2.2) near++;
    });
    if (p.phase === 'in' && near === p.al.length) {
      p.phase = 'look'; p.since = now;
      w.events.push({ type: 'ping', id: `patrol_${this.patrolled}`, from: t('Custody patrol'), caller: 'custody', text: t('“Routine check. Hold your course.”'), moment: 'calm', system: w.sortie.name });
    } else if (p.phase === 'look' && now - p.since >= PATROL_LOOK) {
      if (b.heat >= PATROL_FLAG) {
        w.events.push({ type: 'ping', id: `patrol_flag_${this.patrolled}`, from: t('Custody patrol'), caller: 'custody', text: t('“You’re wanted. Stand down.”'), moment: 'calm', system: w.sortie.name });
        this.turn(w, p.al);
      } else this.part(w, p.al);
    }
  }

  private send2(w: World): void {
    const s = w.ship, b = w.bk!;
    const side = this.patrolled % 2 ? -1 : 1;
    const fx = dcos(s.heading), fz = -dsin(s.heading), rx = dsin(s.heading), rz = dcos(s.heading);
    const al: Alien[] = [];
    for (let i = 0; i < 2; i++) {
      const x = s.x + rx * side * (300 + 24 * i) - fx * (170 + 20 * i), z = s.z + rz * side * (300 + 24 * i) - fz * (170 + 20 * i);
      const a = w.spawnHostile('picket', { x, y: this.rng.range(-1, 1), z }, null, true);
      a.canCloak = false; a.cloak = 0; a.escort = false; a.ttl = 0; a.mode = 'drift';
      a.spK *= 1.9;
      a.ax = s.x; a.az = s.z;
      a.face = datan2(-(s.z - z), s.x - x);
      a.ward = { act: 'pass', temper: 'wary', hx: s.x, hz: s.z, ring: 0, warned: 0, tag: 'Custody patrol' };
      al.push(a);
    }
    this.crews.push(...al);
    this.patrol = { al, phase: 'in', since: w.runTime, side };
    this.patrolled++;
    void b;
  }

  /** Looked over and let go: they peel away. */
  private part(w: World, al: Alien[]): void {
    for (const a of al) { delete a.ward; leave(a); }
    this.patrol = null;
    this.nextPatrol = w.runTime + this.rng.range(PATROL_GAP[0], PATROL_GAP[1]);
  }

  /** They turn on the ship, and give up after the dock's security time. */
  private turn(w: World, al: Alien[]): void {
    for (const a of al) {
      if (a.ward) provoke(a, w.events);
      this.security.push(a);
      this.until.set(a, w.runTime + SECURITY_TTL);
    }
    this.patrol = null;
    this.nextPatrol = w.runTime + this.rng.range(PATROL_GAP[0], PATROL_GAP[1]);
  }

  private drop(h: Hull): void {
    const i = this.hulls.indexOf(h);
    if (i >= 0) this.hulls.splice(i, 1);
    for (const b of this.berths) if (b.by === h) b.by = null;
    this.names.delete(h.name);
  }

  /**
   * One hull's step on its line; false when it has flown off the end (or jumped). It flies like a ship: at its cruise through
   * its waypoints, turning onto the next before it reaches this one, so a corner is an arc; braking onto a berth and moored
   * there a while; in a convoy, on station astern of the hull ahead. It keeps the rules of the road: a ship about to pass too
   * close gets right of way (the hull eases off and turns away, its lights flashing), and a fight close by sends it off quicker.
   */
  private fly(w: World, h: Hull, fights: Alien[], dt: number): boolean {
    const al = h.al, L = al.lane!, now = w.runTime, ward = al.ward!;
    const sp = dhypot(al.vx, al.vz);
    // moored: still, nose out, until it is time to go
    if (h.moored !== undefined) {
      const B = this.berths.find((b) => b.by === h);
      L.v = 0;
      if (B) { al.ax = B.x + dcos(B.a) * 30; al.az = B.z + dsin(B.a) * 30; }
      if (B && now < h.moored) return true;
      // cast off: out along the berth's bearing, slowly at first
      if (B) { h.route = this.castOff(w, this.berths.indexOf(B)); B.by = null; }
      else h.route = { id: 'cast-off', pts: [this.frame(al.x, al.z), this.frame(al.x + (al.x - this.x0), al.z + (al.z - this.z0))], ships: [], pace: [1, 1] };
      h.leg = 1; h.moored = undefined; h.errand = 'cast-off';
      this.castOffs++;
    }
    // in a convoy: on station astern of the hull ahead while it flies its line; else the hull takes the line on itself
    let lead = h.lead;
    if (lead && (!this.hulls.includes(lead) || !lead.al.ward || lead.moored !== undefined)) h.lead = lead = undefined;
    let gx: number, gz: number, want = h.v;
    if (lead) {
      const la = lead.al, lv = dhypot(la.vx, la.vz) || 1;
      const lx = la.vx / lv, lz = la.vz / lv;
      const px = la.x - lx * CONVOY_GAP - lz * h.side * CONVOY_STAGGER, pz = la.z - lz * CONVOY_GAP + lx * h.side * CONVOY_STAGGER;
      // behind its station it closes up, ahead of it it eases off
      const behind = (px - al.x) * lx + (pz - al.z) * lz;
      gx = px + lx * 40; gz = pz + lz * 40;
      want = Math.max(0, lv + Math.max(-4, Math.min(4, behind * 0.3)));
      h.route = lead.route; h.leg = lead.leg;
    } else {
      let g = this.at(h.route.pts[h.leg]!);
      const last = h.leg >= h.route.pts.length - 1;
      const d = dhypot(g.x - al.x, g.z - al.z);
      // a corner is an arc: onto the next leg once inside its turning circle
      const round = Math.max(30, (sp / Math.max(0.05, L.turn)) * 1.1);
      if (!last && d < round) { h.leg++; g = this.at(h.route.pts[h.leg]!); }
      else if (last && h.route.moor !== undefined) {
        // braking onto the berth, then tied up
        want = Math.min(h.v, Math.max(0.8, Math.sqrt(2 * L.accel * 1.6 * Math.max(0, d - 2)) * 0.8));
        if (d < 6 && sp < 2.5) {
          h.moored = now + this.rng.range(MOOR_FOR[0], MOOR_FOR[1]); h.errand = 'moored';
          this.moorings++;
        }
      } else if (last && d < 30) {
        if (h.route.loop) { h.leg = 0; g = this.at(h.route.pts[0]!); }
        else {
          if (h.jump) { w.events.push({ type: 'hullJumped', x: al.x, z: al.z }); this.jumped++; }
          return false;
        }
      }
      gx = g.x; gz = g.z;
    }
    // a fight close by: out of the way, and quicker
    let near: Alien | null = null, nd = CLEAR_R;
    for (const f of fights) { const d = dhypot(f.x - al.x, f.z - al.z); if (d < nd) { nd = d; near = f; } }
    if (near && h.moored === undefined) {
      const ax = al.x - near.x, az = al.z - near.z, ad = dhypot(ax, az) || 1;
      gx = al.x + (gx - al.x) * 0.3 + (ax / ad) * 160; gz = al.z + (gz - al.z) * 0.3 + (az / ad) * 160;
      want = Math.max(want, h.v) * 1.4;
    }
    const line = this.errandLine(w, near ? 'clear' : h.errand);
    if (ward.errand !== line) ward.errand = line;
    // the rules of the road: a ship about to pass too close has right of way (not over the last of a berth's approach: it is braking)
    const berthing = h.route.moor !== undefined && h.leg >= h.route.pts.length - 1;
    if (w.alive && !berthing && h.moored === undefined) this.giveWay(h, w.ship);
    if (h.yieldT > 0) {
      h.yieldT -= dt;
      gx = h.yx; gz = h.yz;
      want *= 0.45;
    }
    al.mode = 'lane'; al.ax = gx; al.az = gz; ward.hx = gx; ward.hz = gz;
    L.v = want;
    return true;
  }

  /** Look ahead along both courses: if the ship will pass too close, ease off and turn away from where she will be. */
  private giveWay(h: Hull, s: { x: number; z: number; vx: number; vz: number }): void {
    const al = h.al;
    const px = al.x - s.x, pz = al.z - s.z;
    if (dhypot(px, pz) > 200) return;
    const rvx = al.vx - s.vx, rvz = al.vz - s.vz, rv2 = rvx * rvx + rvz * rvz;
    if (rv2 < 1) return;
    const tc = -(px * rvx + pz * rvz) / rv2;
    if (tc <= 0 || tc > YIELD_LOOK) return;
    const mx = px + rvx * tc, mz = pz + rvz * tc, miss = dhypot(mx, mz);
    if (miss > al.r + SHIP_R + YIELD_MARGIN) return;
    if (h.yieldT <= 0) { al.signal = 1.6; this.yields++; }
    h.yieldT = YIELD_T;
    // away from her line: along the miss (or, dead ahead, to its own right, as at sea)
    const sp = dhypot(al.vx, al.vz) || 1;
    let ox = mx, oz = mz, om = miss;
    if (om < 2) { ox = -al.vz / sp; oz = al.vx / sp; om = 1; }
    h.yx = al.x + (al.vx / sp) * 30 + (ox / om) * 60;
    h.yz = al.z + (al.vz / sp) * 30 + (oz / om) * 60;
  }

  /** The ship has hit a hull of the traffic (`dies`: it will not survive it). */
  hit(w: World, al: Alien, dies: boolean): void {
    if (this.patrol?.al.includes(al)) { this.turn(w, this.patrol.al); return; }
    const h = this.hulls.find((x) => x.al === al);
    if (!h) return;
    const now = w.runTime;
    // it fights back, and so do the hulls close by (a few); the rest of the lane scatters
    let guns = this.gunners.filter((g) => w.aliens.includes(g)).length;
    const near = this.hulls.filter((o) => o.al.ward && !o.al.fleeing && (o.al === al || dhypot(o.al.x - al.x, o.al.z - al.z) < SCATTER_R))
      .sort((p, q) => (p.al === al ? -1 : q.al === al ? 1 : 0) || dhypot(p.al.x - al.x, p.al.z - al.z) - dhypot(q.al.x - al.x, q.al.z - al.z));
    for (const o of near) {
      if (guns < GUNNERS_MAX && !(dies && o.al === al)) { arm(o.al, w.events); this.gunners.push(o.al); this.until.set(o.al, now + GUN_TTL); guns++; }
      else { leave(o.al); delete o.al.ward; if (o.al !== al) o.al.bystander = true; }
    }
    this.strikes.push(now);
    if (dies) this.kills++;
    const busy = this.busy;
    // firing on a civilian is a crime that carries: the heat jumps, a kill sends it to the top, and the chase comes sooner
    if (w.bk) {
      w.bk.heat = busy || dies ? 1 : Math.min(1, Math.max(w.bk.heat, 0.2) + HIT_HEAT);
      w.bk.nextPursuit = Math.min(w.bk.nextPursuit, now + (busy || dies ? 8 : 14));
    }
    const alarm = busy || dies || this.strikes.length >= 2;
    if (!alarm) {
      if (now - this.warnAt > 12) {
        this.warnAt = now;
        w.events.push({ type: 'ping', id: `traffic_warn_${Math.floor(now)}`, from: t('Dock control'), caller: 'custody', text: t('“Cease fire! That ship’s armed and shooting back, and we’ve got your number.”'), moment: 'calm', system: w.sortie.name });
      }
      return;
    }
    if (now < this.nextDispatch) return;
    this.nextDispatch = now + (busy ? FIRST_SECURITY_GAP : SECURITY_GAP);
    const n = Math.min(busy ? (this.kills >= 1 ? 5 : 4) : this.kills >= 2 ? 3 : 2, (busy ? FIRST_SECURITY_MAX : SECURITY_MAX) - this.security.length);
    if (n <= 0) return;
    this.pending.push({ at: now + SECURITY_DELAY, n });
    w.events.push({ type: 'ping', id: `traffic_call_${Math.floor(now)}`, from: t('Dock security'), caller: 'custody', text: t('“You’re shooting at civilians! Patrol’s on its way. Stand down.”'), moment: 'calm', system: w.sortie.name });
  }

  /** The guards leave the nearer dock, and are held out of the ship's reach to start. */
  private send(w: World, n: number): void {
    const s = w.ship, b = w.bk!;
    const docks = [...(b.port ? [b.port] : []), ...(b.audit && !lockLifted(w.flags) ? [b.audit] : [])];
    const dock = docks.sort((p, q) => dhypot(p.x - s.x, p.z - s.z) - dhypot(q.x - s.x, q.z - s.z))[0] ?? b.lane;
    let dx = dock.x - s.x, dz = dock.z - s.z;
    let d = dhypot(dx, dz) || 1;
    // they come out of the dock's side of the sky, inside the sky's reach (the cull) and outside SECURITY_FROM
    dx /= d; dz /= d; d = Math.min(SECURITY_TO, Math.max(SECURITY_FROM, d));
    for (let i = 0; i < n; i++) {
      const k = (i - (n - 1) / 2) * 12;
      const x = s.x + dx * d - dz * k, z = s.z + dz * d + dx * k;
      const al = w.spawnHostile('picket', { x, y: this.rng.range(0, 3), z }, null, true);
      al.mode = 'approach'; al.approach = 'direct'; al.modeT = 10;
      this.security.push(al);
      this.until.set(al, w.runTime + SECURITY_TTL);
    }
    w.events.push({ type: 'squad', label: 'Dock security' });
  }
}
