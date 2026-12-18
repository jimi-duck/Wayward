import { describe, expect, it } from 'vitest';
import { BUCKETS, newKey, percentile, summarise, validKey } from '../src/ui/telemetry';

describe('performance reports (ui/telemetry.ts)', () => {
  it('sorts frame intervals into the histogram and reads the percentiles', () => {
    const ms = [...Array(90).fill(16.6), ...Array(8).fill(33), 70, 140];
    const s = summarise(ms);
    expect(s.frames).toBe(100);
    expect(s.hist.length).toBe(BUCKETS.length + 1);
    expect(s.hist.reduce((a, b) => a + b, 0)).toBe(100);
    expect(s.hist[BUCKETS.indexOf(17.5)]).toBe(90);
    expect(s.p50Ms).toBe(16.6);
    expect(s.p95Ms).toBe(33);
    expect(s.p99Ms).toBe(70);
    expect(s.hitches).toBe(2);
  });

  it('puts a frame slower than every edge in the last bucket', () => {
    expect(summarise([400]).hist.at(-1)).toBe(1);
    expect(percentile([], 50)).toBe(0);
  });

  it('makes report keys the Worker accepts', () => {
    const k = newKey();
    expect(validKey(k)).toBe(true);
    expect(validKey('ZZ' + k.slice(2))).toBe(false);
    expect(validKey(null)).toBe(false);
  });
});
