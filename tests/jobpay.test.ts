import { describe, expect, it } from 'vitest';
import { SITUATION_BY_ID } from '../src/content/situations';
import { jobReward } from '../src/sim/jobpay';
import { jobRate } from '../src/sim/stage';

const num = (n: number) => String(n);

describe('what a job offer says it pays', () => {
  it('shows what is paid: depth and the job rate, then the quick bonus', () => {
    const win = SITUATION_BY_ID.missing_shift!.win!;
    const base = Number(/\d+/.exec(jobReward('missing_shift', win, 1, num).find((x) => /Cyrite/.test(x))!)![0]);
    const k = Number(/\d+/.exec(jobReward('missing_shift', win, jobRate('missing_shift'), num).find((x) => /Cyrite/.test(x))!)![0]);
    expect(jobRate('missing_shift')).toBe(2.5);
    expect(k).toBeGreaterThan(base * 2);
  });
  it('names the Cyrite, the supplies and the standing the win brings', () => {
    const r = jobReward('missing_shift', SITUATION_BY_ID.missing_shift!.win!, 1, num);
    expect(r.some((x) => /Cyrite/.test(x))).toBe(true);
    expect(r.some((x) => /supplies/.test(x))).toBe(true);
    expect(r.length).toBeGreaterThan(2);
  });
  it('names the breach debt for a step of the Account, and only there', () => {
    // two steps of 400 since 1 January 2027 (the third, the Gilt Market's, left the road)
    expect(jobReward('wanted', SITUATION_BY_ID.wanted!.win!, 1, num)).toContain('Debt \u2212400 CR');
    expect(jobReward('recovery_order', SITUATION_BY_ID.recovery_order!.win!, 1, num)).toContain('Debt \u2212400 CR');
    expect(jobReward('dead_drop', SITUATION_BY_ID.dead_drop!.win!, 1, num).join()).not.toMatch(/Debt/);
  });
});
