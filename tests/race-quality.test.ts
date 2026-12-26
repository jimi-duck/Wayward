import { describe, expect, it } from 'vitest';
import { RaceQuality } from '../src/race/quality';
import { tierIndex } from '../src/render/quality';

/** Feed `secs` of frames `dt` apart; true if anything moved on the way. */
function run(q: RaceQuality, dt: number, secs: number, lights = false): boolean {
  let moved = false;
  for (let t = 0; t < secs; t += dt) moved = q.frame(dt, lights) || moved;
  return moved;
}

describe("Race's quality governor (race/quality.ts)", () => {
  it('starts a computer on High at the screen\'s full density, a phone on Phone', () => {
    const mac = new RaceQuality({ pinned: -1, touch: false, screen: () => 2, kept: null });
    expect(mac.tier.name).toBe('high');
    expect(mac.ratio).toBe(2);
    const phone = new RaceQuality({ pinned: -1, touch: true, screen: () => 3, kept: null });
    expect(phone.tier.name).toBe('phone');
    expect(phone.ratio).toBe(1.5);
  });

  it('draws smaller when a race runs slow, before it gives up the tier', () => {
    const q = new RaceQuality({ pinned: -1, touch: false, screen: () => 2, kept: null });
    q.start();
    run(q, 1 / 60, 1.2, true);
    // about 33 fps, steadily: too slow
    expect(run(q, 0.03, 4)).toBe(true);
    expect(q.tier.name).toBe('high');
    expect(q.ratio).toBeLessThan(2);
    expect(q.ratio).toBeGreaterThanOrEqual(1);
  });

  it('keeps where a race settled and starts the next race there, a size better on the lights', () => {
    const q = new RaceQuality({ pinned: -1, touch: false, screen: () => 2, kept: { tier: tierIndex('medium'), dpr: 1 } });
    expect(q.tier.name).toBe('medium');
    expect(q.ratio).toBeCloseTo(1, 1);
    q.start();
    // one size up, never a tier up
    expect(q.tier.name).toBe('medium');
    expect(q.ratio).toBeGreaterThan(1);
    // the lights run smooth: the better size holds, and is what the race keeps
    run(q, 1 / 60, 3, true);
    const kept = q.keep();
    expect(kept?.tier).toBe(tierIndex('medium'));
    expect(kept!.dpr!).toBeGreaterThan(1);
  });

  it('puts the size back when the better one misses on the lights', () => {
    const q = new RaceQuality({ pinned: -1, touch: false, screen: () => 2, kept: { tier: tierIndex('high'), dpr: 1 } });
    q.start();
    expect(q.ratio).toBeGreaterThan(1);
    run(q, 1 / 60, 1.1, true);
    expect(run(q, 0.03, 2, true)).toBe(true);
    expect(q.ratio).toBeCloseTo(1, 2);
  });

  it('climbs only at a quiet moment, after half a minute with room', () => {
    const q = new RaceQuality({ pinned: -1, touch: false, screen: () => 2, kept: { tier: tierIndex('high'), dpr: 1 } });
    q.start();
    run(q, 1 / 60, 1.1, true);
    run(q, 0.03, 2, true);
    const settled = q.ratio;
    expect(q.quiet()).toBe(false);
    run(q, 1 / 100, 35);
    expect(q.ratio).toBe(settled);
    expect(q.quiet()).toBe(true);
    expect(q.ratio).toBeGreaterThan(settled);
  });

  it('never moves or keeps anything with a tier pinned by ?quality', () => {
    const q = new RaceQuality({ pinned: tierIndex('medium'), touch: false, screen: () => 2 });
    expect(q.start()).toBe(false);
    expect(run(q, 0.05, 6)).toBe(false);
    expect(q.tier.name).toBe('medium');
    expect(q.ratio).toBe(1.5);
    expect(q.keep()).toBeNull();
  });
});
