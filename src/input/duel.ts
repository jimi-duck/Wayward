import { flightControls, type FlightControls } from '../sim/controls';
import type { Aim, InputFrame } from './types';

// ── two players, one machine ───────────────────────────────────────────────
// The Duel on one screen (docs/DUEL.md): one keyboard split down the middle, and
// any gamepads. With no pad, both players share the keyboard; one pad goes to
// player 2 (player 1 keeps the keys); two pads take a player each and the keys
// still work for both. Every player's frame goes through the game's own
// flightControls, so a pad's stick flies the same as in the Arcade.

interface Layout { left: string[]; right: string[]; up: string[]; brk: string[]; fire: string[]; second: string[]; roll: string[]; }

export const LAYOUTS: readonly [Layout, Layout] = [
  { left: ['KeyA'], right: ['KeyD'], up: ['KeyW'], brk: ['KeyS'], fire: ['Space'], second: ['KeyF'], roll: ['KeyQ', 'KeyE', 'ShiftLeft'] },
  {
    left: ['ArrowLeft'], right: ['ArrowRight'], up: ['ArrowUp'], brk: ['ArrowDown'], fire: ['Enter', 'NumpadEnter', 'Numpad0'],
    second: ['Slash', 'Period', 'NumpadDecimal'], roll: ['ShiftRight', 'ControlRight'],
  },
];

/** The keys as the picker and the pause card show them. */
export const KEY_HINTS: readonly [Record<string, string>, Record<string, string>] = [
  { fly: 'W A D', fire: 'Space', second: 'F', roll: 'Q', brk: 'S' },
  { fly: '↑ ← →', fire: 'Enter', second: '/', roll: 'Right Shift', brk: '↓' },
];

const PAUSE = ['Escape', 'KeyP'];
const TURN_TAP = 0.5, TURN_WIND = 0.35, DEAD = 0.15, CURVE = 1.5;

/** One player's keys: the turn eased in the way the game's own keyboard does it. */
class KeySide {
  private dir = 0;
  private wound = 0;
  private presses = { second: false, roll: false, brk: false };
  constructor(readonly lay: Layout) {}
  press(code: string): void {
    if (this.lay.second.includes(code)) this.presses.second = true;
    if (this.lay.roll.includes(code)) this.presses.roll = true;
    if (this.lay.brk.includes(code)) this.presses.brk = true;
  }
  sample(held: ReadonlySet<string>, dt: number): { turn: number; thrust: number; fire: boolean; second: boolean; roll: boolean; brk: boolean } {
    const any = (c: string[]) => c.some((k) => held.has(k));
    const dir = (any(this.lay.right) ? 1 : 0) - (any(this.lay.left) ? 1 : 0);
    if (dir === 0 || dir !== this.dir) this.wound = 0; else this.wound += dt;
    this.dir = dir;
    const turn = dir === 0 ? 0 : dir * (TURN_TAP + (1 - TURN_TAP) * Math.min(1, this.wound / TURN_WIND));
    const out = { turn, thrust: any(this.lay.up) ? 1 : 0, fire: any(this.lay.fire), second: this.presses.second || any(this.lay.second), roll: this.presses.roll, brk: this.presses.brk };
    this.presses = { second: false, roll: false, brk: false };
    return out;
  }
}

/** A pad's frame: the game's mapping (input/gamepad.ts): stick to fly, RT throttle, A fire, X second, B or RB roll. */
function padFrame(pad: Gamepad, prev: boolean[]): { turn: number; thrust: number; aim: Aim | null; fire: boolean; second: boolean; roll: boolean; brk: boolean; pause: boolean } {
  const down = (i: number) => pad.buttons[i]?.pressed ?? false;
  const edge = (i: number) => down(i) && !prev[i];
  const x = pad.axes[0] ?? 0, y = pad.axes[1] ?? 0, mag = Math.min(1, Math.hypot(x, y));
  const aim = mag > DEAD ? { angle: Math.atan2(-y, x), mag: Math.pow((mag - DEAD) / (1 - DEAD), CURVE) } : null;
  return {
    turn: (down(15) ? 1 : 0) - (down(14) ? 1 : 0),
    thrust: Math.max(pad.buttons[7]?.value ?? 0, down(12) ? 1 : 0),
    aim, fire: down(0), second: down(2), roll: edge(1) || edge(5), brk: edge(13) || edge(10), pause: edge(9),
  };
}

export type Who = 'keys' | 'pad';

export class DuelInput {
  private readonly held = new Set<string>();
  private readonly keys: [KeySide, KeySide] = [new KeySide(LAYOUTS[0]), new KeySide(LAYOUTS[1])];
  private readonly prev: boolean[][] = [[], [], [], []];
  private last = performance.now();
  /** Called on Escape, P or a pad's Start. */
  onPause: () => void = () => {};
  /** Called on any key or button, with the player it belongs to (for the picker). */
  onAny: (p: 0 | 1, what: 'left' | 'right' | 'up' | 'down' | 'ok' | 'back') => void = () => {};

  constructor() {
    window.addEventListener('keydown', this.down);
    window.addEventListener('keyup', this.up);
    window.addEventListener('blur', () => this.held.clear());
  }

  dispose(): void {
    window.removeEventListener('keydown', this.down);
    window.removeEventListener('keyup', this.up);
  }

  /** Which device each player has: two pads give one each; one pad goes to player 2. */
  who(): [Who, Who] {
    const n = this.pads().length;
    return n >= 2 ? ['pad', 'pad'] : n === 1 ? ['keys', 'pad'] : ['keys', 'keys'];
  }

  private pads(): Gamepad[] {
    return typeof navigator.getGamepads === 'function' ? navigator.getGamepads().filter((p): p is Gamepad => !!p && p.connected) : [];
  }

  /** Both players' controls for the next step. */
  sample(): [FlightControls, FlightControls] {
    const now = performance.now(), dt = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    const pads = this.pads();
    // one pad: player 2's; two: one each
    const padOf: [Gamepad | null, Gamepad | null] = pads.length >= 2 ? [pads[0]!, pads[1]!] : [null, pads[0] ?? null];
    const out: FlightControls[] = [];
    for (const p of [0, 1] as const) {
      const k = this.keys[p].sample(this.held, dt);
      const pad = padOf[p];
      const g = pad ? padFrame(pad, this.prev[pad.index] ?? []) : null;
      if (pad) {
        if (g!.pause) this.onPause();
        this.prev[pad.index] = pad.buttons.map((b) => b.pressed);
      }
      const frame: InputFrame = {
        turn: Math.max(-1, Math.min(1, k.turn + (g?.turn ?? 0))), thrust: Math.max(k.thrust, g?.thrust ?? 0), aim: g?.aim ?? null,
        fire: k.fire || !!g?.fire, torpedo: k.second || !!g?.second, roll: k.roll || !!g?.roll, brk: k.brk || !!g?.brk, device: pad ? 'gamepad' : 'keyboard',
      };
      out.push(flightControls(frame));
    }
    return out as [FlightControls, FlightControls];
  }

  /** The picker's navigation from the pads (keys arrive through onAny as they are pressed). */
  pollMenu(): void {
    const pads = this.pads();
    const owner = (i: number): 0 | 1 => (pads.length >= 2 ? (i === 0 ? 0 : 1) : 1);
    pads.forEach((pad, i) => {
      const prev = this.prev[pad.index] ?? [];
      const edge = (b: number) => (pad.buttons[b]?.pressed ?? false) && !prev[b];
      const p = owner(i);
      const x = pad.axes[0] ?? 0, px = (prev as unknown as { ax?: number }).ax ?? 0;
      if (edge(14) || (x < -0.6 && px >= -0.6)) this.onAny(p, 'left');
      if (edge(15) || (x > 0.6 && px <= 0.6)) this.onAny(p, 'right');
      if (edge(12)) this.onAny(p, 'up');
      if (edge(13)) this.onAny(p, 'down');
      if (edge(0)) this.onAny(p, 'ok');
      if (edge(1)) this.onAny(p, 'back');
      if (edge(9)) this.onPause();
      const next = pad.buttons.map((b) => b.pressed) as boolean[] & { ax?: number };
      next.ax = x;
      this.prev[pad.index] = next;
    });
  }

  private down = (e: KeyboardEvent): void => {
    if (e.metaKey || e.ctrlKey && e.code !== 'ControlRight' || e.altKey) return;
    if (PAUSE.includes(e.code)) { e.preventDefault(); if (!e.repeat) this.onPause(); return; }
    for (const p of [0, 1] as const) {
      const lay = LAYOUTS[p];
      const all = [...lay.left, ...lay.right, ...lay.up, ...lay.brk, ...lay.fire, ...lay.second, ...lay.roll];
      if (!all.includes(e.code)) continue;
      e.preventDefault();
      if (!e.repeat) {
        this.keys[p].press(e.code);
        if (lay.left.includes(e.code)) this.onAny(p, 'left');
        else if (lay.right.includes(e.code)) this.onAny(p, 'right');
        else if (lay.up.includes(e.code)) this.onAny(p, 'up');
        else if (lay.brk.includes(e.code)) this.onAny(p, 'down');
        else if (lay.fire.includes(e.code)) this.onAny(p, 'ok');
        else if (lay.second.includes(e.code)) this.onAny(p, 'back');
      }
      this.held.add(e.code);
    }
  };

  private up = (e: KeyboardEvent): void => { this.held.delete(e.code); };
}
