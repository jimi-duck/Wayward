import { describe, expect, it } from 'vitest';
import { driveStick, FLICK, flickedDown, helmCurve, pulledBack, STICK_DEAD } from '../src/input/touch';
import { isIpad } from '../src/input/device';

describe('the touch stick', () => {
  it('does nothing inside the dead zone', () => {
    expect(driveStick(STICK_DEAD * 0.9, 0)).toEqual({ turn: 0, thrust: 0 });
  });

  it('steers across and opens the throttle with any push', () => {
    const right = driveStick(1, 0);
    expect(right.turn).toBe(1);
    expect(right.thrust).toBe(1);
    const left = driveStick(-1, 0);
    expect(left.turn).toBe(-1);
    const ahead = driveStick(0, 1);
    expect(ahead.turn).toBe(0);
    expect(ahead.thrust).toBe(1);
  });

  it('trims gently near the centre and comes round hard at the rim', () => {
    const small = driveStick(0.3, 0).turn;
    const half = driveStick(0.5, 0).turn;
    expect(small).toBeGreaterThan(0);
    expect(small).toBeLessThan(0.3);
    expect(half).toBeGreaterThan(small);
    expect(driveStick(0.8, 0).turn).toBeCloseTo(1, 1);
  });

  it('counts as pulled back only well down, the same pull that shuts the throttle', () => {
    expect(pulledBack(0, -1)).toBe(true);
    expect(pulledBack(0.5, -0.6)).toBe(true);
    expect(pulledBack(1, -0.2)).toBe(false);
    expect(pulledBack(0, STICK_DEAD * -0.9)).toBe(false);
    expect(pulledBack(0, 1)).toBe(false);
    expect(driveStick(0, -1).thrust).toBe(0);
    expect(driveStick(0.5, -0.6).thrust).toBe(0);
  });

  it('coasts when pulled back, still steering', () => {
    const back = driveStick(0.5, -0.8);
    expect(back.thrust).toBe(0);
    expect(back.turn).toBeGreaterThan(0);
  });

  it('is never more than full helm or full throttle', () => {
    for (let a = 0; a < Math.PI * 2; a += 0.1) {
      const d = driveStick(Math.cos(a) * 1.5, Math.sin(a) * 1.5);
      expect(Math.abs(d.turn)).toBeLessThanOrEqual(1);
      expect(d.thrust).toBeGreaterThanOrEqual(0);
      expect(d.thrust).toBeLessThanOrEqual(1);
    }
  });
});

describe('the second finger', () => {
  it('breaks on a clear downward flick, not on a tap or a sideways drag', () => {
    expect(flickedDown(2, FLICK + 4)).toBe(true);
    expect(flickedDown(0, 8)).toBe(false);
    expect(flickedDown(60, FLICK + 4)).toBe(false);
    expect(flickedDown(0, -60)).toBe(false);
  });
});

describe('the Steering setting (docs/PERF.md pass 32)', () => {
  it('keeps both ends, so a full push always comes round hard', () => {
    for (const feel of ['gentle', 'standard', 'quick'] as const) {
      expect(helmCurve(0, feel)).toBe(0);
      expect(helmCurve(1, feel)).toBe(1);
      expect(driveStick(1, 0, feel).turn).toBe(1);
    }
  });

  it('gives less helm for a small push on Gentle, more on Quick', () => {
    expect(helmCurve(0.5, 'gentle')).toBeCloseTo(0.2, 5);
    expect(helmCurve(0.5, 'gentle')).toBeLessThan(helmCurve(0.5, 'standard'));
    expect(helmCurve(0.5, 'quick')).toBeGreaterThan(helmCurve(0.5, 'standard'));
    // rising all the way out: never a dip
    for (const feel of ['gentle', 'standard', 'quick'] as const) for (let x = 0; x < 1; x += 0.05) expect(helmCurve(x + 0.05, feel)).toBeGreaterThan(helmCurve(x, feel));
  });
});

describe('an iPad', () => {
  it('counts even when it says it is a Mac (iPadOS), never a real Mac', () => {
    expect(isIpad({ maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15' })).toBe(true);
    expect(isIpad({ maxTouchPoints: 0, userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15' })).toBe(false);
    expect(isIpad({ maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X)' })).toBe(true);
    expect(isIpad({ maxTouchPoints: 5, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' })).toBe(false);
  });
});
