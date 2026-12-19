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
const ROCK = { kind: 'basalt' as const, size: 1 as const, hp: 99, maxHp: 99, variant: 0, ax: 0, ay: 1, az: 0, spin: 0, age: 5, hitT: 0, ox: 0, oz: 0, rot: 0, vx: 0, vz: 0 };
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

  it('threads a rock field to the gate without touching a rock or spinning on the spot', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const w = story();
      gate(w, 20, 500);
      const g = guideTarget(w)!, d = Math.hypot(g.x, g.z), ux = g.x / d, uz = g.z / d;
      // a wall of rock across the line, with gaps, and a scatter either side
      let id = 9000, r = seed * 9301;
      const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
      for (let i = 0; i < 60; i++) {
        const t = 60 + rnd() * (d - 140), side = (rnd() * 2 - 1) * 40, rad = 2 + rnd() * 7;
        const x = ux * t - uz * side, z = uz * t + ux * side;
        if (w.field.rocks.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + rad + 3)) continue;
        w.field.rocks.push({ ...ROCK, id: id++, r: rad, x, z });
      }
      w.setAutopilot(true);
      let touched = 0, turned = 0, jumped = false, t = 0;
      for (; t < 30 && !jumped; t += DT) {
        if (w.phase === 'comms') w.answer(w.comms!.choices.find((c) => c.ok)?.id ?? 0);
        const h = w.ship.heading;
        w.step(DT, IDLE);
        turned += Math.abs(w.ship.heading - h);
        touched += w.events.filter((e) => (e.type === 'shipHit' || e.type === 'shieldHit') && e.source === 'rock').length;
        w.events.length = 0;
        for (const o of w.field.rocks) if (Math.hypot(o.x - w.ship.x, o.z - w.ship.z) < o.r + 1) touched++;
        jumped = w.bk!.jumpT >= 0;
      }
      expect(jumped, `seed ${seed}`).toBe(true);
      expect(touched, `seed ${seed}`).toBe(0);
      expect(turned / (Math.PI * 2), `seed ${seed}`).toBeLessThan(2.5);
    }
  });

  it('flies round a built place in the way instead of into it', () => {
    const w = story();
    gate(w, 0, 400);
    const g = guideTarget(w)!;
    // a hauler parked across the line (neutral traffic is solid, sim/solids.ts)
    w.field.rocks.push({ ...ROCK, id: 9100, r: 16, x: g.x / 2, z: g.z / 2 });
    w.setAutopilot(true);
    let closest = Infinity;
    for (let i = 0; i < 60 * 30 && w.bk!.jumpT < 0; i++) {
      if (w.phase === 'comms') w.answer(w.comms!.choices.find((c) => c.ok)?.id ?? 0);
      w.step(DT, IDLE);
      closest = Math.min(closest, Math.hypot(w.ship.x - g.x / 2, w.ship.z - g.z / 2));
    }
    expect(w.bk!.jumpT).toBeGreaterThanOrEqual(0);
    expect(closest).toBeGreaterThan(16 + 1);
  });

  it('cannot be switched on while paused or dead', () => {
    const w = story();
    gate(w, 0, 900);
    w.phase = 'over';
    expect(w.setAutopilot(true)).toBe(false);
  });
});

// The owner, 19 December 2026: under a camera cut scene (World.cinematic) she is not left sitting still: the autopilot flies
// her toward the objective, the helm waits, and it hands back when the shot ends.
describe('the autopilot under a cut scene', () => {
  it('takes her while the shot plays, holds against the helm, and lets go after', () => {
    const w = story();
    gate(w, 0, 1500);
    const start = range(w);
    w.cinematic = true;
    const helm: InputFrame = { ...IDLE, turn: 1 };
    for (let i = 0; i < 60 * 3; i++) { w.step(DT, i < 60 ? IDLE : helm); w.events.length = 0; }
    expect(w.autopilot).toBe(true);
    expect(range(w)).toBeLessThan(start - 20);
    w.cinematic = false;
    w.step(DT, IDLE);
    expect(w.autopilot).toBe(false);
  });

  it('leaves an autopilot she switched on herself running after the shot', () => {
    const w = story();
    gate(w, 0, 1500);
    expect(w.setAutopilot(true)).toBe(true);
    w.cinematic = true;
    for (let i = 0; i < 30; i++) w.step(DT, IDLE);
    w.cinematic = false;
    w.step(DT, IDLE);
    expect(w.autopilot).toBe(true);
  });
});
