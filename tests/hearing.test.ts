import { describe, expect, it } from 'vitest';
import { believes, sentinelRecords } from '../src/sim/hearing';
import { WALL } from '../src/content/wall';
import { boardFlag } from '../src/content/board';

// What a Sentinel weighs (owner, 6 December 2026: it decides whether her account makes sense)
describe('a Sentinel’s records', () => {
  const opening = WALL.filter((w) => w.at < 0).map((w) => w.flag);
  it('at the first hub: the Board, or anything she found there, convinces it; a blind rush does not', () => {
    const board = ['b1', 'b2'];
    expect(believes(sentinelRecords(new Set(opening), 0, board))).toBe(false);
    expect(believes(sentinelRecords(new Set([...opening, boardFlag('b1', true)]), 0, board))).toBe(true);
    expect(believes(sentinelRecords(new Set([...opening, WALL.find((w) => w.at === 0)!.flag]), 0, board))).toBe(true);
  });
  it('further on, it wants half of what the regions before it hold', () => {
    const before = WALL.filter((w) => w.at >= 0 && w.at < 3).map((w) => w.flag);
    const half = before.slice(0, Math.ceil(before.length / 2));
    expect(sentinelRecords(new Set(), 3).of).toBe(before.length);
    expect(believes(sentinelRecords(new Set(half.slice(1)), 3))).toBe(false);
    expect(believes(sentinelRecords(new Set(half), 3))).toBe(true);
    // what she found in its own region counts for her
    const here = WALL.filter((w) => w.at === 3).map((w) => w.flag);
    expect(believes(sentinelRecords(new Set([...half.slice(here.length), ...here]), 3))).toBe(true);
  });
});
