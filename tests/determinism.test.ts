import { describe, expect, it } from 'vitest';
import { dmathFingerprint } from '../src/core/fingerprint';
import { datan2, dcos, dexp, dhypot, dlog, dpow, dsin } from '../src/core/dmath';

// The duel needs every device to compute the same bits (src/core/dmath.ts). The fingerprint below is what this
// engine prints; tools/determinism.html prints the same on any browser, so a phone and a laptop can be compared.
const DMATH = 'f61a0f3e';

describe('deterministic maths', () => {
  it('matches the platform to the last place or two', () => {
    for (let i = -2000; i <= 2000; i++) {
      const x = i * 0.7531;
      expect(Math.abs(dsin(x) - Math.sin(x))).toBeLessThan(1e-15 * Math.max(1, Math.abs(x)));
      expect(Math.abs(dcos(x) - Math.cos(x))).toBeLessThan(1e-15 * Math.max(1, Math.abs(x)));
      expect(Math.abs(datan2(x, 3.1 - i) - Math.atan2(x, 3.1 - i))).toBeLessThan(1e-15);
      expect(dhypot(x, 2)).toBeCloseTo(Math.hypot(x, 2), 12);
    }
    for (const x of [-700, -20, -1, -1e-12, 0, 1e-12, 0.5, 1, 3, 20, 700]) expect(dexp(x) / Math.exp(x)).toBeCloseTo(1, 14);
    for (const x of [1e-300, 1e-9, 0.1, 1, 2, 10, 1e9, 1e300]) expect(dlog(x)).toBeCloseTo(Math.log(x), 13);
    expect(dpow(0.94, 1)).toBe(0.94);
    expect(dpow(0.9, 0.5)).toBeCloseTo(Math.sqrt(0.9), 15);
    expect(dpow(2, -3)).toBe(0.125);
  });

  it('keeps the special cases', () => {
    expect(datan2(0, -1)).toBe(Math.PI);
    expect(datan2(1, 0)).toBe(Math.PI / 2);
    expect(datan2(-1, 0)).toBe(-Math.PI / 2);
    expect(Number.isNaN(dsin(Infinity))).toBe(true);
    expect(dexp(1000)).toBe(Infinity);
    expect(dexp(-1000)).toBe(0);
    expect(dlog(0)).toBe(-Infinity);
  });

  it('prints the same fingerprint every time, on every engine', () => {
    expect(dmathFingerprint()).toBe(DMATH);
  });
});
