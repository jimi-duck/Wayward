import type { Alien } from './enemies';
import type { World } from './world';
import { ROLL_CALLED, SPEAKERS, whoCame, type Friend } from '../content/friends';
import { LAST_CALL } from '../content/calloway';
import { FLOOR, lineSecs } from './floor';
import { SIZE } from './traffic';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';
import { STEP } from '../core/loop';

// ── the gathering at the last gate ────────────────────────────────────────
// Wane Rest, the last stop: everyone she helped comes (content/friends.ts).
// They fly in from behind her, one friend after another and on both sides,
// and keep with her down the lane, two lines of ships with the gate and the
// Patience between them. Short of Calloway they hold, and she goes on through
// the gap to hear her last card. Once Calloway is out of it, or the First
// Sentinel is awake, they come up round the gate to see it open.
//
// They fly a little above her, over the rocks, where there is nothing to hide
// them, and nothing for her to run into. Nobody's enemy and nobody's target:
// nothing hurts them, and what their guns do is the ring's (sim/relaywake.ts
// stepCover). Until 2 January 2027 they were dropped in far ahead of her, one
// behind another, and she flew past before anybody had said who they were.
//
// The roll call is here too: how far the First Sentinel has got with it, and
// the gate that waits for the last name (World.holdOf).
// Plain data: the tests play it.

/** Where they keep with her: ahead of her and off to the side for the first pair, and how much further out each pair after it is. */
const AHEAD = 44;
const ROW = 24;
const SIDE = 40;
const WIDER = 6;
/** They come in from this far behind her, and this much quicker than she is going. */
const BEHIND = 150;
const PASS = 26;
const TOP = 90;
/** How hard they speed up and slow down, and how hard they move across or up (units a second a second). */
const GAIN = 15;
const SIDLE = 7;
/** How far above her they fly, the lowest and the highest, and how far over a rock. */
const UP = 6;
const UP_MORE = 8;
const OVER = 3;
/** The nearest of them holds this far short of the gate: outside Calloway's checkpoint (sim/breakout.ts BLOCKADE_AT). */
export const FRIENDS_HOLD = 450;
/** Their place round the gate afterwards: how far off it, and the angles from the line she came in on. That line, the mast's and the Patience's are left clear. */
const ROUND = 126;
const ROUND_FROM = 0.74;
const ROUND_STEP = 0.25;
/** How fast they come up to it; and how wide of her they go if she is on their way, seen from this far off. */
const COME_UP = 46;
const CLEAR = 40;
const SEEN = 170;
/** How far off the middle of the lane they will follow her, and how fast the whole of them moves over. */
const MID = 70;
const MID_V = 6;
/** Seconds from the notice to the first ships, from one who speaks to the next, and how long after one of those the quiet ones come. */
const FIRST_AT = 1;
const SPOKEN_GAP = 10;
const QUIET_AT = 5;
/** Once Calloway has called, whoever is not there yet comes this quickly. */
const HURRY = 1;
/** Whose ships they are is over them from as they draw level with her, for this long, and only the last two to come (sim/sitetags.ts). */
const NAMED_FROM = 5;
const NAMED_FOR = 12;
const NAMED = 2;
/** Her card waits for what they have to say until she is this near the gate. */
export const TALK_R = 190;

/** The roll: how far into its line the First Sentinel's first name comes, and how long before the end of it the last. */
const NAMES_IN = 4;
const NAMES_OUT = 4;
/** Seconds the gate takes after the line: a breath, or Doris's own. And how long it waits for a line that never goes out (the radio switched off). */
const BREATH = 1.5;
const DORIS = 6.5;
const ROLL_WAIT = 8;
/** The line itself, as the radio has it (sim/relaywake.ts). */
export const ROLL_ID = 'cue_first_opens';
/** What she has to have heard for Doris to speak up: who Doris is (content/script/threshold.ts `th_doris`). */
const DORIS_TOLD = 'warden_note_4';

interface Place { side: 1 | -1; row: number; up: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; face: number }

/** `v` moved toward `want` by at most `by`. */
const toward = (v: number, want: number, by: number): number => v + Math.max(-by, Math.min(by, want - v));

export class Gathering {
  readonly hulls: Alien[] = [];
  /** Who has flown in so far, by row; and when, with the ship in front. */
  readonly rows: string[] = [];
  private readonly came: Array<{ f: Friend; at: number; ship: Alien }> = [];
  private readonly places = new Map<Alien, Place>();
  private axis: { x0: number; z0: number; ux: number; uz: number; len: number } | null = null;
  /** How far down the lane she has got, and how far off the middle of it they are all flying. */
  private lead = 0;
  private mid = 0;
  private plan: Array<{ f: Friend; at: number }> | null = null;
  /** Who had said their piece before she was wrecked here, or closed the game: they come again, and don't say it twice. */
  private heard: ReadonlySet<string> | null = null;
  /** When the First Sentinel began on the roll, when its line went out (-1: not yet), and how long that line is. */
  private rollDue = -1;
  private rollAt = -1;
  private rollSecs = 0;

  step(w: World): void {
    const b = w.bk;
    if (!b) return;
    const s = w.ship, g = b.lane;
    this.heard ??= new Set(whoCame(w.flags).map((f) => f.row).filter((id) => w.rowPlayed(id)));
    if (!this.axis) {
      const dx = g.x - s.x, dz = g.z - s.z, len = dhypot(dx, dz) || 1;
      this.axis = { x0: s.x, z0: s.z, ux: dx / len, uz: dz / len, len };
    }
    const ax = this.axis;
    this.lead = Math.max(this.lead, (s.x - ax.x0) * ax.ux + (s.z - ax.z0) * ax.uz);
    const off = -(s.x - ax.x0) * ax.uz + (s.z - ax.z0) * ax.ux;
    if (this.lead + AHEAD < ax.len - FRIENDS_HOLD) this.mid = toward(this.mid, Math.max(-MID, Math.min(MID, off)), MID_V * STEP);
    this.bring(w);
    this.stepRoll(w);
    const settled = w.uplink >= 1 || w.callowaySettled;
    for (const a of this.hulls) this.fly(w, a, settled);
  }

  /** Somebody is still to speak, or is speaking now: Calloway's last card waits for them (World.stepBreakout). */
  talking(w: World): boolean {
    if (w.floor.mute) return false;
    const due = whoCame(w.flags).slice(0, SPEAKERS).filter((f) => !this.heard?.has(f.row));
    return due.length > 0 && (w.floor.busy(w.runTime) || due.some((f) => !w.floor.log.some((l) => l.id === `story_${f.row}`)));
  }

  owns(a: Alien): boolean { return this.places.has(a); }

  // ── who comes, and when ─────────────────────────────────────────────────

  /** Each who speaks comes in a moment before their own line; the quiet ones in between. */
  private bring(w: World): void {
    if (!this.plan) {
      if (!w.rowPlayed('th_came')) return;
      const came = whoCame(w.flags), t = w.runTime + FIRST_AT, n = Math.min(came.length, SPEAKERS);
      this.plan = came.map((f, i) => ({ f, at: i < SPEAKERS ? t + i * SPOKEN_GAP : t + QUIET_AT + ((i - SPEAKERS) % n) * SPOKEN_GAP + Math.floor((i - SPEAKERS) / n) * 2.5 }))
        .sort((p, q) => p.at - q.at);
    }
    const next = this.plan[0];
    if (!next) return;
    if (w.flags.has(LAST_CALL)) next.at = Math.min(next.at, w.runTime + HURRY);
    if (w.runTime < next.at) return;
    this.plan.shift();
    this.rows.push(next.f.row);
    const first = this.hulls.length;
    for (const v of next.f.ships) this.launch(w, v, next.f);
    this.came.push({ f: next.f, at: w.runTime, ship: this.hulls[first]! });
  }

  /** The ones who have just come in, by name, for the screen. */
  named(w: World): Array<{ tag: string; ship: Alien }> {
    return this.came.filter((c) => w.runTime >= c.at + NAMED_FROM && w.runTime < c.at + NAMED_FROM + NAMED_FOR).slice(-NAMED).map((c) => ({ tag: c.f.tag, ship: c.ship }));
  }

  private launch(w: World, variant: string, f: Friend): void {
    const k = this.hulls.length, side = k % 2 ? 1 : -1, row = Math.floor(k / 2), ax = this.axis!;
    const at = this.point(this.lead - BEHIND - row * 4, side * (SIDE + WIDER * row + 14)), up = UP + ((k * 5) % 9) * (UP_MORE / 8);
    const v = this.pace(w) + PASS, face = datan2(-ax.uz, ax.ux);
    const al = w.spawnHostile(variant, { ...at, y: up }, null, true);
    al.canCloak = false; al.cloak = 0; al.escort = false; al.ttl = 0; al.job = true; al.civil = true;
    al.r *= SIZE[variant] ?? 1;
    al.ward = { act: 'pass', temper: 'meek', hx: at.x, hz: at.z, ring: 0, warned: 0, tag: f.tag };
    this.hulls.push(al);
    this.places.set(al, { side, row, up, ...at, y: up, vx: ax.ux * v, vy: 0, vz: ax.uz * v, face });
  }

  // ── how they fly ────────────────────────────────────────────────────────

  private point(along: number, across: number): { x: number; z: number } {
    const a = this.axis!;
    return { x: a.x0 + a.ux * along - a.uz * across, z: a.z0 + a.uz * along + a.ux * across };
  }

  /** How fast she is going down the lane. */
  private pace(w: World): number {
    const a = this.axis!;
    return Math.max(0, w.ship.vx * a.ux + w.ship.vz * a.uz);
  }

  /** One ship, one step: down the lane with her, or round the gate. Flown here and not by its own wits, which would have it dodging rocks across her bows. */
  private fly(w: World, a: Alien, settled: boolean): void {
    const p = this.places.get(a)!, ax = this.axis!, dt = STEP;
    let fx = ax.ux, fz = ax.uz, go: number, across: number, near: { x: number; z: number } | null = null;
    if (settled) {
      // up round the gate, each by the way it is facing
      const g = w.bk!.lane, at = ROUND_FROM + ROUND_STEP * p.row, r = ROUND + (p.row % 2) * 22, back = dcos(at) * r, out = dsin(at) * r * p.side;
      const to = { x: g.x - ax.ux * back - ax.uz * out, z: g.z - ax.uz * back + ax.ux * out };
      const dx = to.x - p.x, dz = to.z - p.z, d = dhypot(dx, dz);
      if (d > 0.5) [fx, fz] = this.clear(w, p, dx / d, dz / d);
      go = Math.min(COME_UP, d * 0.55); across = 0;
      near = d < 10 ? g : null;
    } else {
      const along = (p.x - ax.x0) * ax.ux + (p.z - ax.z0) * ax.uz;
      // the furthest ahead holds nearest the gate, and the rest in their pairs behind it
      const last = Math.floor((this.hulls.length - 1) / 2);
      const hold = ax.len - FRIENDS_HOLD - ROW * (last - p.row);
      const want = Math.min(hold, this.lead + AHEAD + ROW * p.row), off = want - along;
      go = Math.max(0, Math.min(TOP, off * 0.5 + (want < hold ? this.pace(w) : 0), this.pace(w) + PASS));
      const o = -(p.x - ax.x0) * ax.uz + (p.z - ax.z0) * ax.ux;
      across = Math.max(-9, Math.min(9, (this.mid + p.side * (SIDE + WIDER * p.row) - o) * 0.5));
    }
    // (along the way it is going, and across it, each as hard as a ship that size can)
    const v = toward(p.vx * fx + p.vz * fz, go, GAIN * dt), s = toward(-p.vx * fz + p.vz * fx, across, SIDLE * dt);
    p.vx = fx * v - fz * s; p.vz = fz * v + fx * s;
    p.vy = toward(p.vy, Math.max(-6, Math.min(6, (this.height(w, p, a.r) - p.y) * 0.9)), SIDLE * dt);
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    // its nose along its way; in its place by the gate, on the gate
    const nose = near ? datan2(-(near.z - p.z), near.x - p.x) : dhypot(p.vx, p.vz) > 2 ? datan2(-p.vz, p.vx) : p.face;
    p.face += Math.max(-0.7 * dt, Math.min(0.7 * dt, datan2(dsin(nose - p.face), dcos(nose - p.face))));
    // (mode `cross` is the one that is left to fly as it is told: no dodging, no rock and no hull in its way)
    a.mode = 'cross'; a.modeT = 16; a.ax = a.az = 0; a.calm = 9;
    a.x = p.x; a.y = p.y; a.z = p.z; a.vx = p.vx; a.vy = p.vy; a.vz = p.vz; a.face = p.face;
    a.ward!.hx = p.x; a.ward!.hz = p.z;
  }

  /** The way it was going, or round her if she is on it: nobody comes past close enough to touch. */
  private clear(w: World, p: Place, fx: number, fz: number): [number, number] {
    const dx = w.ship.x - p.x, dz = w.ship.z - p.z, ahead = dx * fx + dz * fz, off = -dx * fz + dz * fx;
    if (ahead < 0 || ahead > SEEN || Math.abs(off) > CLEAR) return [fx, fz];
    const s = Math.abs(off) < 3 ? p.side : off > 0 ? -1 : 1, x = dx - fz * s * CLEAR, z = dz + fx * s * CLEAR, d = dhypot(x, z) || 1;
    return [x / d, z / d];
  }

  /** How high it wants to be: its own height, or over the top of a rock it is above or coming to. */
  private height(w: World, p: Place, r: number): number {
    let up = p.up;
    const ahead = 1.6;
    for (const k of w.field.rocks) {
      if (k.r < 3) continue;
      const room = k.r + r + OVER, dx = k.x - p.x, dz = k.z - p.z;
      if (Math.abs(dx) > room + 60 || Math.abs(dz) > room + 60) continue;
      for (const t of [0, ahead]) {
        const d2 = (dx - p.vx * t) ** 2 + (dz - p.vz * t) ** 2;
        if (d2 < room * room) up = Math.max(up, Math.sqrt(room * room - d2));
      }
    }
    return up;
  }

  // ── the roll call ───────────────────────────────────────────────────────

  /** The First Sentinel starts on the roll, in these words: called as it wakes (sim/relaywake.ts). */
  callRoll(w: World, words: string): void {
    this.rollDue = w.runTime;
    this.rollSecs = lineSecs(words) + FLOOR.hold;
  }

  /** The line goes out and its names are called; Doris has a word to add (content/script/threshold.ts); and the gate opens. */
  private stepRoll(w: World): void {
    if (this.rollDue < 0) return;
    if (this.rollAt < 0) {
      const said = w.floor.log.find((l) => l.id === ROLL_ID && l.t >= this.rollDue);
      if (said) this.rollAt = said.t;
      else if (w.runTime - this.rollDue > ROLL_WAIT) this.rollAt = w.runTime;
      return;
    }
    if (w.runTime >= this.rollAt + this.rollSecs) w.flags.add(ROLL_CALLED);
    // (the scene's own notice says it is open, and not the gate's as well)
    if (this.rollLeft(w) <= 0 && !w.flags.has('last_gate_open')) { w.flags.add('last_gate_open'); w.holdNoted = 'open'; }
  }

  /** Seconds until the last gate opens, once the roll has begun (0: it has not, or it is done), and of how many. */
  rollLeft(w: World): number { return this.rollDue < 0 ? 0 : Math.max(0, (this.rollAt < 0 ? w.runTime : this.rollAt) + this.rollFor(w) - w.runTime); }
  rollFor(w: World): number { return this.rollSecs + (w.flags.has(DORIS_TOLD) ? DORIS : BREATH); }

  /** How much of the roll has been called (0 to 1): the gate's lights come on with the names (render/breakout.ts). */
  rolled(w: World): number {
    if (this.rollAt < 0) return 0;
    return Math.max(0, Math.min(1, (w.runTime - this.rollAt - NAMES_IN) / Math.max(1, this.rollSecs - NAMES_IN - NAMES_OUT)));
  }
}
