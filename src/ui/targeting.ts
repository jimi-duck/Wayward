import { replay } from './replay';
import { angleDelta, clamp } from '../core/math';
import type { Sector } from '../render/sector';
import type { Boss } from '../sim/bosses';
import { ENCOUNTERS } from '../sim/encounters';
import { alienBonus, alienLabel, cloaked, type Alien } from '../sim/enemies';
import type { Bulwark, Rock } from '../sim/field';
import { LOOSE, POWER_LABEL } from '../sim/pickups';
import type { PowerKind } from '../sim/events';
import { BOLT_ELEVATE_CONE, PX } from '../sim/tuning';
import type { World } from '../sim/world';
import { BEHIND, guideTarget, IDENT_RANGE, threats } from '../sim/guide';
import type { NavSym } from '../sim/nav';
import { lessonOf } from '../sim/tutor';
import { NEON_CSS } from './colors';
import { t as tr } from '../i18n';
import { lockLifted } from '../sim/postjump';
import { siteTags, TAG_R } from '../sim/sitetags';
import { DEN_BOUNTY, DEN_ID, type Den } from '../sim/den';

// ── targeting, in the world ───────────────────────────────────────────────
// What the targeting computer is looking at, drawn where it is:
//   the gunsight · where the lasers go; it lights, and the target shows a
//                  centre mark, when a lance fired now would hit
//   the target   · the torpedo lock if there is one; otherwise the hull or
//                  the rock nearest the line of fire (hulls count closer).
//                  Brackets that close in on a new target, a scan line, the
//                  range under it, and a readout beside it: what it is, its
//                  integrity, and for rock what breaking it yields
//   marks        · brackets on every other hull in view (amber for elites),
//                  the capital ship by name, the nearest krail-rich or
//                  rock, repairs and boosters to go and get, the
//                  objective. Only the things worth flying to get a word.
//   pointers     · the capital ship and the objective, pinned to the edge
//                  when they are off screen; a small chevron for each hull
//                  out of view, in its faction's colour, brighter the closer
//                  it is, blinking when one is close behind; a red arc
//                  on the edge for homing fire closing from out of view

type Kind = 'hull' | 'boss' | 'rock' | 'den';

interface Pick { kind: Kind; id: number; x: number; y: number; z: number; r: number; ref: Alien | Boss | Bulwark | Den; }

/** A rebooting or opening Jump Gate's countdown on its marker and pointer: " · opens in 1:23" ('' for any other place). */
const gateClock = (world: World, kind: string): string => {
  const g = kind === 'lane' ? world.gateTimer : null;
  return g ? ` · ${tr('opens in {t}', { t: `${Math.floor(g.left / 60)}:${String(g.left % 60).padStart(2, '0')}` })}` : '';
};

const MAX_MARKS = 18;
/** Chevrons for hulls out of view, and how far out they reach. */
const MAX_THREATS = 10;
const THREAT_RANGE = 110;
/** Arcs for homing fire out of view, and how far out a homing shot is shown. */
const MAX_INCOMING = 4;
const INCOMING_RANGE = 70;
/** A new candidate must beat the current target by this much to take over. */
const STICKY = 1.25;
/** A rock is picked after it has stayed this long (s) within ROCK_CONE of the nose and in laser range. */
const ROCK_DWELL = 1.6;
const ROCK_CONE = 0.3;
/** Deposits and pickups are marked inside this range. */
const NEAR = 80;
/** A place that is not the lead is named only inside this range (1.5 km). */
const SIDE_NAMED = 150;
/** A neutral hull is named inside this range. */
const TRADER = 200;
/** In the Story a place's second line shows inside this range only. */
const SITE_LINE = 110;

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const metres = (u: number) => Math.round(u / PX);
export const range = (u: number) => (metres(u) >= 1000 ? `${(metres(u) / 1000).toFixed(1)} km` : `${metres(u)} m`);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Set a node's text only when it changed. */
function text(el: HTMLElement, t: string): void {
  if (el.textContent !== t) el.textContent = t;
}

/** The last value written to each inline style property, so a frame that changes nothing writes nothing. */
const written = new WeakMap<HTMLElement, Map<string, string>>();
/** Set an inline style property (a custom property, transform or opacity) only when it changed. */
function css(el: HTMLElement, k: string, v: string): void {
  let m = written.get(el);
  if (!m) written.set(el, (m = new Map()));
  if (m.get(k) === v) return;
  m.set(k, v);
  el.style.setProperty(k, v);
}

export class Targeting {
  /** The current target's id, for the radar, and what it is, for the mode line. */
  target: number | null = null;
  targetKind: Kind | null = null;

  private readonly marks: HTMLSpanElement[] = [];
  private readonly threats: HTMLElement[] = [];
  /** Red arcs on the edge for homing fire closing from off screen. */
  private readonly incoming: HTMLElement[] = [];
  private readonly markState: Array<{ cls: string; t: string; side: string; drop: number }> = [];
  /** Pointers drawn this frame, to keep their words apart. */
  private ptrs: Array<{ el: HTMLElement; x: number; y: number; pri: boolean; crowd?: boolean }> = [];
  private readonly box = $('tgt');
  private readonly ret = $('reticle');
  private readonly card = $('tgt-card');
  private lockedNow = false;
  /** How long each breakable rock has sat in the middle of the view (s). */
  private readonly rockT = new Map<number, number>();
  private cardClock = 1;
  private w = 1;
  private h = 1;
  /** Screen boxes the readout must not slide under: the systems panel and the scope. */
  private avoid: DOMRect[] = [];

  constructor() {
    const host = $('marks');
    for (let i = 0; i < MAX_MARKS; i++) {
      const s = document.createElement('span');
      s.className = 'm';
      s.hidden = true;
      host.append(s);
      this.marks.push(s);
      this.markState.push({ cls: 'm', t: '', side: '', drop: 0 });
    }
    const th = $('threats');
    for (let i = 0; i < MAX_THREATS; i++) {
      const d = document.createElement('div');
      d.className = 'thr';
      d.hidden = true;
      d.append(document.createElement('i'), document.createElement('b'));
      th.append(d);
      this.threats.push(d);
    }
    for (let i = 0; i < MAX_INCOMING; i++) {
      const d = document.createElement('div');
      d.className = 'inc';
      d.hidden = true;
      d.append(document.createElement('i'));
      th.append(d);
      this.incoming.push(d);
    }
  }

  /** Note where the fixed HUD blocks sit, so the target's readout keeps clear of them. */
  layout(blocks: HTMLElement[]): void {
    this.avoid = blocks.map((b) => b.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
  }

  update(world: World, sector: Sector, dt: number): void {
    const s = sector.shipNow;
    this.w = innerWidth;
    this.h = innerHeight;
    const live = world.alive && world.phase !== 'over';

    // the gunsight, thirty units ahead on the plane
    const ahead = live ? sector.project(s.x + Math.cos(s.heading) * 30, 0.4, s.z - Math.sin(s.heading) * 30) : null;
    this.ret.style.display = ahead ? '' : 'none';
    if (ahead) css(this.ret, 'transform', `translate(${ahead.x.toFixed(1)}px, ${ahead.y.toFixed(1)}px)`);

    // time the breakable rock that sits in the middle of the view in laser range; one that leaves it starts again
    const reach = world.stats.laserSpeed * world.stats.laserLife;
    for (const b of world.field.bulwarks) {
      const dx = b.x - s.x, dz = b.z - s.z, d = Math.hypot(dx, dz) - b.r;
      const mid = live && (b.pinned || b.hp < b.maxHp) && d < reach && Math.abs(angleDelta(s.heading, Math.atan2(-dz, dx))) < ROCK_CONE + b.r / Math.max(1, d + b.r);
      if (mid) this.rockT.set(b.id, (this.rockT.get(b.id) ?? 0) + dt); else if (this.rockT.has(b.id)) this.rockT.delete(b.id);
    }
    const t = live ? this.pick(world, s.x, s.z, s.heading) : null;
    this.target = t ? t.id : null;
    this.targetKind = t ? t.kind : null;
    const arc = !!t && this.inArc(world, t, s.x, s.z, s.heading);
    this.ret.classList.toggle('on', arc);
    this.drawTarget(world, sector, t, arc, dt);
    this.drawMarks(world, sector, t, live);
    this.drawPointers(world, sector, live);
    this.drawThreats(world, sector, live);
  }

  // ── choosing the target ─────────────────────────────────────────────────

  private pick(world: World, x: number, z: number, heading: number): Pick | null {
    const boss = world.command.boss;
    const bossPick = (b: Boss): Pick => ({ kind: 'boss', id: b.id, x: b.x, y: b.y, z: b.z, r: b.r, ref: b });
    const hullPick = (a: Alien): Pick => ({ kind: 'hull', id: a.id, x: a.x, y: a.y, z: a.z, r: a.r, ref: a });
    const bossOk = !!boss && !boss.leaving && boss.cloak < 0.5;
    const den = world.den && world.den.seen && world.den.state !== 'moving' ? world.den : null;
    const denPick = (d: Den): Pick => ({ kind: 'den', id: DEN_ID, x: d.x, y: 0, z: d.z, r: 12, ref: d });

    // the torpedo lock, when the bay is fitted
    this.lockedNow = world.lock !== null && world.stats.torpedoes;
    if (this.lockedNow) {
      if (bossOk && boss!.id === world.lock) return bossPick(boss!);
      if (den && world.lock === DEN_ID) return denPick(den);
      const al = world.aliens.find((a) => a.id === world.lock && !cloaked(a));
      if (al) return hullPick(al);
      this.lockedNow = false;
    }

    // otherwise the best hull toward the nose; loose rock is never a target, a breakable one (a relay's buried rock, or any bulwark she has hurt) is, after the hulls
    const story = world.mode === 'breakout';
    const scoreOf = (p: Pick): number => {
      const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz);
      const off = Math.abs(angleDelta(heading, Math.atan2(-dz, dx)));
      if (off > 1.1) return Infinity;
      // what is shooting at her comes first: a boss, then a hull that is fighting; a bystander (civilian, patrol, a hull
      // that has not turned on her) or a rock counts further off, so the brackets never jump to a trader in front of a raider
      const calm = p.kind === 'hull' && !world.committed(p.ref as Alien);
      // the Story brackets a bystander only close by: a far trader is the radar's, not a second mark on screen (review 2026-12-18)
      if (calm && story && d > IDENT_RANGE) return Infinity;
      return d * (1 + off * 1.5) * (p.kind === 'boss' ? 0.6 : p.kind === 'rock' ? 1.6 : calm ? 2.2 : 1);
    };
    const candidates: Pick[] = [];
    // a friendly hull (traffic, a job's fleet) is only named when nothing else is in view to aim at
    const friends: Pick[] = [];
    // (whoever came to the last gate has their name over them already, and nothing hurts them: sim/gathering.ts)
    for (const a of world.aliens) if (!cloaked(a) && !world.gathering?.owns(a)) (world.friendly(a) ? friends : candidates).push(hullPick(a));
    if (den) candidates.push(denPick(den));
    if (bossOk && !boss!.arriving) candidates.push(bossPick(boss!));
    if (!candidates.some((p) => scoreOf(p) < Infinity)) candidates.push(...friends);
    // a rock is only picked once it has sat in the middle of the view a while, and only when no hull is in view to pick instead
    const hulls = candidates.length;
    for (const b of world.field.bulwarks) {
      if (!(b.pinned || b.hp < b.maxHp)) continue;
      if ((this.rockT.get(b.id) ?? 0) >= ROCK_DWELL || (b.id === this.target && this.targetKind === 'rock' && scoreOf({ kind: 'rock', id: b.id, x: b.x, y: 0, z: b.z, r: b.r, ref: b }) < Infinity)) candidates.push({ kind: 'rock', id: b.id, x: b.x, y: 0, z: b.z, r: b.r, ref: b });
    }
    if (hulls > 0 && candidates.some((p) => p.kind !== 'rock' && scoreOf(p) < Infinity)) for (let i = candidates.length - 1; i >= 0; i--) if (candidates[i]!.kind === 'rock') candidates.splice(i, 1);
    let best: Pick | null = null, bestScore = Infinity, keep: Pick | null = null, keepScore = Infinity;
    for (const p of candidates) {
      const sc = scoreOf(p);
      if (sc < bestScore) { bestScore = sc; best = p; }
      if (p.id === this.target) { keep = p; keepScore = sc; }
    }
    // hold on to the current target unless something is clearly better
    if (keep && keepScore < Infinity && keepScore <= bestScore * STICKY) return keep;
    return best;
  }

  /** Would a lance fired now hit it? The gunnery computer lifts lances onto hulls in a narrow cone. */
  private inArc(world: World, t: Pick, x: number, z: number, heading: number): boolean {
    const dx = t.x - x, dz = t.z - z, d = Math.hypot(dx, dz);
    if (d > world.stats.laserSpeed * world.stats.laserLife || d < 0.5) return false;
    const off = Math.abs(angleDelta(heading, Math.atan2(-dz, dx)));
    return off < BOLT_ELEVATE_CONE + t.r / d;
  }

  // ── the target: brackets, range, readout ────────────────────────────────
  // Brackets close round it with its health as a thin bar and its range
  // under them: that is all a rock needs. A hostile hull also gets the
  // upper-centre card (what it is, whose, what it is worth).

  private drawTarget(world: World, sector: Sector, t: Pick | null, arc: boolean, dt: number): void {
    const el = this.box;
    const c = t ? sector.project(t.x, t.y, t.z) : null;
    const top = t && c ? sector.project(t.x, t.y + t.r, t.z) : null;
    const card = this.card;
    // the readout is the HUD's upper-centre card: it follows the target, not the brackets on screen
    card.classList.toggle('on', !!t);
    card.classList.toggle('locked', !!t && this.lockedNow);
    if (!t || !c || !top || c.x < -40 || c.y < -40 || c.x > this.w + 40 || c.y > this.h + 40) {
      el.classList.toggle('on', false);
      if (el.dataset.id) el.dataset.id = '';
      if (t) this.drawCard(world, t, dt);
      return;
    }
    // a new target: the brackets close in and a scan line runs down it; a new lock: they snap
    const fresh = el.dataset.id !== String(t.id);
    const wasLocked = el.classList.contains('locked');
    el.classList.toggle('on', true);
    el.classList.toggle('locked', this.lockedNow);
    el.classList.toggle('arc', arc);
    if (fresh) {
      el.dataset.id = String(t.id);
      this.retrigger(el, 'acq', 'lockon');
      this.cardClock = 1;
    } else if (this.lockedNow && !wasLocked) this.retrigger(el, 'lockon', 'acq');

    // close round what it is: small things a readable box, big things one that never swallows the view
    const half = clamp(Math.abs(c.y - top.y) * 1.15, 12, Math.min(46, this.h * 0.08));
    css(el, '--h', `${half.toFixed(0)}px`);
    css(el, 'transform', `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px)`);
    // near the right edge the readout moves to the brackets' left, so it is not cut off
    el.classList.toggle('flip', c.x > this.w - half - 150);
    // under a HUD plate (the hull bars, the alert) the readout would only collide: the card above keeps the facts
    el.classList.toggle('quiet', this.underHud(c.x - half - 120, c.y - half - 8, c.x + half + 120, c.y + half + 24));
    const s = world.ship;
    const d = Math.hypot(t.x - s.x, t.y, t.z - s.z);
    const alt = t.y > 1 ? ` · ▲ ${metres(t.y)} m` : t.y < -1 ? ` · ▼ ${metres(-t.y)} m` : '';
    text($('tgt-d'), `${range(d)}${alt}`);

    this.drawCard(world, t, dt);
  }

  /** The target's readout: what it is, what it is worth, how much of it is left. */
  private drawCard(world: World, t: Pick, dt: number): void {
    // the readout changes slowly; ten times a second is plenty
    this.cardClock += dt;
    if (this.cardClock < 0.1) return;
    this.cardClock = 0;
    let name = '', sub = '', intK = tr('Hull'), hp = 1, cls = '';
    let errand = '';
    this.card.classList.toggle('unk', false);
    if (t.kind === 'hull') {
      const a = t.ref as Alien;
      if (Math.hypot(a.x - world.ship.x, a.z - world.ship.z) > IDENT_RANGE) {
        // too far to make out: nothing of what it is, whose or how it fares
        const unk = Math.hypot(t.x - world.ship.x, t.y, t.z - world.ship.z);
        text($('tgt-name'), tr('Unknown contact'));
        const u = `<b>${range(unk)}</b> · ${tr('Unidentified')}`;
        const ue = $('tgt-sub');
        if (ue.innerHTML !== u) ue.innerHTML = u;
        text($('tgt-int-k'), `${intK}:`);
        css($('tgt-int'), '--v', '1');
        css($('tgt-hp'), '--v', '1');
        text($('tgt-int-v'), '—');
        this.card.classList.toggle('unk', true);
        $('tgt-errand').hidden = true;
        for (const k of ['elite', 'friendly', 'boss', 'neutral']) { this.box.classList.toggle(k, k === 'neutral'); this.card.classList.toggle(k, k === 'neutral'); }
        return;
      }
      // a scene's civilian hull, or one of the trade (sim/traffic.ts): by the name on its hull
      name = (a.civil || world.traffic?.owns(a)) && a.ward?.tag ? tr(a.ward.tag) : tr(alienLabel(a));
      // working traffic is nobody's bounty, nor a scene's civilian hull: it reads as a civilian hull, in the friendly colour
      const civil = (!!world.traffic?.owns(a) || !!a.civil) && !!a.ward;
      const patrol = !civil && !!world.traffic?.isPatrol(a);
      if (civil && a.ward?.errand) errand = a.ward.errand;
      sub = civil ? `<b>${tr('Civilian')}</b> · ${tr('Not hostile')}` : patrol ? `<b>${tr('Custody')}</b> · ${tr('Routine check')}` : `<b>${tr(cap(a.faction))}</b> · +${alienBonus(a)}`;
      hp = a.hp / a.maxHp;
      if (a.elite) cls = 'elite';
      else if (a.kind === 'freighter' || civil) cls = 'friendly';
      // red is for a hull that is attacking you: anything else in sight is grey
      else if (!world.committed(a)) cls = 'neutral';
    } else if (t.kind === 'rock') {
      // a breakable rock: how much of it is left, and why it matters
      const b = t.ref as Bulwark;
      name = tr(b.pinned ? 'Sentinel rock' : 'Rock');
      sub = b.pinned ? tr('Break it to reactivate the Sentinel') : tr('Keep firing to break it');
      intK = tr('Rock');
      hp = b.hp / b.maxHp;
    } else if (t.kind === 'den') {
      // the raider den: a hull of its own, with its integrity and what it is worth
      const dn = t.ref as Den;
      name = tr('Raider den');
      sub = `<b>${tr('Gang')}</b> · +${DEN_BOUNTY}`;
      hp = dn.hp / dn.maxHp;
    } else if (t.kind === 'boss') {
      const b = t.ref as Boss;
      name = tr(b.name);
      sub = `<b>${tr('{f} capital', { f: tr(cap(b.faction)) })}</b> · ${tr('phase')} ${b.phase + 1}/3`;
      hp = b.hp / b.maxHp;
    }
    // how far: the brackets carry it on screen, the card everywhere
    const d = Math.hypot(t.x - world.ship.x, t.y, t.z - world.ship.z);
    sub = `<b>${range(d)}</b> · ${sub}`;
    text($('tgt-name'), name);
    const errEl = $('tgt-errand');
    if (errEl.hidden !== !errand) errEl.hidden = !errand;
    text(errEl, errand);
    const subEl = $('tgt-sub');
    if (subEl.innerHTML !== sub) subEl.innerHTML = sub;
    text($('tgt-int-k'), `${intK}:`);
    const v = clamp(hp, 0, 1);
    css($('tgt-int'), '--v', v.toFixed(2));
    css($('tgt-hp'), '--v', v.toFixed(2));
    text($('tgt-int-v'), `${Math.round(v * 100)}%`);
    if (t.kind === 'boss') cls = 'boss';
    const card = this.card;
    for (const k of ['elite', 'friendly', 'boss', 'neutral']) {
      const on = cls.split(' ').includes(k);
      this.box.classList.toggle(k, on);
      card.classList.toggle(k, on);
    }
  }

  /** Play `on`'s CSS animation from the start, `off`'s taken away (ui/replay.ts: no forced layout). */
  private retrigger(el: HTMLElement, on: string, off: string): void {
    replay(el, on, off);
  }

  // ── marks ───────────────────────────────────────────────────────────────

  private drawMarks(world: World, sector: Sector, t: Pick | null, live: boolean): void {
    let n = 0;
    const s = world.ship;
    // the one thing to go to now is yellow; every other mark is blue
    const les0 = live ? lessonOf(world) : null;
    const lead = live && !les0 ? guideTarget(world) : null;
    const primary = (x: number, z: number): boolean => (les0 ? !!les0.mark && les0.mark.x === x && les0.mark.z === z : !!lead && Math.abs(lead.x - x) < 0.5 && Math.abs(lead.z - z) < 0.5);
    /** Label boxes already placed this frame: a later label takes another side, or goes, rather than print over one. */
    const placed: Array<{ l: number; r: number; t: number; b: number }> = [];
    const put = (x: number, y: number, z: number, cls: string, label0: string) => {
      let label = label0;
      if (n >= MAX_MARKS) return;
      const p = sector.project(x, y, z);
      if (!p || p.x < 8 || p.y < 8 || p.x > this.w - 8 || p.y > this.h - 8) return;
      const m = this.marks[n]!, st = this.markState[n]!;
      n++;
      let side = '', drop = 0;
      if (label) {
        // the label's rough box on each side in turn: beside a hexagon (right, left, above, below), under anything else
        const lines = label.split('\n'), w = Math.max(...lines.map((l) => l.length)) * 7.5 + 4, hh = lines.length * 15 + 2;
        const beside = cls.includes('dia') || cls.includes('tag');
        const tries = beside
          ? [['', p.x + 12, p.y - hh / 2], ['l', p.x - 12 - w, p.y - hh / 2], ['u', p.x - w / 2, p.y - 18 - hh], ['d', p.x - w / 2, p.y + 18]] as const
          : [['', p.x - w / 2, p.y + 8]] as const;
        const free = tries.find(([, x0, y0]) => x0 > 4 && x0 + w < this.w - 4 && !this.avoid.some((r) => !(x0 + w < r.left || x0 > r.right || y0 + hh < r.top || y0 > r.bottom))
          && !placed.some((q) => !(x0 + w < q.l || x0 > q.r || y0 + hh < q.t || y0 > q.b)));
        // (a name that has to be read: where the HUD is over its ship, as it is on a phone, it goes under the block)
        const under = !free && cls.includes('must') ? this.belowHud(p.x - w / 2, p.y + 18, w, hh) : null;
        if (under !== null) { side = 'd'; drop = Math.round(under - p.y - 18); placed.push({ l: p.x - w / 2, r: p.x + w / 2, t: under, b: under + hh }); }
        else if (free) { side = free[0]; placed.push({ l: free[1], r: free[1] + w, t: free[2], b: free[2] + hh }); } else label = '';
      }
      if (st.cls !== cls) { st.cls = cls; m.className = cls; }
      if (st.t !== label) { st.t = label; m.dataset.t = label; }
      if (st.side !== side) { st.side = side; if (side) m.dataset.side = side; else delete m.dataset.side; }
      if (st.drop !== drop) { st.drop = drop; m.style.setProperty('--drop', `${drop}px`); }
      m.hidden = false;
      css(m, 'transform', `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`);
    };
    // the Story keeps fewer, quieter marks (owner, 4 December 2026): one course diamond, names without second lines, no far brackets
    const story = world.mode === 'breakout';
    if (live) {
      // the objective first: it must never be crowded out
      const les = lessonOf(world);
      if (les?.mark) put(les.mark.x, 0.5, les.mark.z, 'm dia obj pri', `${tr(les.mark.name)}\n${range(Math.hypot(les.mark.x - s.x, les.mark.z - s.z))}`);
      // the yellow one is placed first, so its words are never the ones that give way
      const e = world.encounter;
      const ev = e && !e.done && (e.dormant || e.id === 'distress' || e.id === 'derelict' || e.id === 'anomaly' || e.id === 'convoy' || e.id === 'scene') ? e : null;
      const putEvent = () => { if (ev) put(ev.x, 0.5, ev.z, primary(ev.x, ev.z) ? 'm dia obj pri' : 'm dia obj', `${tr(ev.label ?? ENCOUNTERS[ev.id].name)}\n${range(Math.hypot(ev.x - s.x, ev.z - s.z))}`); };
      if (ev && primary(ev.x, ev.z)) putEvent();
      // the Breakout's places, when they are in view
      if (world.bk && !les) {
        const here = [...world.seenPlaces()].sort((p, q) => Number(primary(q.x, q.z)) - Number(primary(p.x, p.z)));
        for (const wp of here) {
          const d = Math.hypot(wp.x - s.x, wp.z - s.z);
          // near, a depot or the audit dock names itself on its own model (sim/sitetags.ts), so the berth mark only shows the way in
          if (!story && d < TAG_R && ((wp.kind === 'port' && !world.bk.def.first) || (wp.kind === 'audit' && !lockLifted(world.flags)))) { put(wp.x, 0.5, wp.z, 'm dia obj far', ''); continue; }
          // one target (owner, 22 November 2026): the lead is named in the goal colour; every other place is a small quiet mark, named only close by
          const pri = primary(wp.x, wp.z);
          // the Story (the owner's HUD & Navigation brief): the course has a diamond bracket and its range under it; every other place is its symbol alone, named close by
          // one marker at a time (review 2026-12-18): another place shows only close by, named; far off it is the radar's and the edge's
          if (story) { if (pri) put(wp.x, 0.5, wp.z, 'm dia obj far pri crs', `${range(d)}${gateClock(world, wp.kind)}`); else if (d < SIDE_NAMED) put(wp.x, 0.5, wp.z, `m dia obj far side s-${symAt(world, wp)}`, tr(wp.name)); continue; }
          put(wp.x, 0.5, wp.z, pri ? 'm dia obj far pri' : 'm dia obj far side', pri || d < SIDE_NAMED ? `${tr(wp.name)}\n${range(d)}${gateClock(world, wp.kind)}` : '');
        }
      }
      if (ev && !primary(ev.x, ev.z)) putEvent();
      // the built places near you: what each is, and what it does for you now
      if (!les) for (const tg of siteTags(world)) {
        // in the Story a place is named in words alone, its second line only close by: the symbol is already on it
        if (story) { put(tg.x, tg.y, tg.z, `m tag site bare${tg.warn ? ' warn' : ''}${tg.must ? ' must' : ''}`, tg.line && Math.hypot(tg.x - s.x, tg.z - s.z) < SITE_LINE ? `${tg.name}\n${tg.line}` : tg.name); continue; }
        put(tg.x, tg.y, tg.z, tg.warn ? 'm tag site warn' : 'm tag site', `${tg.name}\n${tg.line}`);
      }
      const boss = world.command.boss;
      if (boss && !boss.leaving && boss.cloak < 0.5 && boss.id !== t?.id) put(boss.x, boss.y, boss.z, 'm cap', tr(boss.name));
      // things to go and get
      for (const p of world.pickups) {
        if (LOOSE.has(p.kind)) continue;
        if (Math.hypot(p.x - s.x, p.z - s.z) > NEAR) continue;
        put(p.x, 0.4, p.z, 'm dia', tr(p.kind === 'repair' ? 'Hull repair' : POWER_LABEL[p.kind as PowerKind]));
      }
      // the nearest krail-rich rock: a deposit worth the detour
      let dep: Rock | null = null, depD = NEAR;
      for (const r of world.field.rocks) {
        if (r.kind !== 'rich' || r.id === t?.id || (les?.mark && r.id === world.tutor?.rockId)) continue;
        const d = Math.hypot(r.x - s.x, r.z - s.z);
        if (d < depD) { depD = d; dep = r; }
      }
      if (dep) put(dep.x, dep.r + 0.6, dep.z, 'm dia dep', story ? '' : tr('Mineral deposit\nRich · Cyrite'));
      // a neutral hull in reach gets its name and distance, quietly: the nearest one only
      let trader: Alien | null = null, trD = TRADER;
      for (const a of world.aliens) {
        // (the friends at the last gate have their names over them as they come: sim/sitetags.ts)
        if ((a.kind !== 'freighter' && !a.ward) || cloaked(a) || a.id === t?.id || world.gathering?.owns(a)) continue;
        const d = Math.hypot(a.x - s.x, a.z - s.z);
        if (d < trD) { trD = d; trader = a; }
      }
      if (trader) {
        // its name, and what it is about (bound in to the port, working the seam, clearing out of a fight)
        const name = tr(trader.ward ? trader.ward.tag : alienLabel(trader)), errand = trader.ward?.errand ? `\n${trader.ward.errand}` : '';
        put(trader.x, trader.y, trader.z, 'm tag', story ? `${name}${errand}` : `${name}${errand}\n${range(trD)}`);
      }
      // every other hull: brackets only, amber for an elite
      for (const a of world.aliens) {
        if (cloaked(a) || a.id === t?.id || a === trader) continue;
        const quiet = Math.hypot(a.x - s.x, a.z - s.z) > IDENT_RANGE || !world.committed(a);
        // in the Story only a hull that has come for you is bracketed; the radar keeps the rest
        if (story && quiet) continue;
        put(a.x, a.y, a.z, quiet ? 'm neutral' : a.elite ? 'm elite' : 'm', '');
      }
    }
    for (; n < MAX_MARKS; n++) if (!this.marks[n]!.hidden) this.marks[n]!.hidden = true;
  }

  // ── pointers on the edge ────────────────────────────────────────────────

  private drawPointers(world: World, sector: Sector, live: boolean): void {
    const s = sector.shipNow;
    const bk = world.bk;
    const lesson = live && !!lessonOf(world);
    const lead = live && !lesson ? guideTarget(world) : null;
    const isLead = (x: number, z: number) => !!lead && Math.abs(lead.x - x) < 0.5 && Math.abs(lead.z - z) < 0.5;
    this.ptrs = [];
    const storyNav = !!bk && world.mode === 'breakout';
    if (bk && !bk.port) $('ptr-port').classList.toggle('on', false);
    for (const wp of world.seenPlaces()) {
      if (wp.kind === 'audit' && lockLifted(world.flags)) continue;
      // a hub system's points of interest have their own small pointers, below
      if (wp.kind === 'poi') continue;
      const id = wp.kind === 'lane' ? 'ptr-lane' : wp.kind === 'audit' ? 'ptr-audit' : wp.kind === 'yard' ? 'ptr-yard' : wp.kind === 'relay' ? 'ptr-relay' : wp.kind === 'story' ? 'ptr-story' : 'ptr-port';
      // the Story: a symbol and an arrow; the course's range under it, no words (the owner's HUD & Navigation brief)
      const dd = range(Math.hypot(wp.x - s.x, wp.z - s.z));
      this.pointer($(id), $(`${id}-t`), sector, s.x, s.z, s.heading, live && !lesson ? { x: wp.x, y: 0.5, z: wp.z } : null,
        storyNav ? (isLead(wp.x, wp.z) ? `${dd}${gateClock(world, wp.kind)}` : '') : `${tr(wp.name)} · ${dd}${gateClock(world, wp.kind)}`);
      symTag($(id), storyNav ? symAt(world, wp) : null);
      $(id).classList.toggle('pri', isLead(wp.x, wp.z));
      // one target: the lead's pointer has words; another place's is a small quiet arrow
      $(id).classList.toggle('side', !!lead && !isLead(wp.x, wp.z));
    }
    // a hub system's points of interest (content/hubs.ts): one small quiet arrow each, the scan's word or the name, and the range
    const pois = bk ? world.seenPlaces().filter((p) => p.kind === 'poi') : [];
    for (let k = 0; k < 3; k++) {
      const wp = pois[k], id = `ptr-poi-${k}`;
      this.pointer($(id), $(`${id}-t`), sector, s.x, s.z, s.heading, wp && live && !lesson ? { x: wp.x, y: 0.5, z: wp.z } : null, wp ? (storyNav ? (isLead(wp.x, wp.z) ? range(Math.hypot(wp.x - s.x, wp.z - s.z)) : '') : `${tr(wp.name)} · ${range(Math.hypot(wp.x - s.x, wp.z - s.z))}`) : '');
      symTag($(id), storyNav && wp ? symAt(world, wp) : null);
      $(id).classList.toggle('pri', !!wp && isLead(wp.x, wp.z));
    }
    if (bk && lockLifted(world.flags)) $('ptr-audit').classList.toggle('on', false);
    if (!bk || !world.seenPlaces().some((p) => p.kind === 'yard')) $('ptr-yard').classList.toggle('on', false);
    if (!bk || !world.seenPlaces().some((p) => p.kind === 'relay')) $('ptr-relay').classList.toggle('on', false);
    if (!bk || !world.seenPlaces().some((p) => p.kind === 'story')) $('ptr-story').classList.toggle('on', false);
    if (!bk) { $('ptr-lane').classList.toggle('on', false); $('ptr-port').classList.toggle('on', false); $('ptr-audit').classList.toggle('on', false); }
    const boss = world.command.boss;
    const showBoss = live && !!boss && !boss.leaving && boss.cloak < 0.5;
    // (Calloway's ship, in sight where the two of them meet, takes the capital's pointer when there is no boss, until she stands aside: sim/patience.ts)
    const pat = live && !showBoss && !world.patience?.aside ? world.patience : null;
    this.pointer($('ptr-cap'), $('ptr-cap-t'), sector, s.x, s.z, s.heading, showBoss ? boss! : pat ? { x: pat.x, y: 0.5, z: pat.z } : null,
      showBoss ? `${tr(boss!.name)} · ${range(Math.hypot(boss!.x - s.x, boss!.z - s.z))}` : pat ? `${tr(pat.label ?? 'The Patience · watching')} · ${range(Math.hypot(pat.x - s.x, pat.z - s.z))}` : '');
    // the contact at Northfold: only where it points when it is off the screen, in white, with no hull to name
    const gh = live ? world.ghost : null;
    this.pointer($('ptr-unk'), $('ptr-unk-t'), sector, s.x, s.z, s.heading, gh ? { x: gh.x, y: 0.5, z: gh.z } : null, gh ? tr('Unknown · no ID signal · keeping its distance') : '');
    const e = world.encounter;
    const les = live ? lessonOf(world) : null;
    const showObj = live && !!e && !e.done && e.r > 0;
    const pt = les?.mark ? { x: les.mark.x, y: 0.5, z: les.mark.z, name: les.mark.name } : showObj ? { x: e!.x, y: 0.5, z: e!.z, name: e!.label ?? ENCOUNTERS[e!.id].name } : null;
    this.pointer($('ptr-obj'), $('ptr-obj-t'), sector, s.x, s.z, s.heading, pt,
      pt ? `${tr(pt.name)} · ${range(Math.hypot(pt.x - s.x, pt.z - s.z))}` : '');
    $('ptr-obj').classList.toggle('pri', !!pt && (!!les?.mark || isLead(pt.x, pt.z)));
    // two pointers on nearly one bearing: the yellow one keeps its words, the other keeps its arrow
    const on = this.ptrs;
    for (const p of on) p.pri = p.el.classList.contains('pri');
    for (let i = 0; i < on.length; i++) for (let j = i + 1; j < on.length; j++) {
      if (Math.hypot(on[i]!.x - on[j]!.x, on[i]!.y - on[j]!.y) > 90) continue;
      const loser = on[j]!.pri && !on[i]!.pri ? on[i]! : on[j]!;
      loser.crowd = true;
    }
    // attributes only when they change: a write each frame is work for the page (and for any extension watching it)
    for (const p of on) p.el.toggleAttribute('data-crowd', !!p.crowd);
  }

  /** Hulls out of view: the most pressing first (armed and near, then what you cannot see), each pinned to the edge along its bearing. */
  private drawThreats(world: World, sector: Sector, live: boolean): void {
    const m = 30;
    let n = 0;
    if (live) {
      const out = threats(world, 24).filter((f) => {
        const a = world.aliens.find((x) => x.id === f.id)!;
        const p = sector.project(a.x, a.y, a.z);
        return !p || p.x < 0 || p.y < 0 || p.x > this.w || p.y > this.h;
      });
      const cx = this.w / 2, cy = this.h / 2;
      let first = true;
      for (const f of out) {
        if (n >= MAX_THREATS) break;
        const a = world.aliens.find((x) => x.id === f.id)!;
        const dx = -Math.sin(f.rel), dy = -Math.cos(f.rel);
        const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(dx)), (cy - m - 30) / Math.max(1e-3, Math.abs(dy)));
        const el = this.threats[n++]!;
        const top = first && !f.friendly;
        if (top) first = false;
        el.hidden = false;
        const cls = `thr${a.elite ? ' elite' : ''}${top ? ' top' : ''}${f.dist < 30 && Math.abs(f.rel) > BEHIND ? ' close' : ''}`;
        if (el.className !== cls) el.className = cls;
        css(el, '--pc', f.friendly ? 'var(--cy)' : NEON_CSS[a.faction]);
        css(el, '--a', `${((Math.atan2(dy, dx) * 180) / Math.PI + 45).toFixed(0)}deg`);
        css(el, 'opacity', clamp(1.25 - f.dist / THREAT_RANGE, 0.45, 1).toFixed(2));
        css(el, 'transform', `translate(${(cx + dx * k).toFixed(1)}px, ${(cy + dy * k).toFixed(1)}px)`);
        // the pressing one says how far; the label flips inward at the edges so it never leaves the screen
        const lab = el.lastElementChild as HTMLElement;
        text(lab, top ? range(f.dist) : '');
        css(lab, '--ly', dy > 0.6 ? '-22px' : '12px');
      }
    }
    for (; n < MAX_THREATS; n++) if (!this.threats[n]!.hidden) this.threats[n]!.hidden = true;
    this.drawIncoming(world, sector, live);
  }

  /**
   * Homing fire closing on the ship from out of view (plasma that steers, a missile): a short red arc on the edge along its
   * bearing, pulsing, stronger the nearer it is. It goes as soon as the shot is on screen, turns away or is gone.
   */
  private drawIncoming(world: World, sector: Sector, live: boolean): void {
    let n = 0;
    if (live && world.alive) {
      const s = sector.shipNow, cx = this.w / 2, cy = this.h / 2, m = 34;
      for (const b of world.shots) {
        if (n >= MAX_INCOMING) break;
        if (!(b.seek > 0 || b.from === 'tutor-missile')) continue;
        const dx = s.x - b.x, dz = s.z - b.z, d = Math.hypot(dx, dz);
        if (d > INCOMING_RANGE || d < 1e-3 || b.vx * dx + b.vz * dz <= 0) continue;
        const p = sector.project(b.x, b.y, b.z);
        if (p && p.x > 0 && p.y > 0 && p.x < this.w && p.y < this.h) continue;
        const rel = angleDelta(s.heading, Math.atan2(-(b.z - s.z), b.x - s.x));
        const ux = -Math.sin(rel), uy = -Math.cos(rel);
        const k = Math.min((cx - m) / Math.max(1e-3, Math.abs(ux)), (cy - m) / Math.max(1e-3, Math.abs(uy)));
        const el = this.incoming[n++]!;
        el.hidden = false;
        css(el, 'transform', `translate(${(cx + ux * k).toFixed(1)}px, ${(cy + uy * k).toFixed(1)}px)`);
        css(el, '--a', `${((Math.atan2(uy, ux) * 180) / Math.PI + 90).toFixed(0)}deg`);
        css(el, '--k', clamp(1.2 - d / INCOMING_RANGE, 0.5, 1).toFixed(2));
      }
    }
    for (; n < MAX_INCOMING; n++) if (!this.incoming[n]!.hidden) this.incoming[n]!.hidden = true;
  }

  /** Whether a box overlaps one of the HUD plates that share the screen edge. */
  private underHud(l: number, t: number, r: number, b: number): boolean {
    for (const id of ['log', 'systems', 'objective']) {
      const e = document.getElementById(id);
      if (!e || e.hidden) continue;
      const q = e.getBoundingClientRect();
      if (q.width && l < q.right && r > q.left && t < q.bottom && b > q.top) return true;
    }
    return false;
  }

  /** How far down a name's box goes to come out from under the HUD's blocks: null if that is past the middle of the screen. */
  private belowHud(x: number, y: number, w: number, h: number): number | null {
    if (x < 4 || x + w > this.w - 4) return null;
    for (let k = 0; k < this.avoid.length; k++) {
      const r = this.avoid.find((a) => x < a.right && x + w > a.left && y < a.bottom && y + h > a.top);
      if (!r) break;
      y = r.bottom + 2;
    }
    return y + h < this.h * 0.5 ? y : null;
  }

  /** Where a pointer at (x, y) goes so it sits outside the HUD plates that share the screen edge. */
  private clearOfHud(x: number, y: number): [number, number] {
    const pad = 28;
    for (const id of ['log', 'systems', 'objective']) {
      const e = document.getElementById(id);
      if (!e || e.hidden) continue;
      const r = e.getBoundingClientRect();
      if (!r.width || x < r.left - pad || x > r.right + pad || y < r.top - pad || y > r.bottom + pad) continue;
      // the nearest way out that stays on screen: below the plate, above it, or beside it
      const outs: [number, number][] = [[x, r.bottom + pad], [x, r.top - pad], [r.left - pad, y], [r.right + pad, y]];
      const ok = outs.filter(([a, b]) => a > 46 && b > 46 && a < this.w - 46 && b < this.h - 46);
      if (ok.length) return ok.sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0]!;
    }
    return [x, y];
  }

  private pointer(el: HTMLElement, label: HTMLElement, sector: Sector, sx: number, sz: number, heading: number, o: { x: number; y: number; z: number } | null, t: string): void {
    if (!o) { el.classList.toggle('on', false); return; }
    const p = sector.project(o.x, o.y, o.z);
    const m = 46;
    if (p && p.x > m && p.y > m && p.x < this.w - m && p.y < this.h - m) { el.classList.toggle('on', false); return; }
    // off screen: point along its bearing from the middle of the screen, pinned inside the edge
    const rel = angleDelta(heading, Math.atan2(-(o.z - sz), o.x - sx));
    const dx = -Math.sin(rel), dy = -Math.cos(rel);
    const cx = this.w / 2, cy = this.h / 2;
    const kx = (cx - m) / Math.max(1e-3, Math.abs(dx)), ky = (cy - m - 40) / Math.max(1e-3, Math.abs(dy));
    const k = Math.min(kx, ky);
    let x = cx + dx * k, y = cy + dy * k;
    // never under the HUD's own plates (the alert corner, the ship panel, the objective): slide along the edge to clear them
    [x, y] = this.clearOfHud(x, y);
    el.classList.toggle('on', true);
    // the label hangs under the arrow, but flips inward near a side edge so it is never cut off
    css(el, '--lx', x > this.w - 110 ? '-100%' : x < 110 ? '0%' : '-50%');
    this.ptrs.push({ el, x, y, pri: false });
    css(el, 'transform', `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`);
    css(el, '--a', `${((Math.atan2(dy, dx) * 180) / Math.PI + 45).toFixed(0)}deg`);
    text(label, t);
  }
}

/** A place's symbol (sim/nav.ts): the story's places amber, a port a dock, a hub's place its own. */
function symAt(world: World, wp: { kind: string; x: number; z: number }): NavSym {
  if (wp.kind === 'port') return 'dock';
  if (wp.kind === 'poi') return world.bk?.areas?.find((a) => a.x === wp.x && a.z === wp.z)?.sym ?? 'signal';
  return 'story';
}

/** Mark an edge pointer with its symbol (CSS draws it), or clear it. */
function symTag(el: HTMLElement, sym: NavSym | null): void {
  if (sym) { if (el.dataset.sym !== sym) el.dataset.sym = sym; } else if (el.dataset.sym) delete el.dataset.sym;
}
