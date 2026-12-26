import { describe, expect, it } from 'vitest';
import { UPGRADES } from '../src/content/upgrades';
import { SYSTEMS, WAYS, freeLevels, markId, waysOf } from '../src/content/parts';
import { blockOf, budgets, built, cost, install, quickPicks, stockLevels, wayFor, type BayCtx } from '../src/sim/bay';
import { computeStats, gains } from '../src/sim/build';
import { BASE } from '../src/sim/stats';

// The ways a Mark's level is taken (owner, 26 December 2026): "Harder hits", "Faster fire", "Longer reach".

const ALL = new Set(UPGRADES.map((u) => u.id));
const story = (o: Partial<BayCtx> = {}): BayCtx => ({ levels: stockLevels(), unlocked: ALL, techs: new Set(), arcade: false, docked: true, krail: 1e9, ...o });
const arcade = (o: Partial<BayCtx> = {}): BayCtx => story({ arcade: true, docked: false, ...o });

describe('the ways a level is taken', () => {
  it('gives every system two or three, each with a name, a line and its own id', () => {
    for (const sys of SYSTEMS) {
      const ways = waysOf(sys);
      expect(ways.length, sys).toBeGreaterThanOrEqual(2);
      expect(ways.length, sys).toBeLessThanOrEqual(3);
    }
    expect(new Set(WAYS.map((y) => y.id)).size).toBe(WAYS.length);
    for (const y of WAYS) {
      expect(y.id).toMatch(/^wy_/);
      expect(y.name.split(' ').length, y.id).toBeLessThanOrEqual(3);
      expect(y.text.split(' ').length, y.id).toBeLessThanOrEqual(16);
      // each one changes a stock ship from its first step
      expect(gains(stockLevels(), y.id), y.id).toBe(true);
    }
  });

  it('applies the way taken in place of the Mark’s all-round step', () => {
    const hard = computeStats({ ...stockLevels(), mk_guns: 1, wy_guns_hard: 1 });
    expect(hard.laserDamage).toBeCloseTo(BASE.laserDamage * 1.75, 5);
    expect(hard.laserCooldown).toBeCloseTo(BASE.laserCooldown, 5);
    const fast = computeStats({ ...stockLevels(), mk_guns: 1, wy_guns_fast: 1 });
    expect(fast.laserDamage).toBeCloseTo(BASE.laserDamage, 5);
    expect(fast.laserCooldown).toBeLessThan(BASE.laserCooldown);
  });

  it('keeps a level taken no way (an old save, a berth’s gift) as the all-round step', () => {
    const l = { ...stockLevels(), mk_guns: 3, wy_guns_hard: 1 };
    expect(freeLevels(l, 'guns')).toBe(2);
    const old = computeStats({ ...stockLevels(), mk_guns: 2 }), now = computeStats(l);
    expect(now.laserDamage).toBeCloseTo(old.laserDamage * 1.75, 5);
    expect(now.laserCooldown).toBeCloseTo(old.laserCooldown, 5);
  });

  it('fits as a level of its Mark: the Mark’s price, the Mark’s Load, counted once', () => {
    const levels = { ...stockLevels(), mk_guns: 1 };
    const r = install('wy_guns_fast', story({ levels }));
    if (typeof r === 'string') throw new Error(r);
    expect(r.levels.mk_guns).toBe(2);
    expect(r.levels.wy_guns_fast).toBe(1);
    expect(r.cost).toBe(cost('mk_guns', 2, false, levels));
    expect(built(r.levels)).toBe(built(levels) + 1);
    expect(budgets(r.levels).use.load).toBe(budgets({ ...levels, mk_guns: 2 }).use.load);
  });

  it('opens the slots, the pairings and the follow-ups by the Mark’s level, whatever ways it went', () => {
    const l = { ...stockLevels(), mk_guns: 2, wy_guns_hard: 1, wy_guns_far: 1 };
    expect(blockOf('ph_cone', story({ levels: l }))).toBeNull();
  });

  it('answers for its Mark: short of Cyrite or away from a bay, as the Mark would be', () => {
    expect(blockOf('wy_guns_hard', story({ krail: 0 }))).toBe('krail');
    expect(blockOf('wy_guns_hard', story({ docked: false }))).toBe('yard');
  });

  it('is full on its own where the caps leave it nothing, while the others stay open', () => {
    // three shield charges is the most a ship holds
    const l = { ...stockLevels(), mk_defence: 2, wy_def_deep: 2 };
    expect(blockOf('wy_def_deep', story({ levels: l }))).toBe('full');
    expect(blockOf('wy_def_quick', story({ levels: l }))).toBeNull();
    expect(blockOf(markId('defence'), story({ levels: l }))).toBeNull();
  });

  it('is dealt in the Arcade in place of its Mark, and turned by the deal', () => {
    for (let deal = 0; deal < 6; deal++) {
      const picks = quickPicks(arcade({ deal })).map((n) => n.id);
      expect(picks.some((id) => id.startsWith('mk_')), picks.join(' ')).toBe(false);
    }
    const dealt = new Set<string>();
    for (let deal = 0; deal < 12; deal++) for (const n of quickPicks(arcade({ deal }))) if (n.id.startsWith('wy_')) dealt.add(n.id);
    expect(dealt.size).toBeGreaterThan(3);
  });

  it('spreads when nobody chooses (the pilot): the open way with the fewest steps', () => {
    expect(wayFor('mk_guns', story())).toBe('wy_guns_hard');
    expect(wayFor('mk_guns', story({ levels: { ...stockLevels(), mk_guns: 1, wy_guns_hard: 1 } }))).toBe('wy_guns_fast');
  });
});
