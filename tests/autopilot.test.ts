import { describe, expect, it } from 'vitest';
import type { InputFrame } from '../src/input/types';
import { guideTarget } from '../src/sim/guide';
import { World } from '../src/sim/world';

// The autopilot (sim/autopilot.ts): a tap on the objective flies her toward it, through the ship's own flight model;
// any helm hands it back; it never fires.

const IDLE: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };
const DT = 1 / 60;

function story(): World {
  const w = new World(3, { mode: 'breakout' });
  w.ship.x = 0; w.ship.z = 0; w.ship.vx = 0; w.ship.vz = 0;
  w.aliens.length = 0;
  w.field.rocks.length = 0;
  return w;
}
/** Put the gate `dist` away, `deg` off the nose (positive left). */
function gate(w: World, deg: number, dist: number): void {
  const a = w.ship.heading + (deg * Math.PI) / 180;
  w.bk!.lane.x = Math.cos(a) * dist; w.bk!.lane.z = -Math.sin(a) * dist;
}
const range = (w: World) => { const g = guideTarget(w)!; return Math.hypot(g.x - w.ship.x, g.z - w.ship.z); };

describe('the autopilot', () => {
  it('turns round toward an objective behind her and closes on it, without firing', () => {
    const w = story();
    gate(w, 150, 900);
    expect(w.setAutopilot(true)).toBe(true);
    const start = range(w);
    let shots = 0;
    for (let i = 0; i < 60 * 20 && w.autopilot; i++) {
      w.step(DT, IDLE);
      shots += w.events.filter((e) => e.type === 'bolt' || e.type === 'torpedo').length;
      w.events.length = 0;
    }
    expect(w.autopilot).toBe(true);
    expect(range(w)).toBeLessThan(start - 350);
    expect(shots).toBe(0);
  });

  it('flies her on through the Jump Gate, and lets go once the jump starts', () => {
    const w = story();
    gate(w, 40, 400);
    w.setAutopilot(true);
    let jumped = false;
    for (let i = 0; i < 60 * 30 && !jumped; i++) {
      if (w.phase === 'comms') w.answer(w.comms!.choices.find((c) => c.ok)?.id ?? 0);
      w.step(DT, IDLE);
      jumped = w.bk!.jumpT >= 0;
    }
    expect(jumped).toBe(true);
    w.step(DT, IDLE);
    expect(w.autopilot).toBe(false);
  });

  it('hands the helm back at any touch of the controls', () => {
    const w = story();
    gate(w, 0, 900);
    w.setAutopilot(true);
    w.step(DT, IDLE);
    expect(w.autopilot).toBe(true);
    w.step(DT, { ...IDLE, turn: 1 });
    expect(w.autopilot).toBe(false);
    w.setAutopilot(true);
    w.step(DT, { ...IDLE, fire: true });
    expect(w.autopilot).toBe(true);
    w.step(DT, { ...IDLE, thrust: 1 });
    expect(w.autopilot).toBe(false);
  });

  it('cannot be switched on while paused or dead', () => {
    const w = story();
    gate(w, 0, 900);
    w.phase = 'over';
    expect(w.setAutopilot(true)).toBe(false);
  });
});
