import { describe, expect, it } from 'vitest';
import { SCRIPT } from '../src/content/script';

// The low point (owner, 19 December 2026): the truth reaches Cerro at the Seam, and Custody takes Sam for the code he gave her.
describe('Sam is taken', () => {
  const row = (id: string) => SCRIPT.find((r) => r.id === id)!;

  it('is cut off at the Seam just after his last call, and Calloway says she has him', () => {
    expect(row('se_taken').on).toEqual({ on: 'after', row: 'se_heard', delay: 10 });
    expect(row('se_lost').wall).toBe('sam_taken');
    expect(row('se_held').on).toMatchObject({ on: 'after', row: 'se_lost' });
    for (const id of ['se_taken', 'se_lost', 'se_held']) expect(row(id).stop).toBe('seam');
  });

  it('keeps him off the radio until he is freed at the Threshold', () => {
    expect(row('lw_sam').if?.not).toContain('sam_taken');
    expect(row('th_sam_free').on).toEqual({ on: 'flag', flag: 'sam_freed' });
  });
});
