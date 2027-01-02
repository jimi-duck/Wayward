import { ROAD_POSTINGS, EXPANSE_POSTINGS, ON_BOARD, type Posting } from '../content/postings';
import { spotAt } from '../content/hubs';
import { bounty } from './mission';
import { Rng } from './rng';
import { jobRate } from './stage';
import type { World } from './world';
import { dcos, dhypot, dsin } from '../core/dmath';

// ── job postings ──────────────────────────────────────────────────────────
// The rules of the board at the dock (content/postings.ts has the notes on it,
// ui/port.ts draws it). She reads it docked, with the world stopped, and takes
// one job at a time or none. What she took is her course as she casts off. Its
// people are at the place before she is, and it starts when she gets there.
//
//   taken  · hers until it is done: a wreck or a closed game keeps it. Another
//            taken off a board puts it back up, and so does leaving the system
//   won    · the pay, a word from whoever posted it, and the note comes down
//   lost   · the note goes back up. Nothing is taken from her for trying
//
// The story waits its turn: while she is on her way to a job the system's
// favour does not start, and after one she is led to the favour before it does
// (World.stepFavour). Two flags are all it keeps: `post_<where>_<job>` while it
// is hers, `posted_<where>_<job>` once it is done, and both go with the system.

/** A note where it is this time: the dock whose board it is on, where the work is, and the way it runs from there. */
export interface Post { def: Posting; key: string; dock: string; x: number; z: number; ux: number; uz: number }

/** The course to the job she has (World.navCourse, sim/nav.ts). */
export const POST_COURSE = 'posting';
/** Its people are set up once she is this near the place (units), well out of her sight, and put away again once she is this far off. */
const MAKE_R = 700;
const DROP_R = 1000;
/** The system's favour, and the job she is on her way to: this near the favour's place (units), she has come to it instead. */
const PASSING = 320;
/** After a job, the favour starts as she comes this near it (or as near as its dock is). */
const FAVOUR_NEAR = 700;
/** Seconds a job's end has to itself before the favour starts. */
const AIR = 8;

const takenFlag = (p: Post): string => `post_${p.key}_${p.def.id}`;
const doneFlag = (p: Post): string => `posted_${p.key}_${p.def.id}`;

export class JobBoard {
  /** Every note in the system. */
  posts: Post[] = [];
  /** She is on her way to the one she has: her course goes back to it after anything else that took her off it. */
  led = false;
  /** One has been started here. */
  private flown = false;
  private endedAt = -Infinity;

  /** Put the notes up: a big system's own, or the sector's. What she took somewhere else has lapsed. */
  lay(w: World): void {
    const b = w.bk, hub = b?.def.hub, ex = b?.def.expanse;
    const key = hub ? hub.stop : ex ? `x${ex.sector}` : '';
    for (const f of [...w.flags]) if (/^post(ed)?_/.test(f) && !(key && (f.startsWith(`post_${key}_`) || f.startsWith(`posted_${key}_`)))) w.flags.delete(f);
    this.posts = !b ? [] : hub && b.port ? onRoad(ROAD_POSTINGS[hub.stop] ?? [], key, b.port.name, b.lane) : ex ? inSector(w, key) : [];
    if (this.taken(w)) { this.led = true; w.navCourse = POST_COURSE; }
  }

  /** The job she has, if she has one. */
  taken(w: World): Post | null { return this.posts.find((p) => w.flags.has(takenFlag(p))) ?? null; }
  /** ...and it is under way. */
  on(w: World): boolean { const st = w.stage; return !!st?.post && st.taken && !st.result; }
  /** Done here, or (on the road) in a game from when it rang on its own. */
  done(w: World, p: Post): boolean { return w.flags.has(doneFlag(p)) || (!w.bk?.def.expanse && w.flags.has(`job_${p.def.id}_won`)); }

  /** What is up on the board of the dock she is at, or null where there is no board. */
  here(w: World): Post[] | null {
    const all = this.posts.filter((p) => p.dock === w.bk?.port?.name);
    return all.length ? all.filter((p) => !this.done(w, p)).slice(0, ON_BOARD) : null;
  }

  /** What it pays, in Cyrite, and whatever comes with it. */
  pay(w: World, p: Post): { cyrite: number; supplies: number } { return w.worth(bounty(p.def.scene.win!, w.pay * jobRate(p.def.id))); }

  /** How far it is from the dock it is posted at (units). */
  away(w: World, p: Post): number { const d = (w.bk?.hubs ?? [w.bk?.port]).find((h) => h?.name === p.dock); return d ? dhypot(d.x - p.x, d.z - p.z) : 0; }

  /** Docked: take a job off the board here. One at a time, so the one she had goes back up. */
  take(w: World, id: string): boolean {
    const p = w.phase === 'dock' ? this.here(w)?.find((x) => x.def.id === id) : undefined;
    if (!p || this.taken(w) === p) return false;
    this.handBack(w);
    w.flags.add(takenFlag(p));
    this.led = true;
    w.navCourse = POST_COURSE;
    return true;
  }

  /** Docked: put the job she has back up. */
  handBack(w: World): boolean {
    const p = this.taken(w);
    if (!p || w.phase !== 'dock') return false;
    if (w.stage?.post === p && !w.stage.result) w.stage.callOff(w);
    this.clear(w, p);
    return true;
  }

  /** It is over (sim/stage.ts): off the board, or back up on it. */
  over(w: World, p: Post, won: boolean): void {
    this.clear(w, p);
    this.endedAt = w.runTime;
    if (!won) return;
    w.flags.add(doneFlag(p));
    if (p.def.calm && w.raids) w.raids.next = Math.max(w.raids.next, w.runTime + p.def.calm);
  }

  private clear(w: World, p: Post): void {
    w.flags.delete(takenFlag(p));
    this.led = false;
    if (w.navCourse === POST_COURSE) w.navCourse = null;
  }

  /** The job she has and has not started, while nothing else is under way: a place to fly to. */
  waiting(w: World): Post | null { const p = this.taken(w); return p && !w.jobOn ? p : null; }

  /** Each step: her course goes to it, its people are there when she comes near, and it starts when she gets there. */
  step(w: World): void {
    const p = this.waiting(w);
    if (!p || w.phase !== 'play') return;
    if (this.led && !w.navCourse) w.navCourse = POST_COURSE;
    const st = w.stage, set = st?.post === p && !st.result, d = dhypot(p.x - w.ship.x, p.z - w.ship.z);
    if (set && d > DROP_R) { w.setPosting(null); return; }
    if (!w.skyFree) return;
    if (!set) { if (d < MAKE_R) w.setPosting(p); return; }
    if (d > p.def.from) return;
    this.flown = true;
    if (w.navCourse === POST_COURSE) w.navCourse = null;
    st!.enter(w);
  }

  /** The system's favour, due at `at`, waits: for the job she is on her way to, and, once she has been off on one, until she comes to it. */
  first(w: World, at: { x: number; z: number }): boolean {
    const s = w.ship, d = dhypot(at.x - s.x, at.z - s.z), p = this.waiting(w), port = w.bk?.port;
    if (p && this.led) return !(d < PASSING && d < dhypot(p.x - s.x, p.z - s.z));
    return this.flown && (w.runTime - this.endedAt < AIR || d > Math.max(FAVOUR_NEAR, port ? dhypot(port.x - at.x, port.z - at.z) : 0));
  }
}

/** A way off the line to the Jump Gate: `turn` degrees to starboard of it. */
const heading = (lane: { x: number; z: number }, turn: number): { ux: number; uz: number } => {
  const d = dhypot(lane.x, lane.z) || 1, fx = lane.x / d, fz = lane.z / d, a = (turn * Math.PI) / 180, c = dcos(a), s = dsin(a);
  return { ux: fx * c - fz * s, uz: fz * c + fx * s };
};

const onRoad = (defs: readonly Posting[], key: string, dock: string, lane: { x: number; z: number }): Post[] =>
  defs.map((def) => ({ def, key, dock, ...spotAt(def.at!, { lane }), ...heading(lane, def.turn ?? 0) }));

/** The ground a big system's jobs need: the sky's wild places are laid clear of it (sim/sites.ts), since a cloud over a chase makes another job of it. */
export const jobGround = (stop: string, lane: { x: number; z: number }): Array<{ x: number; z: number; r: number }> =>
  onRoad(ROAD_POSTINGS[stop] ?? [], '', '', lane).map((p) => ({ x: p.x + (p.ux * p.def.reach) / 2, z: p.z + (p.uz * p.def.reach) / 2, r: p.def.reach / 2 + p.def.room }));

// ── the Expanse's deal ────────────────────────────────────────────────────
/** From its hub to the work (units): far enough to be a trip, near enough to be back. */
const AWAY = [560, 900] as const;
/** What a job's ground keeps from: a hub's own, the way in, the Jump Gate, and the next job's. */
const CLEAR = { hub: 480, start: 420, gate: 450, post: 420 };
const TRIES = 200;

/** The jobs of a sector: a pack of them, dealt six at a time and shuffled again as it runs out, so one is a while coming round and never twice in a sector. */
export function sectorJobs(seed: number, sector: number, n: number): string[] {
  const pack: string[] = [];
  let hand: string[] = [], round = 0;
  for (let s = 1; s <= sector; s++) {
    hand = [];
    while (hand.length < Math.min(n, EXPANSE_POSTINGS.length)) {
      const i = pack.findIndex((id) => !hand.includes(id));
      if (i >= 0) { hand.push(...pack.splice(i, 1)); continue; }
      const rng = new Rng((Math.imul(seed, 31) + 7919 * ++round) >>> 0), ids = EXPANSE_POSTINGS.map((p) => p.id);
      while (ids.length) pack.push(...ids.splice(rng.int(ids.length), 1));
    }
  }
  return hand;
}

/** The sector's notes, and ground for each: a fair way from its hub, and clear of the other hubs, the gate, the wild places and each other. */
function inSector(w: World, key: string): Post[] {
  const b = w.bk!, ex = b.def.expanse!, hubs = b.hubs ?? [];
  const rng = new Rng((Math.imul(ex.seed, 131) + ex.sector * 6007 + 11) >>> 0);
  const ids = sectorJobs(ex.seed, ex.sector, hubs.length * ON_BOARD);
  const wild = (w.space?.features ?? []).map((f) => ({ x: f.x, z: f.z, r: f.r }));
  const out: Post[] = [];
  /** Points along a job's ground. */
  const ground = (p: Post): Array<{ x: number; z: number }> => Array.from({ length: Math.ceil(p.def.reach / 90) + 1 }, (_, i) => { const a = Math.min(p.def.reach, i * 90); return { x: p.x + p.ux * a, z: p.z + p.uz * a }; });
  /** How much room it has to spare at the tightest place. */
  const slack = (p: Post): number => {
    let most = Infinity;
    for (const g of ground(p)) {
      const gap = (q: { x: number; z: number }, need: number): void => { most = Math.min(most, dhypot(q.x - g.x, q.z - g.z) - need); };
      gap({ x: 0, z: 0 }, CLEAR.start); gap(b.lane, CLEAR.gate);
      for (const h of hubs) gap(h, CLEAR.hub);
      for (const f of wild) gap(f, f.r + p.def.room);
      for (const o of out) for (const q of ground(o)) gap(q, CLEAR.post);
    }
    return most;
  };
  ids.forEach((id, i) => {
    const def = EXPANSE_POSTINGS.find((p) => p.id === id)!, hub = hubs[i % hubs.length]!;
    let best: Post | null = null, room = -Infinity;
    for (let k = 0; k < TRIES && room < 0; k++) {
      const th = rng.range(0, Math.PI * 2), d = rng.range(AWAY[0], AWAY[1]), run = rng.range(0, Math.PI * 2);
      const p: Post = { def, key, dock: hub.name, x: hub.x + dcos(th) * d, z: hub.z + dsin(th) * d, ux: dcos(run), uz: dsin(run) };
      const r = slack(p);
      if (r > room) { best = p; room = r; }
    }
    out.push(best!);
  });
  return out;
}
