import { t } from '../i18n';
import { MISSIONS } from '../content/missions';
import { FAVOUR_BY_SIT, FAVOUR_PAY, type Favour } from '../content/favours';
import { COLLISIONS, ON_ROAD } from '../content/road';
import { cast, SITUATION_BY_ID, type ActorSpec, type SitResult, type SituationDef } from '../content/situations';
import { CARD_BY_ID, weightOf, type Outcome, type Tone } from './comms';
import { leave, provoke, type Alien } from './enemies';
import { bounty, depthExtra, HOLD_KNOCK, JOB_PAY, QUICK_BONUS, Run, scaleOut, type Pt } from './mission';
import { stageAnchor } from './sites';
import type { Encounter } from './encounters';
import type { Post } from './postings';
import type { Rng } from './rng';
import type { World } from './world';
import { dcos, dhypot, dsin } from '../core/dmath';

// ── the stage ─────────────────────────────────────────────────────────────
// One situation (content/situations.ts) played in the sortie. The world makes
// a Stage when the chart says the system has something going on, and steps it
// every frame. Four jobs:
//
//   the site    · a place off the straight line to the Jump Gate, so it is on
//                 the way but not in the way, with the ships that belong to it
//   the call    · when the ship comes near, the situation's card is offered to
//                 the comms desk (eagerly: a scene is the point of the system,
//                 not a chance call), and the answer says what the player is on
//   the goal    · reach it, follow it, look at it: one line on the HUD, a hold
//                 or a time, and the ending pays or costs (an Outcome)
//   the temper  · ships here are wards (sim/enemies.ts Ward): none of them
//                 fires until its temper says why. A territorial one warns
//                 first, and gives a few seconds to back off.
//
// What came of it goes back to the journey as a SitResult (sim/situations.ts).

/** Seconds after arriving that a job is in the sky and its call may ring (a job is offered on arrival, wherever the site is). */
const JOB_AT = 3;
/** Seconds a territorial ward waits after its warning before it turns; longer while the player is on an errand it has been told about. */
const GRACE = 7;
const GRACE_ERRAND = 22;
/** How near the site the ship must be to hold (reach, watch), and how near to the lead ship to follow it. */
const SITE_R = 30;
const FOLLOW_R = 135;
/** Seconds the lead ship may be out of reach before the follow is lost. */
const LOST_AFTER = 14;
/** Seconds she has to come alongside the lead ship once she has said yes: it waits for her, and the follow's own clock starts when she is there. */
const JOIN_BY = 75;
/** Wards this far behind or beside the ship, after the scene is over, are gone. */
const GONE = 520;
/** Done inside this share of the time allowed, a job pays this much more. */
const QUICK = 0.5;
/** A lead that flies a bend (`Goal.bend`) steers for the point this far on along it. */
const BEND_LEAD = 45;
/**
 * Ships a scene sends in (`threat`, `trap`) start this far off: out in the fog, and inside the range she keeps hulls in (sim/enemies.ts CULL).
 * They used to start at 340 and 260, past it, so they were gone a step later: the radio said two ships were coming, and nobody came (2 January 2027).
 */
const SENT_FROM = 185;

const JOB_IDS = new Set(MISSIONS.map((m) => m.id));
/** The optional jobs pay the job rate; plain scenes keep their rows. */
const JOB_PAY_IDS = JOB_IDS;
/** The pay multiplier a scene's win carries on top of the depth: the job rate for a job, 1 for a plain scene. */
export const jobRate = (id: string): number => (FAVOUR_BY_SIT.has(id) ? FAVOUR_PAY : JOB_PAY_IDS.has(id) ? JOB_PAY : 1);

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; };

/** A job's time limit, as a share of its row's. */
export const JOB_LIMIT = 0.85;

/** The goals a Run (sim/mission.ts) plays. */
const MISSION = new Set(['destroy', 'strike', 'defend', 'race', 'survey', 'sneak', 'recover', 'escort', 'slip', 'lure', 'gather']);

export interface StageResult { id: string; result: SitResult }

/** This near the Jump Gate (units), a scene made now is laid out along the system's own course, not hers. */
const NEAR_GATE = 200;

export class Stage {
  readonly def: SituationDef;
  /** The system's chart id and the situation the chart dealt (the live one may be its tightened variant). */
  readonly at: string;
  /** The site and the course it sits on. */
  x = 0; z = 0;
  private readonly sx: number; private readonly sz: number;
  private readonly lx: number; private readonly lz: number;
  private readonly len: number;
  actors: Alien[] = [];
  /** begun: the scene is on (past its time); offered: the call is with the desk; taken: the goal is on. */
  begun = false; offered = false; taken = false;
  /** The call rings on arrival, wherever the site is: every job, and on the road every scene with a call that is not a major card (owner, 13 November 2026: calls late, half way through the system). */
  private early: boolean;
  /** The sortie second its call first rang (null until it does): the pilot's time to offer. */
  rangAt: number | null = null;
  result: SitResult | null = null;
  /** Seconds since the goal was taken, and seconds of hold or follow so far. */
  clock = 0; hold = 0; out = 0;
  /** She has come alongside the ship she follows, and the seconds it has waited for her. */
  private joined = false; private waited = 0;
  private threatT = -1; private sprang = false; private nearSaid = false; private provoked = false;
  /** The goal line on the HUD ('' when there is none). */
  line = '';
  /** A hail ring for the call: set from the def. */
  private marker: Encounter | null = null;
  private said = new Set<string>();
  /** The mission, once its goal is taken (sim/mission.ts). */
  run: Run | null = null;
  /** The favour this is (content/favours.ts): no call, no notice, and a wreck leaves it still to do. */
  private readonly favour: Favour | undefined;
  /** The note on the board this is (sim/postings.ts): she took it at the dock, so nothing rings, and it starts when she gets there. */
  readonly post: Post | null;
  /** What she came for is aboard, and she is getting clear with it (`Goal.clear`). */
  private clearing = false;

  constructor(def: SituationDef, at: string, w: World, place?: { x: number; z: number }, post: Post | null = null) {
    // a job's clock is tighter than its row says (owner, 17 November 2026: the jobs were too easy); a note on the board says what it means
    this.def = !post && JOB_IDS.has(def.id) && def.goal.limit > 0 ? { ...def, goal: { ...def.goal, limit: Math.round(def.goal.limit * JOB_LIMIT) } } : def;
    this.at = at;
    this.post = post;
    this.favour = post ? undefined : FAVOUR_BY_SIT.get(def.id);
    this.early = !post && JOB_IDS.has(def.id);
    const b = w.bk!;
    this.sx = w.ship.x; this.sz = w.ship.z;
    this.lx = b.lane.x; this.lz = b.lane.z;
    // (made with her at the gate already, as Brook's chase can be, there is no course left to lay it on: the way in from the arrival is used)
    if (dhypot(this.lx - this.sx, this.lz - this.sz) < NEAR_GATE) { this.sx = 0; this.sz = 0; }
    // a posting that runs has its own way, clear of everything; one that stays put is laid on her way in, so what comes for her is beyond it
    if (post) {
      if (post.def.reach) { this.sx = post.x; this.sz = post.z; this.lx = post.x + post.ux * post.def.reach; this.lz = post.z + post.uz * post.def.reach; }
      else { this.lx = post.x; this.lz = post.z; if (dhypot(this.lx - this.sx, this.lz - this.sz) < 1) { this.sx -= post.ux * 10; this.sz -= post.uz * 10; } }
    }
    this.len = dhypot(this.lx - this.sx, this.lz - this.sz) || 1;
    // the port sits to one side of the line; the site takes the other (sim/sites.ts: the sky's feature is laid here too)
    // ...or, in a hub system, the place she flew into (its old stop's job, met in person)
    const at0 = post ?? place ?? stageAnchor(at, { x: this.sx, z: this.sz }, { x: this.lx, z: this.lz }, b.port);
    this.x = at0.x; this.z = at0.z;
    // site actors are there from the start: you see them before you hear them
    for (const a of def.actors ?? []) if ((a.from ?? 'site') === 'site' && !a.foe && !a.rival && cast(a, w.flags)) this.spawn(w, a);
  }

  // ── geometry ───────────────────────────────────────────────────────────
  private dir(): { ux: number; uz: number } { return { ux: (this.lx - this.sx) / this.len, uz: (this.lz - this.sz) / this.len }; }
  /** How far along the course to the Jump Gate a point is, 0 to 1 (and past). */
  private progress(x: number, z: number): number {
    const { ux, uz } = this.dir();
    return ((x - this.sx) * ux + (z - this.sz) * uz) / this.len;
  }
  private dist(w: World): number { return dhypot(w.ship.x - this.x, w.ship.z - this.z); }

  // ── ships ──────────────────────────────────────────────────────────────
  private spawn(w: World, a: ActorSpec): void {
    const { ux, uz } = this.dir();
    const rng: Rng = w.rng;
    for (let i = 0; i < a.n; i++) {
      let x: number, z: number, hx: number, hz: number;
      const k = (i / Math.max(1, a.n)) * Math.PI * 2 + rng.range(0, 0.6);
      if (a.from === 'ahead') {
        // across the course 420 units out, heading for the far side
        const d = 420 + rng.range(-40, 60), side = hash(this.at) & 1 ? 1 : -1;
        x = w.ship.x + ux * d - uz * side * 200 + rng.range(-24, 24); z = w.ship.z + uz * d + ux * side * 200 + rng.range(-24, 24);
        hx = w.ship.x + ux * (d - 40) + uz * side * 520; hz = w.ship.z + uz * (d - 40) - ux * side * 520;
        if (a.act === 'lead') { hx = this.lx; hz = this.lz; x = w.ship.x + ux * 120 + rng.range(-12, 12); z = w.ship.z + uz * 120 + rng.range(-12, 12); }
      } else if (a.from === 'astern') {
        x = w.ship.x - ux * 190 + rng.range(-20, 20); z = w.ship.z - uz * 190 + rng.range(-20, 20); hx = x; hz = z;
      } else {
        const r = Math.min(30, (a.ring ?? 20) * 0.5) * (a.n > 1 ? 1 : 0.4);
        x = this.x + dcos(k) * r; z = this.z + dsin(k) * r; hx = x; hz = z;
      }
      const al = w.spawnHostile(a.variant, { x, y: w.rng.range(-1.5, 1.5), z }, null, true);
      al.canCloak = false; al.cloak = 0;
      al.mode = 'drift'; al.escort = false;
      al.ax = hx; al.az = hz;
      al.ward = { act: a.act, temper: a.temper, hx, hz, ring: a.ring ?? (a.act === 'orbit' ? 60 : a.act === 'follow' ? 120 : 40), warned: 0, tag: a.tag };
      al.spK *= a.pace ?? 1;
      if (a.hp) { al.hp *= a.hp; al.maxHp *= a.hp; }
      if (a.target) al.job = true;
      if (a.civil) al.civil = true;
      this.actors.push(al);
    }
  }

  private alive(w: World): Alien[] {
    this.actors = this.actors.filter((a) => w.aliens.includes(a));
    return this.actors;
  }

  /** Every ward of this scene stops being one: the guard, the visitors, whoever is here. */
  private turnAll(w: World, only: (a: Alien) => boolean = () => true): void {
    for (const a of this.alive(w)) if (a.ward && only(a)) provoke(a, w.events);
  }

  private leaveAll(w: World): void {
    for (const a of this.alive(w)) if (a.ward) { leave(a); delete a.ward; }
  }

  // ── events from the world ──────────────────────────────────────────────
  /** A scene hull was hit by the player. Meek ones run, the rest turn; the whole guard knows. */
  shot(w: World, al: Alien): void {
    if (!al.ward || this.result) return;
    if (this.run?.owns(al)) { this.run.shot(w, al); return; }
    this.provoked = true;
    for (const a of this.alive(w)) {
      if (!a.ward) continue;
      if (a.ward.temper === 'meek') { leave(a); delete a.ward; } else provoke(a, w.events);
    }
    if (this.taken) this.finish(w, 'lost');
  }

  /**
   * Whoever she is flying with, on a follow: they are lost by falling behind, and by nothing else. A shot of hers that went wide used to send them
   * off and end the job, and so did the fourth rock they flew into, which she could do nothing about (until 2 January 2027: three flights in ten).
   */
  company(al: Alien): boolean { return this.taken && !this.result && this.def.goal.kind === 'follow' && al.ward?.temper === 'meek' && this.actors.includes(al); }

  /** A hull of this scene: its own cast, or one its goal brought. */
  owns(al: Alien): boolean { return this.actors.includes(al) || !!this.run?.owns(al); }

  /** The call was answered. */
  answered(w: World, cardId: string, choice: string, tone: Tone, won: boolean, out: Outcome): void {
    if (this.result || (cardId !== this.def.card && !this.def.also?.includes(cardId))) return;
    const d = this.def;
    this.offered = true;
    this.thread(w, choice);
    if (tone === 'refuse') { this.leaveAll(w); return this.finish(w, 'declined'); }
    if (out.dismiss) this.leaveAll(w);
    if (tone === 'fight') this.turnAll(w);
    const goal = d.goal.kind !== 'call' && (d.accept ?? []).includes(choice);
    if (!goal) return this.finish(w, won ? 'won' : 'lost');
    this.take(w);
  }

  /** A favour, its turn come, or a job off the board with her at the place: it is on from there, with no call. */
  enter(w: World): void {
    if (this.taken || this.result) return;
    if (!this.begun) this.begin(w);
    this.offered = true;
    this.take(w);
  }

  /** The call rang out unanswered. */
  lapsed(w: World, cardId: string): void {
    if (this.result || cardId !== this.def.card) return;
    this.finish(w, 'ignored');
  }

  // ── the step ───────────────────────────────────────────────────────────
  step(w: World, dt: number): void {
    const d = this.def, now = w.runTime;
    // the world's flags are read in after the stage is made, so a road scene's call is decided here
    if (!this.early && d.card && w.flags.has(ON_ROAD)) { const card = CARD_BY_ID[d.card]; this.early = !!card && weightOf(card) !== 'major'; }
    if (this.result && !this.actors.length) return;
    // a scene that waits on a flag (Sable's crossing waits for her to be taken on): until it is set, nothing here
    if (d.needs && !this.begun && !w.flags.has(d.needs)) return;
    const near = this.dist(w);

    if (!this.result) {
      // (a job off the board begins when she gets to it: sim/postings.ts)
      if (!this.begun && !this.post && now >= (this.early ? Math.min(d.at, JOB_AT) : d.at)) this.begin(w);
      // the call
      // a job rings on arrival, wherever its site is (so does a road scene with a call); never over the training; any other scene rings when the ship is near
      const rings = this.early ? !w.tutor && !w.scriptHoldsJob() : near <= d.hail;
      if (this.begun && d.card && !this.offered && rings && w.phase === 'play') {
        const card = CARD_BY_ID[d.card];
        if (card) { w.desk.offer(card, weightOf(card), now, false, true, true); this.offered = true; }
      }
      // a call the desk let go stale was never heard: ring it again
      if (this.offered && !this.taken && d.card && w.phase === 'play' && !w.desk.waiting(d.card) && w.call?.def.id !== d.card && w.comms?.def.id !== d.card) this.offered = false;
      if (this.begun && !this.nearSaid && near < 260) { this.nearSaid = true; this.said_('near', w); }
      // a scene with no call and no goal is over once it has played: it was there to be seen
      if (this.begun && !d.card && d.goal.kind === 'call' && this.progress(w.ship.x, w.ship.z) > 0.2 && near > 340 && this.progress(w.ship.x, w.ship.z) > this.progress(this.x, this.z) + 0.06) this.finish(w, 'won');
      if (this.taken) this.goal(w, dt);
      this.trap(w);
    }
    this.wards(w, dt);
    this.mark(w);
    // done and gone
    if (this.result) {
      const s = w.ship;
      for (const a of this.alive(w)) if (a.ward && dhypot(a.x - s.x, a.z - s.z) > GONE && near > GONE) w.aliens.splice(w.aliens.indexOf(a), 1);
    }
  }

  private begin(w: World): void {
    this.begun = true;
    for (const f of this.def.seen ?? []) w.flags.add(f);
    for (const a of this.def.actors ?? []) if ((a.from === 'ahead' || a.from === 'astern') && !a.foe && cast(a, w.flags)) this.spawn(w, a);
    this.said_('start', w);
  }

  private said_(on: 'start' | 'near' | 'won' | 'lost', w: World): void {
    for (const [i, s] of (this.def.say ?? []).entries()) {
      if (s.on !== on) continue;
      const id = `say_${this.def.id}_${i}`;
      if (this.said.has(id)) continue;
      this.said.add(id);
      w.events.push({ type: 'ping', id, from: s.from === 'Scope' ? w.lookout : t(s.from), caller: 'unknown', text: t(s.text), moment: 'calm', system: w.sortie.name });
    }
  }

  /**
   * The people of a job are there, and whole, as she says yes. Its call can wait a minute for its turn while its ship sits in the sky: a skiff
   * the Thren or a rock had broken up by then, or one stray shot of hers had scared off, was "lost" the moment she took the job
   * (25 December 2026). They called her, so what went before is forgiven. A scene whose ships were never out (Brook's transport, the Drift's
   * walk) has its goal bring them, where the goal wants them.
   */
  private muster(w: World): void {
    this.provoked = false;
    if (!this.begun) return;
    for (const a of this.def.actors ?? []) {
      if (a.foe || !(a.target || a.act === 'lead') || !cast(a, w.flags)) continue;
      const here = this.alive(w).filter((x) => x.ward?.tag === a.tag);
      for (const x of here) x.hp = x.maxHp;
      if (here.length < a.n) this.spawn(w, { ...a, n: a.n - here.length });
    }
  }

  private take(w: World): void {
    const g = this.def.goal;
    this.taken = true; this.clock = 0; this.hold = 0; this.out = 0; this.joined = false; this.waited = 0; this.clearing = false;
    this.line = t(g.line);
    this.muster(w);
    if (MISSION.has(g.kind)) {
      const { ux, uz } = this.dir();
      this.run = new Run(this.def, { x: this.x, z: this.z, ux, uz, fixed: !!this.post?.def.reach }, w, this.actors.filter((a) => (this.def.actors ?? []).some((sp) => sp.target && sp.tag === a.ward?.tag)));
    }
    if (this.def.threat) this.threatT = this.def.threat.after;
    if (g.bend) this.lineBend(w);
    w.events.push({ type: 'sectorEvent', id: 'scene', name: t(this.def.name), text: this.line });
  }

  /** Where a lead's bend is, `along` units into it: out to one side, back across its way and out to the other (`Goal.bend`). */
  private bendAt(along: number): { x: number; z: number } {
    const { ux, uz } = this.dir(), k = Math.min(1, Math.max(0, along / this.len)), off = dsin(k * Math.PI * 2) * (this.def.goal.bend ?? 0), a = k * this.len;
    return { x: this.sx + ux * a - uz * off, z: this.sz + uz * a + ux * off };
  }

  /** The rocks a bend goes through: a pair every so often, one to each side of it. */
  private lineBend(w: World): void {
    for (let along = 60; along < this.len - 30; along += 62) {
      const p = this.bendAt(along), q = this.bendAt(along + 6), d = dhypot(q.x - p.x, q.z - p.z) || 1, ux = (q.x - p.x) / d, uz = (q.z - p.z) / d;
      for (const k of [-1, 1]) {
        const off = k * w.rng.range(36, 48);
        w.field.due.push({ size: w.rng.next() < 0.5 ? 0 : 1, x: p.x - uz * off, z: p.z + ux * off });
      }
    }
  }

  /** The ship was hit: a hold, a follow or a reading under fire slips back (sim/mission.ts HOLD_KNOCK). */
  knocked(): void {
    if (!this.taken || this.result) return;
    this.hold = Math.max(0, this.hold - HOLD_KNOCK);
    this.run?.knocked();
  }

  /** How much of the hold is done, 0 to 1. */
  get held(): number { return this.def.goal.hold > 0 ? Math.min(1, this.hold / this.def.goal.hold) : 0; }
  /** Seconds left before the goal is missed (0: no limit). */
  get left(): number { return this.def.goal.limit > 0 ? Math.max(0, this.def.goal.limit - this.clock) : 0; }
  /** The mission's second line on the HUD, its pins in the world, and how seen the ship is (sneak). */
  get status(): string {
    if (this.run) return this.run.status;
    // a follow says how it is going, so a player on the lead's wing knows the job is running (17 December 2026)
    const g = this.def.goal;
    if (this.clearing) return t('They’re after you · keep going');
    if (this.taken && !this.result && g.kind === 'follow') return !this.joined ? t('It waits for you · come alongside') : this.out > 0 ? t('Too far behind · close on the lead') : t('Staying with them · {n} s', { n: Math.max(0, Math.ceil(g.hold - this.hold)) });
    return '';
  }
  get pins(): Array<Pt & { r?: number }> { return this.run?.points ?? []; }
  get exposed(): number { return this.run?.exposed ?? 0; }
  /** Whether what the site asks for is aboard (the HUD's 'holding' against 'not enough'). */
  ready = true;
  /** The share of the pay a delivery earns: what was aboard of what was asked, never under half (a job is never left impossible). */
  private share = 1;

  private leader(w: World): Alien | null { return this.alive(w).find((a) => a.ward?.act === 'lead') ?? null; }

  private goal(w: World, dt: number): void {
    const d = this.def, g = d.goal, s = w.ship;
    this.clock += dt;
    if (g.until && w.flags.has(g.until)) return this.finish(w, 'won');
    // (somebody watching the thing she came for waits until she has it)
    if (this.threatT >= 0 && (!g.clear || this.clearing) && (this.threatT -= dt) < 0 && d.threat) {
      const { ux, uz } = this.dir();
      const n = d.threat.n + depthExtra(w.sortie.threat);
      for (let i = 0; i < n; i++) { const k = (i - (n - 1) / 2) * 26; w.spawnHostile(d.threat.variant, { x: s.x + ux * SENT_FROM - uz * k, y: 0, z: s.z + uz * SENT_FROM + ux * k }, null, true); }
      w.events.push({ type: 'ping', id: `say_${d.id}_threat`, from: w.lookout, caller: 'unknown', text: t(d.threat.say ?? '“Ships ahead, coming in fast.”'), moment: 'calm', system: w.sortie.name });
    }
    if (this.run) {
      const v = this.run.step(w, dt);
      this.ready = true;
      // what follows her takes its place in the sky with it
      if (g.kind === 'lure') { this.x = this.run.at.x; this.z = this.run.at.z; }
      if (g.then) this.line = t(this.run.second ? g.then : g.line);
      if (v) return this.finish(w, v);
    } else if (g.kind === 'follow') {
      const lead = this.leader(w);
      if (!lead) return this.finish(w, 'lost');
      const near = dhypot(lead.x - s.x, lead.z - s.z) < FOLLOW_R;
      // (she says yes from wherever she has got to, so the lead waits, and the clock with it, until she comes alongside: the skiff was "lost"
      // fourteen seconds after her yes, before she could reach it; 25 December 2026)
      if (!this.joined) {
        this.clock -= dt; this.waited += dt;
        if (!near) { if (this.waited > JOIN_BY) this.finish(w, 'lost'); return; }
        this.joined = true;
      }
      if (near) { this.hold += dt; this.out = 0; } else this.out += dt;
      if (this.out > LOST_AFTER) return this.finish(w, 'lost');
      if (this.hold >= g.hold) return this.finish(w, 'won');
    } else {
      // a delivery with too little aboard still counts: she brings what she has, for a smaller share (never a job that cannot be done)
      this.ready = true;
      const slow = g.kind !== 'watch' || w.stageSlow();
      if (this.clearing) { if (this.dist(w) > g.clear!) return this.finish(w, 'won'); }
      else if (this.dist(w) < SITE_R && slow && !this.provoked) this.hold += dt;
      else this.hold = Math.max(0, this.hold - dt * 0.5);
      if (!this.clearing && this.hold >= g.hold) {
        this.pay(w);
        if (!g.clear) return this.finish(w, 'won');
        this.clearing = true;
        if (g.then) this.line = t(g.then);
      }
    }
    if (g.limit > 0 && this.clock > g.limit) { if (this.run && g.late) this.run.why = g.late; this.finish(w, 'lost'); }
  }

  /** Hand over what the site asked for, or what there is of it. */
  private pay(w: World): void {
    const give = this.def.goal.give;
    if (!give) return;
    const want = give.supplies ?? 0, took = Math.min(want, Math.max(0, Math.floor(w.supplies)));
    w.supplies -= took;
    this.share = want > 0 ? Math.max(0.5, took / want) : 1;
    w.chits -= give.chits ?? 0; w.cyrite -= give.cyrite ?? 0;
  }

  /** Hostiles waiting on the line to the Jump Gate, sprung as the ship passes. */
  private trap(w: World): void {
    const tr = this.def.trap;
    if (!tr || this.sprang) return;
    if (this.progress(w.ship.x, w.ship.z) < (tr.early && w.flags.has(tr.early.flag) ? tr.early.at : tr.at)) return;
    this.sprang = true;
    const { ux, uz } = this.dir();
    for (let i = 0; i < tr.n; i++) {
      const k = (i - (tr.n - 1) / 2) * 34;
      w.spawnHostile(tr.variant, { x: w.ship.x + ux * SENT_FROM - uz * k, y: 0, z: w.ship.z + uz * SENT_FROM + ux * k }, null, true);
    }
  }

  // ── the wards ──────────────────────────────────────────────────────────
  private wards(w: World, dt: number): void {
    const s = w.ship, now = w.runTime;
    const { ux, uz } = this.dir();
    const lead = this.leader(w);
    for (const [i, a] of this.alive(w).entries()) {
      const W = a.ward;
      if (!W || this.run?.owns(a)) continue;
      a.mode = 'drift';
      const dx = s.x - a.x, dz = s.z - a.z, d = dhypot(dx, dz) || 1;
      const ph = i * 2.1;
      switch (W.act) {
        case 'hold':
          // a drawn hull comes to within its ring of a ship with Cyrite aboard, and no nearer
          if (W.temper === 'drawn' && w.fuel > 0 && d < 220) { a.ax = s.x - (dx / d) * W.ring; a.az = s.z - (dz / d) * W.ring; } else { a.ax = W.hx; a.az = W.hz; }
          break;
        case 'orbit': {
          const th = now * 0.25 + ph;
          a.ax = s.x + dcos(th) * W.ring; a.az = s.z + dsin(th) * W.ring;
          break;
        }
        case 'follow':
          a.ax = s.x - ux * W.ring + dcos(ph) * 14; a.az = s.z - uz * W.ring + dsin(ph) * 14;
          break;
        case 'lead': {
          // keeps on towards the lane, but waits when the ship falls behind; the rest of a convoy keep station on it
          if (a === lead) {
            const wait = !this.taken || d > FOLLOW_R * 0.9;
            const past = dhypot(this.lx - a.x, this.lz - a.z) < 60;
            if (this.def.goal.bend && !wait && !past) { const p = this.bendAt(this.progress(a.x, a.z) * this.len + BEND_LEAD); a.ax = p.x; a.az = p.z; break; }
            a.ax = wait || past ? a.x : a.x + (this.lx - a.x) * 0.08 + dsin(a.age * 0.2) * 4;
            a.az = wait || past ? a.z : a.z + (this.lz - a.z) * 0.08;
          } else if (lead) { a.ax = lead.x - ux * (14 + i * 6) + dcos(ph) * 10; a.az = lead.z - uz * (14 + i * 6) + dsin(ph) * 10; }
          break;
        }
        case 'patrol': {
          // sweeps the site on a ring, slow and steady, each hull on its own phase
          const th = now * 0.22 * (i % 2 ? -1 : 1) + ph;
          const r = W.ring + (i % 3) * 22;
          a.ax = this.x + dcos(th) * r; a.az = this.z + dsin(th) * r;
          break;
        }
        case 'pass':
          a.ax = W.hx; a.az = W.hz;
          break;
      }
      // a finished scene: the ships go on their way
      if (this.result && !this.taken) { a.ax = a.x + (a.x - this.x) * 0.2 + ux * 40; a.az = a.z + (a.z - this.z) * 0.2 + uz * 40; }
      this.temper(w, a, W, d, now);
      void dt;
    }
  }

  private temper(w: World, a: Alien, W: NonNullable<Alien['ward']>, d: number, now: number): void {
    if (W.temper !== 'territorial' || this.result === 'declined') return;
    if (d >= W.ring) { W.warned = 0; return; }
    if (!W.warned) {
      W.warned = now;
      w.events.push({ type: 'ping', id: `warn_${a.id}`, from: t(W.tag), caller: 'custody', text: t('“Hold position. This is a controlled area. Turn away.”'), moment: 'calm', system: w.sortie.name });
      return;
    }
    // somebody who has paid the toll, or been let in, has longer
    const grace = this.taken || this.result === 'won' ? GRACE_ERRAND : GRACE;
    if (now - W.warned > grace) { this.provoked = true; provoke(a, w.events); this.turnAll(w, (x) => x.ward?.temper === 'territorial'); }
  }

  // ── the marker ─────────────────────────────────────────────────────────
  /** The scene's pin on the sector: while the goal is on, the HUD, compass, radar and edge pointers read it like any sector event. */
  private mark(w: World): void {
    // a job is pinned once its call has rung, so the waypoint never comes before the word; a plain scene is pinned once it is on
    // a scene the script calls (no hail ring: Brook's transport, the Drift at the Long Walk) is pinned only once it is taken
    const live = (this.taken || (this.begun && this.def.goal.kind !== 'call' && this.heard && this.def.hail >= 0)) && !this.result;
    if (!live) {
      if (this.marker && w.encounter === this.marker) w.freeMarker();
      this.marker = null;
      return;
    }
    if (!this.marker) {
      if (w.encounter) { if (!this.taken) return; w.yieldMarker(); }
      this.marker = { id: 'scene', t: 0, dur: 9999, x: this.x, z: this.z, r: SITE_R, progress: 0, done: false, success: false, timer: 0, ids: [], label: t(this.def.name) };
      w.encounter = this.marker;
    }
    if (w.encounter !== this.marker) { this.marker = null; return; }
    const m = this.marker;
    const g = this.def.goal;
    if (!this.taken) { m.x = this.x; m.z = this.z; m.r = SITE_R; m.progress = 0; } else if (this.run) { m.x = this.run.focus.x; m.z = this.run.focus.z; m.r = this.run.focus.r; m.progress = this.run.progress; }
    else {
      if (g.kind === 'follow') { const l = this.leader(w); if (l) { m.x = l.x; m.z = l.z; } m.r = FOLLOW_R; } else { m.x = this.x; m.z = this.z; m.r = SITE_R; }
      m.progress = g.hold > 0 ? Math.min(1, this.hold / g.hold) : 0;
      // (getting clear: the marker is the way she is going, out past the last of it)
      if (this.clearing) {
        const dx = w.ship.x - this.x, dz = w.ship.z - this.z, d = dhypot(dx, dz), { ux, uz } = this.dir();
        const ox = d > 12 ? dx / d : -ux, oz = d > 12 ? dz / d : -uz;
        m.x = this.x + ox * (g.clear! + SITE_R); m.z = this.z + oz * (g.clear! + SITE_R);
        m.progress = Math.min(1, d / g.clear!);
      }
    }
    m.t = this.clock;
  }

  /** A job in the sky that has not been taken on: on the scope, with its call still to ring. */
  get onScope(): boolean { return this.begun && this.heard && !this.taken && !this.result && this.def.goal.kind !== 'call' && this.def.hail >= 0; }
  /** A job is heard once its call has rung; a plain scene needs no call to be seen. */
  private get heard(): boolean { return !this.early || this.rangAt !== null; }

  // ── the end ────────────────────────────────────────────────────────────
  /** A job of the road's threads leaves a flag for each answer and each ending, which the stop's script answers on the radio (content/script/). */
  private thread(w: World, what: string): void {
    if (!(this.def.card && JOB_IDS.has(this.def.id) && w.flags.has(ON_ROAD))) return;
    w.flags.add(`job_${this.def.id}_${what}`);
    // a job won for one thread can cost another (content/road.ts COLLISIONS): the tanker carried Hester's filters, the payroll was her wages
    const hit = COLLISIONS[this.def.id];
    if (what === 'won' && hit && this.taken) w.applyOutcome({ text: '', standing: hit.standing, unflag: hit.unflag }, 1, []);
  }

  private finish(w: World, r: SitResult): void {
    if (this.result) return;
    this.result = r;
    const d = this.def;
    this.thread(w, r === 'declined' ? 'declined' : r);
    if (this.favour) { w.flags.add(this.favour.over); if (r === 'won') w.flags.add(this.favour.friend); }
    // a goal pays only when it was taken on: a card answered some other way has paid in the card
    const goalOut = (o: Outcome | undefined): Outcome | undefined => (d.goal.kind === 'call' || !this.taken ? undefined : o);
    const how: Outcome | undefined = r === 'won' ? goalOut(d.win) : r === 'lost' ? goalOut(d.lose) : r === 'ignored' ? d.ignore : undefined;
    const out = how && r === 'lost' && this.run?.why ? { ...how, text: this.run.why } : how;
    let paid = out;
    // done in under half the time allowed: a quarter more
    const quick = !!out && r === 'won' && d.goal.limit > 0 && this.clock <= d.goal.limit * QUICK;
    if (out && r === 'won') paid = bounty(this.run ? scaleOut(out, this.run.scale) : this.share < 1 ? scaleOut(out, this.share) : out, w.pay * jobRate(d.id));
    if (paid && quick) paid = bounty(paid, 1 + QUICK_BONUS);
    // a job that ends in the sky says so, and what it paid (a green notice; hud.ts)
    if (this.taken && JOB_IDS.has(d.id) && (r === 'won' || r === 'lost')) {
      const worth = paid ? w.worth(paid) : { cyrite: 0, supplies: 0 };
      w.events.push({ type: 'jobEnd', id: d.id, name: d.name, ok: r === 'won', cyrite: worth.cyrite, supplies: worth.supplies, quick, partial: r === 'won' && !!out && (this.run?.scale ?? this.share) < 1, text: out?.text ?? '', ...(this.post ? { again: r === 'lost' } : {}) });
    }
    if (paid) w.applyOutcome(paid, 1, []);
    // off the board, or back up on it
    if (this.post && this.taken) w.jobBoard.over(w, this.post, r === 'won');
    if (this.run && r === 'lost') for (const a of this.alive(w)) if (a.ward?.act === 'patrol') provoke(a, w.events);
    if (r === 'won' && !this.provoked) { for (const a of this.alive(w)) if (a.ward && a.ward.act !== 'lead') a.ward.act = 'pass'; }
    if (this.taken) this.said_(r === 'won' ? 'won' : 'lost', w);
    if (this.taken && out?.text) w.events.push({ type: 'sectorEventEnd', id: 'scene', name: t(d.name), text: t(out.text), success: r === 'won' });
    this.taken = false;
    this.line = '';
    w.field.due = [];
    this.mark(w);
    if (this.run) { for (const a of w.aliens) if (this.run.owns(a)) a.job = false; this.run = null; }
    // a lead ship that was followed goes on its way
    if (r !== 'lost') for (const a of this.alive(w)) if (a.ward?.act === 'lead') a.ward.act = 'pass';
  }

  /** She hands it back at a dock with it under way: whoever it brought goes, and there is nothing to win or lose by it. */
  callOff(w: World): void {
    const foes = this.run?.foes ?? [];
    this.finish(w, 'declined');
    for (const f of foes) leave(f);
    this.leaveAll(w);
  }

  /** It gives way before it has rung (she flew into a place with a job of its own): its ships go their way, and it is made anew later. */
  giveWay(w: World): void { this.leaveAll(w); }

  /** Another job has the sky now: its guards go their way. Left hanging they answered to no scene, and a shot at one lost her the job she was on. */
  disperse(w: World): void { for (const a of this.alive(w)) if (a.ward && a.ward.temper !== 'meek') { leave(a); delete a.ward; } }

  /** The sortie is over: what came of the scene, or null if it was never met. */
  conclude(w: World): StageResult | null {
    // (a job off the board is nothing to do with the chart: hers until she does it, or leaves the system)
    if (this.post) return null;
    // (a story's own card is played by the script, so its scene neither began nor was offered here: taken on, it is met. Brook's fate was never
    // told if she left or was wrecked with his transport still running, 25 December 2026)
    // (a big system's favour still on is not lost by a wreck or a closed game: it waits for her there, World.stepFavour)
    if (this.favour && w.bk?.def.hub && !this.result) return null;
    if (!this.result && (this.begun || this.taken)) {
      // a call nobody was near enough to hear is not a scene met. Nor is one the desk still held back (a fight, another card): wrecked at
      // Gannet Reach with a warship on her, the miners' call had not rung yet, and they were gone when she came back (2 January 2027)
      if (this.def.card && (!this.offered || (this.early && this.rangAt === null)) && !this.provoked && !this.taken) return null;
      this.finish(w, this.taken || this.provoked ? 'lost' : this.def.card ? 'ignored' : 'won');
    }
    return this.result ? { id: this.at, result: this.result } : null;
  }
}

/** The stage for a live situation of the chart, or null. */
export function makeStage(id: string, sit: string | null, w: World, place?: { x: number; z: number }): Stage | null {
  const def = sit ? SITUATION_BY_ID[sit] : undefined;
  return def ? new Stage(def, id, w, place) : null;
}
