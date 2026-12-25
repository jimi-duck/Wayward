import { describe, expect, it } from 'vitest';
import { DUEL_SCALES, DuelSize } from '../src/duel/size';

const run = (s: DuelSize, dt: number, secs: number): number => {
  let moves = 0;
  for (let t = 0; t < secs; t += dt) if (s.frame(dt)) moves++;
  return moves;
};

describe('the Duel drawing size', () => {
  it('holds full size at a steady 60', () => {
    const s = new DuelSize();
    run(s, 1 / 60, 60);
    expect(s.step).toBe(0);
  });

  it('draws smaller a step at a time while frames run slow, down to the smallest', () => {
    const s = new DuelSize();
    expect(run(s, 1 / 40, 5)).toBe(1);
    expect(s.scale).toBe(DUEL_SCALES[1]);
    run(s, 1 / 30, 60);
    expect(s.step).toBe(DUEL_SCALES.length - 1);
  });

  it('climbs back after a long steady spell, but never to a size it found slow', () => {
    const s = new DuelSize();
    run(s, 1 / 40, 5);
    run(s, 1 / 40, 5);
    expect(s.step).toBe(2);
    run(s, 1 / 60, 120);
    expect(s.step).toBe(2);
    const kept = new DuelSize(2);
    run(kept, 1 / 60, 30);
    expect(kept.step).toBe(1);
  });

  it('ignores a stall and the frames just after a break', () => {
    const s = new DuelSize();
    s.frame(2);
    s.rest();
    run(s, 1 / 30, 1.2);
    expect(s.step).toBe(0);
  });

  it('keeps a stored step in range', () => {
    expect(new DuelSize(99).step).toBe(DUEL_SCALES.length - 1);
    expect(new DuelSize(Number.NaN).step).toBe(0);
  });
});
