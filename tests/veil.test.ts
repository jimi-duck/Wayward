import { describe, expect, it } from 'vitest';
import { DIM_TOP, SETTLE_MAX, STUCK, holdVeil, liftVeil, newVeil, stepVeil, type VeilFrame } from '../src/ui/veil';

let clock = 0;
const frame = (o: Partial<VeilFrame> = {}): VeilFrame => ({ dt: 1 / 60, now: clock, warp: 0, exiting: false, over: false, flying: true, ...o });
const run = (v: ReturnType<typeof newVeil>, secs: number, o: Partial<VeilFrame> = {}) => { for (let t = 0; t < secs; t += 1 / 60) { clock += 1000 / 60; stepVeil(v, frame(o)); } };

describe('the jump veil', () => {
  it('holds pale for a moment, then sinks to dark while the next system loads', () => {
    const v = newVeil();
    holdVeil(v, clock);
    run(v, 0.2, { flying: false });
    expect(v.veil).toBe(1);
    expect(v.dim).toBe(0);
    run(v, 1, { flying: false });
    expect(v.dim).toBeCloseTo(DIM_TOP, 3);
  });

  it('lifts, dark and pale together, once the hold ends, also coming out of the wormhole and with reduced motion', () => {
    for (const exiting of [true, false]) {
      const v = newVeil();
      holdVeil(v, clock);
      run(v, 2, { flying: false });
      liftVeil(v);
      run(v, 0.8, { exiting });
      expect(v.veil).toBe(0);
      expect(v.dim).toBe(0);
    }
  });

  it('sinks to dark by the clock, even when the page gave no frame for seconds', () => {
    const v = newVeil();
    holdVeil(v, clock);
    clock += 6000;
    stepVeil(v, frame({ dt: 0.25, flying: false }));
    expect(v.dim).toBeCloseTo(DIM_TOP, 3);
  });

  it('caps the hold at a few seconds, not twenty', () => {
    expect(SETTLE_MAX).toBeLessThanOrEqual(5);
  });

  it('comes down by itself when the jump state is left up with the world flying', () => {
    const v = newVeil();
    run(v, STUCK + 0.2, { warp: 1 });
    expect(v.veil).toBe(0);
    // and stays down, without flicker, until the jump state clears
    run(v, 3, { warp: 1 });
    expect(v.veil).toBe(0);
    run(v, 0.1, { warp: 0 });
    // a later jump veils as usual
    run(v, 0.5, { warp: 1 });
    expect(v.veil).toBe(1);
  });

  it('leaves the jump itself alone: up while the world is held, and fading off the next screen when the run is over', () => {
    const v = newVeil();
    run(v, 5, { warp: 1, flying: false });
    expect(v.veil).toBe(1);
    run(v, 1, { warp: 1, over: true, flying: false });
    expect(v.veil).toBe(0);
  });
});
