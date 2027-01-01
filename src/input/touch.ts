import { clamp } from '../core/math';
import type { Press } from './types';

// ── the touch controller ──────────────────────────────────────────────────
// The screen splits down the middle. The left half is the stick's: a thumb
// lands anywhere there and the ring comes to it, centred exactly under the
// thumb, so a touch never steers by itself. Drag past the ring's edge and
// the ring follows the thumb, so reversing a turn is always one ring's
// width away however far the thumb has wandered.
//
// The right half is the trigger's. A thumb on Torpedo or Cut (or
// close to one) presses it (Cut is held, like the trigger); a thumb anywhere else on the right holds the
// lasers. A thumb that misses a button still fires, rather than doing
// nothing or, worse, anchoring the stick under the wrong thumb.
//
// Torpedo, Roll and Reverse (break and reverse) fan round the trigger, each a
// short reach for the same thumb. The second finger's tap (roll) and flick
// (reverse) below stay as quiet extras; nothing teaches them any more.
//
// Steering drives like a racing game: across turns the nose, any push away
// from the centre opens the throttle, and pulling back coasts. A second
// finger on the stick's side is a barrel roll when it taps, and the break and
// reverse when it flicks down.

/** How far the thumb travels for a full deflection, as a share of the ring's width. */
const TRAVEL = 0.4;
/** Slack round a small button, in CSS pixels, inside which a touch still counts as on it. */
const SLACK = 18;
/** Below this deflection the stick does nothing. */
export const STICK_DEAD = 0.12;

export interface TouchElements {
  layer: HTMLElement;
  stick: HTMLElement;
  knob: HTMLElement;
  /** The trigger: lasers, held. */
  fire: HTMLElement;
  /** A torpedo per tap. */
  torpedo: HTMLElement;
  /** Break and reverse, a tap. */
  brk: HTMLElement;
  /** The barrel roll, a tap. */
  roll: HTMLElement;
  /** The HUD's objective, a tap: the autopilot (sim/autopilot.ts). It sits under this layer, so the layer passes the tap on. */
  goal?: HTMLElement;
}

/** The Steering setting (ui/prefs.ts): how much helm a push across gives, from the centre out. */
export type SteerFeel = 'gentle' | 'standard' | 'quick';
/**
 * The helm for a push across, 0 to 1 (both ends fixed, so a full push always comes round hard). Gentle is mostly a
 * cubic: half a push gives a fifth of the helm, so small pushes trim the nose (an iPad felt twitchy: docs/PERF.md
 * pass 32). Standard gives about a third there, Quick nearly half.
 */
export function helmCurve(ax: number, feel: SteerFeel = 'standard'): number {
  if (feel === 'gentle') return 0.2 * ax + 0.8 * ax * ax * ax;
  if (feel === 'quick') return ax * (0.7 + 0.3 * ax);
  return ax * (0.4 + 0.6 * ax);
}

/**
 * A stick deflection (x right, y up, each -1 to 1) as a helm and a throttle.
 * Across is the helm, eased so a small push trims the nose and a full one
 * comes round hard. Any push opens the throttle (full from 70% out), except
 * one pulled back toward the player, which coasts.
 */
export function driveStick(x: number, y: number, feel: SteerFeel = 'standard'): { turn: number; thrust: number } {
  const m = Math.min(1, Math.hypot(x, y));
  if (m < STICK_DEAD) return { turn: 0, thrust: 0 };
  const ax = clamp((Math.abs(x) - 0.06) / 0.72, 0, 1);
  const turn = Math.sign(x) * helmCurve(ax, feel);
  const thrust = pulledBack(x, y) ? 0 : clamp((m - 0.25) / 0.45, 0, 1);
  return { turn, thrust };
}

/** Is the stick pulled back (down) enough to count? It shuts the throttle, and a race drops an item behind. */
export function pulledBack(x: number, y: number): boolean {
  const m = Math.min(1, Math.hypot(x, y));
  return m >= STICK_DEAD && y < -0.35 * m && y < -0.3;
}

/** A second finger that travels this far down (CSS pixels) breaks and reverses. */
export const FLICK = 36;

/** Is a finger that has moved (dx, dy) from where it landed flicking down? Down must dominate. */
export function flickedDown(dx: number, dy: number): boolean {
  return dy >= FLICK && dy > Math.abs(dx) * 1.2;
}

type Role = 'stick' | 'fire' | 'torpedo' | 'roll' | 'rollb' | 'brk' | 'goal';

export class TouchStick {
  /** The helm, -1 to 1, and the throttle, 0 to 1, from the stick. */
  turn = 0;
  thrust = 0;
  /** The trigger is held. */
  firing = false;
  /** The stick is pulled back (a race: an item goes behind). */
  back = false;

  private readonly roles = new Map<number, Role>();
  /** Second fingers on the stick's side: where each landed, and whether it has already broken. */
  private readonly seconds = new Map<number, { x: number; y: number; done: boolean }>();
  private stickId: number | null = null;
  private fixed = false;
  private feel: SteerFeel = 'standard';
  private ox = 0;
  private oy = 0;
  private travel = 50;

  constructor(
    private readonly el: TouchElements,
    private readonly onPress: (p: Press) => void,
    private readonly onActive: () => void,
    private readonly onGoal: () => void = () => {},
  ) {
    const { layer } = el;
    layer.addEventListener('pointerdown', this.down);
    layer.addEventListener('pointermove', this.move);
    layer.addEventListener('pointerup', this.up);
    layer.addEventListener('pointercancel', this.up);
    // Safety net: when the last finger lifts, nothing can still be held,
    // whatever pointer events a system gesture swallowed on the way.
    layer.addEventListener('touchend', (e) => { if (e.touches.length === 0) this.letGo(); });
    layer.addEventListener('touchcancel', (e) => { if (e.touches.length === 0) this.letGo(); });
    layer.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Let go of everything, e.g. when the game pauses under the thumbs. */
  letGo(): void {
    this.roles.clear();
    this.seconds.clear();
    this.releaseStick();
    this.firing = false;
    this.el.fire.classList.remove('on');
  }

  private down = (e: PointerEvent): void => {
    // a click on the objective (the layer lies over the HUD): the autopilot; the mouse does nothing else here
    if (e.pointerType === 'mouse') { if (this.el.goal && inside(this.el.goal, e.clientX, e.clientY, 0)) this.onGoal(); return; }
    e.preventDefault();
    this.onActive();
    const role = this.pick(e.clientX, e.clientY);
    this.roles.set(e.pointerId, role);
    try { this.el.layer.setPointerCapture(e.pointerId); } catch { /* fine without */ }
    switch (role) {
      case 'stick': this.grab(e); break;
      case 'roll': this.seconds.set(e.pointerId, { x: e.clientX, y: e.clientY, done: false }); break;
      case 'fire': this.firing = true; this.el.fire.classList.add('on'); break;
      case 'torpedo': this.onPress('torpedo'); this.blink(this.el.torpedo); break;
      case 'brk': this.onPress('brk'); this.blink(this.el.brk); break;
      case 'rollb': this.onPress('roll'); this.blink(this.el.roll); break;
      case 'goal': this.onGoal(); break;
    }
  };

  private move = (e: PointerEvent): void => {
    const second = this.seconds.get(e.pointerId);
    if (second && !second.done && flickedDown(e.clientX - second.x, e.clientY - second.y)) {
      second.done = true;
      this.onPress('brk');
    }
    if (e.pointerId !== this.stickId) return;
    e.preventDefault();
    this.track(e.clientX, e.clientY);
  };

  private up = (e: PointerEvent): void => {
    const role = this.roles.get(e.pointerId);
    if (!role) return;
    this.roles.delete(e.pointerId);
    // a tap that never flicked is the roll, pressed as the finger lifts
    const second = this.seconds.get(e.pointerId);
    this.seconds.delete(e.pointerId);
    if (second && !second.done && e.type === 'pointerup') this.onPress('roll');
    if (role === 'stick') this.releaseStick();
    if (role === 'fire' && ![...this.roles.values()].includes('fire')) {
      this.firing = false;
      this.el.fire.classList.remove('on');
    }
  };

  /** What a new touch at (x, y) is for. */
  private pick(x: number, y: number): Role {
    // the objective, top left, is a button of its own (8px of slack: a thumb is wide)
    if (this.el.goal && inside(this.el.goal, x, y, 8)) return 'goal';
    // left-handed (the `lefty` class on the page, from Settings): the halves swap, the stick on the right
    const stickSide = document.documentElement.classList.contains('lefty') ? x >= window.innerWidth / 2 : x < window.innerWidth / 2;
    if (stickSide) return this.stickId === null ? 'stick' : 'roll';
    if (inside(this.el.fire, x, y, 0)) return 'fire';
    let best: Role = 'fire', bestD = SLACK;
    for (const [node, role] of [[this.el.torpedo, 'torpedo'], [this.el.roll, 'rollb'], [this.el.brk, 'brk']] as const) {
      const d = edgeDistance(node, x, y);
      if (d < bestD) { bestD = d; best = role; }
    }
    return best;
  }

  private grab(e: PointerEvent): void {
    const { stick } = this.el;
    this.stickId = e.pointerId;
    this.travel = (stick.offsetWidth || 120) * TRAVEL;
    // a fixed stick (Settings) stays where it rests and steers from its own centre; the floating one comes to the thumb
    this.fixed = document.documentElement.classList.contains('stick-fixed');
    const cls = document.documentElement.classList;
    this.feel = cls.contains('steer-gentle') ? 'gentle' : cls.contains('steer-quick') ? 'quick' : 'standard';
    const rest = stick.getBoundingClientRect();
    this.ox = this.fixed && rest.width ? rest.left + rest.width / 2 : e.clientX;
    this.oy = this.fixed && rest.width ? rest.top + rest.height / 2 : e.clientY;
    stick.classList.add('free', 'on');
    this.track(e.clientX, e.clientY);
  }

  private track(x: number, y: number): void {
    let dx = x - this.ox, dy = y - this.oy;
    const d = Math.hypot(dx, dy), r = this.travel;
    // past the rim the floating ring is dragged along behind the thumb; the fixed one holds the knob at its rim
    if (d > r && this.fixed) {
      dx *= r / d;
      dy *= r / d;
    } else if (d > r) {
      const k = (d - r) / d;
      this.ox += dx * k;
      this.oy += dy * k;
      dx = x - this.ox;
      dy = y - this.oy;
    }
    const drive = driveStick(dx / r, -dy / r, this.feel);
    this.turn = drive.turn;
    this.thrust = drive.thrust;
    this.back = pulledBack(dx / r, -dy / r);
    const { stick, knob } = this.el;
    stick.style.transform = `translate3d(${this.ox.toFixed(1)}px,${this.oy.toFixed(1)}px,0) translate(-50%,-50%)`;
    knob.style.transform = `translate3d(${dx.toFixed(1)}px,${dy.toFixed(1)}px,0) translate(-50%,-50%)`;
  }

  private releaseStick(): void {
    this.stickId = null;
    this.turn = 0;
    this.thrust = 0;
    this.back = false;
    const { stick, knob } = this.el;
    stick.classList.remove('on', 'free');
    stick.style.transform = knob.style.transform = '';
  }

  private blink(node: HTMLElement): void {
    node.classList.remove('on');
    void node.offsetWidth;
    node.classList.add('on');
  }
}

/** Is (x, y) inside the node's box, grown by `pad`? A hidden node never is. */
function inside(node: HTMLElement, x: number, y: number, pad: number): boolean {
  const r = node.getBoundingClientRect();
  return r.width > 0 && x >= r.left - pad && x <= r.right + pad && y >= r.top - pad && y <= r.bottom + pad;
}

/** How far (x, y) is outside a round button's edge: negative inside, Infinity when hidden. */
function edgeDistance(node: HTMLElement, x: number, y: number): number {
  const r = node.getBoundingClientRect();
  if (!r.width) return Infinity;
  return Math.hypot(x - (r.left + r.width / 2), y - (r.top + r.height / 2)) - r.width / 2;
}
