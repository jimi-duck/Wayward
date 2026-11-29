import { describe, expect, it } from 'vitest';
import { paced } from '../src/ui/calib';

// The start-up gauge is one smooth sweep paced by how long start-up took last time (owner, 29 November 2026).
describe('start-up gauge pace', () => {
  it('moves steadily, reaches 95% as the expected time runs out, and creeps without passing 99% after', () => {
    const expectSecs = 4.5;
    let last = -1;
    for (let t = 0; t <= 30; t += 0.05) {
      const p = paced(t, expectSecs);
      expect(p).toBeGreaterThanOrEqual(last);
      // no step bigger than the time that passed would make at the steady pace
      if (last >= 0) expect(p - last).toBeLessThanOrEqual((0.95 / expectSecs) * 0.05 + 1e-9);
      expect(p).toBeLessThan(0.99);
      last = p;
    }
    expect(paced(0, expectSecs)).toBe(0);
    expect(paced(expectSecs / 2, expectSecs)).toBeCloseTo(0.475, 3);
    expect(paced(expectSecs, expectSecs)).toBeCloseTo(0.95, 3);
  });
});
