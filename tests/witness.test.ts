import { describe, expect, it } from 'vitest';
import { WITNESS_IN, WITNESS_HOLD, WITNESS_MAX, WITNESS_OUT, WitnessShot } from '../src/render/witness';

const calm = { calm: true, paused: false, reduced: false };
function run(s: WitnessShot, secs: number, i: { waking: boolean; calm?: boolean; paused?: boolean; reduced?: boolean }): number {
  let k = 0;
  for (let t = 0; t < secs; t += 0.05) k = s.update({ ...calm, ...i }, 0.05);
  return k;
}

describe('the Sentinel wake shot', () => {
  it('turns to the mast as it wakes, holds, and comes back', () => {
    const s = new WitnessShot();
    run(s, 0.1, { waking: false });
    expect(run(s, WITNESS_IN + 0.1, { waking: true })).toBeCloseTo(1, 2);
    expect(run(s, WITNESS_HOLD, { waking: false })).toBeGreaterThan(0);
    expect(run(s, WITNESS_OUT + 0.2, { waking: false })).toBe(0);
    expect(s.active).toBe(false);
  });
  it('never holds past its most, even while the Sentinel is still waking', () => {
    const s = new WitnessShot();
    run(s, 0.1, { waking: false });
    expect(run(s, WITNESS_MAX + WITNESS_OUT + 0.3, { waking: true })).toBe(0);
  });
  it('skips with reduced motion, in a fight, and for a Sentinel already awake when the system loads', () => {
    const a = new WitnessShot(); run(a, 0.1, { waking: false });
    expect(run(a, 1, { waking: true, reduced: true })).toBe(0);
    const b = new WitnessShot(); run(b, 0.1, { waking: false });
    expect(run(b, 1, { waking: true, calm: false })).toBe(0);
    const c = new WitnessShot(); c.reset();
    expect(run(c, 1, { waking: true })).toBe(0);
  });
  it('cuts short when a gun comes in range, and waits out a pop-up', () => {
    const s = new WitnessShot(); run(s, 0.1, { waking: false });
    run(s, 1, { waking: true });
    const held = run(s, 5, { waking: true, paused: true });
    expect(held).toBeGreaterThan(0.5);
    expect(run(s, WITNESS_OUT / 3 + 0.2, { waking: true, calm: false })).toBe(0);
  });
});
