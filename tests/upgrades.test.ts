import { describe, expect, it } from 'vitest';
import { UPGRADES } from '../src/content/upgrades';
import { NODE, STORY_PRICE, WEB } from '../src/content/web';
import { blockOf, budgets, built, cost, endless, install, limitOf, maxLevel, stockLevels, type BayCtx } from '../src/sim/bay';
import { computeStats, gains, overhaul } from '../src/sim/build';
import { bump, waysOf } from '../src/content/parts';
import { depthOf, DEPTH, bountyAt, newJourney, sortieDef, threatAt } from '../src/sim/journey';
import { bounty } from '../src/sim/mission';
import { threatened, NO_MODS } from '../src/sim/director';
import { colsOf } from '../src/sim/chart';

const ALL = new Set(UPGRADES.map((u) => u.id));
const story = (o: Partial<BayCtx> = {}): BayCtx => ({ levels: stockLevels(), unlocked: ALL, techs: new Set(), arcade: false, docked: true, krail: 1e9, ...o });

describe('the Story’s prices', () => {
  it('start well above the Arcade’s and rise with every Mark, past level 5 too', () => {
    expect(cost('mk_guns', 1, false)).toBeGreaterThanOrEqual(STORY_PRICE.mark[1]);
    let last = 0;
    for (let lv = 1; lv <= 10; lv++) {
      const c = cost('mk_guns', lv, false);
      expect(c, `level ${lv}`).toBeGreaterThan(last);
      last = c;
    }
    // past level 5 each Mark is `beyond` times the one before, within the five-Cyrite rounding
    expect(cost('mk_guns', 7, false)).toBeGreaterThan(cost('mk_guns', 6, false) * STORY_PRICE.beyond * 0.95);
  });

  it('charge a mod by its slot: slot B dearer than slot A', () => {
    expect(cost('ph_lance', 1, false)).toBe(STORY_PRICE.modA);
    expect(cost('ph_array', 1, false)).toBe(STORY_PRICE.modB);
  });

  it('rise with every level fitted anywhere on the ship, not counting what it left Cerro with', () => {
    const bare = stockLevels(), grown = { ...bare, mk_guns: 4, mk_defence: 2, mk_drive: 3 };
    expect(built(bare)).toBe(0);
    expect(built(grown)).toBe(9);
    expect(cost('mk_ordnance', 1, false, grown)).toBeGreaterThan(cost('mk_ordnance', 1, false, bare));
    expect(cost('mk_ordnance', 1, false, grown)).toBeGreaterThanOrEqual(Math.round(cost('mk_ordnance', 1, false, bare) * (1 + STORY_PRICE.ship * 9) * 0.9));
  });

  it('charge the same flat price in the Arcade whatever is fitted', () => {
    expect(cost('mk_guns', 1, true)).toBe(cost('mk_guns', 5, true, { mk_guns: 4, mk_ordnance: 3 }));
  });

  it('charge the Reactor a gentler climb than the Marks it keeps in trim', () => {
    expect(cost('rx_core', 8, false)).toBeLessThan(cost('mk_guns', 8, false));
  });
});

describe('endless ladders', () => {
  it('end nowhere for a Mark or the Reactor in the Story, and keep the Arcade’s tops but for the Reactor', () => {
    for (const id of ['mk_guns', 'mk_ordnance', 'mk_hull', 'rx_core']) {
      expect(endless(id), id).toBe(true);
      expect(limitOf(id, false), id).toBe(Infinity);
    }
    for (const id of ['mk_guns', 'mk_ordnance']) expect(limitOf(id, true), id).toBe(maxLevel(id));
    expect(limitOf('rx_core', true)).toBe(Infinity);
    // the stock bay, a mod and the yard's kit are written to their top
    for (const id of ['tp_bay', 'ph_cone', 'md_spoofer']) expect(limitOf(id, false), id).toBe(maxLevel(id));
  });

  it('fit past level 5 in the Story, never in the Arcade', () => {
    const top = maxLevel('mk_guns');
    expect(top).toBe(5);
    const levels = { ...stockLevels(), mk_guns: top };
    expect(blockOf('mk_guns', story({ levels }))).toBeNull();
    expect(blockOf('mk_guns', story({ levels: { ...levels, mk_guns: top + 3 } }))).toBeNull();
    expect(blockOf('mk_guns', story({ levels, arcade: true }))).toBe('full');
    const r = install('mk_guns', story({ levels }));
    expect(typeof r).toBe('object');
  });

  it('give a fading share of a written level, so the tenth extra Mark is worth less than the first', () => {
    expect(overhaul(1)).toBeCloseTo(0.5);
    expect(overhaul(10)).toBeLessThan(overhaul(1) * 0.5);
    const top = maxLevel('mk_guns'), dmg = (n: number) => computeStats({ mk_guns: top + n }).laserDamage;
    const first = dmg(1) - dmg(0), fifth = dmg(5) - dmg(4);
    expect(first).toBeGreaterThan(0);
    expect(fifth).toBeGreaterThan(0);
    expect(fifth).toBeLessThan(first);
  });

  it('stop where a further Mark would change nothing: the plates have a physical limit', () => {
    // every way the hull's levels can go, taken while it still changes the ship, until none does
    let l: Record<string, number> = { ...stockLevels(), mk_hull: 5 };
    for (let k = 0; k < 60; k++) {
      const way = waysOf('hull').find((y) => gains(l, y.id));
      if (way) l = bump(l, way.id);
      else if (gains(l, 'mk_hull')) l = bump(l, 'mk_hull');
      else break;
    }
    expect(l.mk_hull).toBeLessThan(60);
    expect(blockOf('mk_hull', story({ levels: l }))).toBe('full');
    for (const y of waysOf('hull')) expect(blockOf(y.id, story({ levels: l }))).toBe('full');
  });

  it('keep the Reactor open however many are fitted, each giving more rating than it draws', () => {
    const levels = { ...stockLevels(), rx_core: 20 };
    expect(blockOf('rx_core', story({ levels }))).toBeNull();
    const one = budgets({ rx_core: 1 }), bare = budgets({});
    expect(one.cap.load - bare.cap.load).toBeGreaterThan(one.use.load - bare.use.load);
  });

  it('let a ship that keeps adding gear find its way back into balance, at a price that rises', () => {
    // a heavy build: keep fitting Marks, adding a Reactor before the load runs over
    let levels = stockLevels();
    const ctx = (l: typeof levels) => story({ levels: l });
    for (let i = 0; i < 40; i++) {
      const { use, cap } = budgets(levels);
      for (const id of ['mk_guns', 'mk_defence', 'mk_hull', 'mk_drive', 'rx_core']) {
        if (blockOf(id, ctx(levels)) === null && (id === 'rx_core' || use.load + (NODE[id]!.draw.load ?? 0) <= cap.load)) { levels = { ...levels, [id]: (levels[id] ?? 0) + 1 }; break; }
      }
    }
    const { use, cap } = budgets(levels);
    expect(use.load).toBeLessThanOrEqual(cap.load);
    expect(levels.rx_core).toBeGreaterThan(0);
    expect(cost('rx_core', levels.rx_core! + 1, false)).toBeGreaterThan(cost('rx_core', 1, false));
    expect(WEB.some((n) => n.id === 'rx_core')).toBe(true);
  });
});

describe('the further along the chart', () => {
  it('hulls are tougher and fire oftener, jobs pay more, from Cerro to the Threshold', () => {
    const j = newJourney(3000, false, 'eight');
    expect(threatAt(j.chart, j.chart.home)).toBe(1);
    expect(threatAt(j.chart, j.chart.edge)).toBeCloseTo(DEPTH.threat);
    expect(bountyAt(j.chart, j.chart.edge)).toBeCloseTo(DEPTH.pay);
    expect(depthOf(j.chart, j.chart.edge)).toBe(1);
    expect(colsOf(j.chart)).toBeGreaterThan(10);
    // Cerro is as it was; the sorties beyond it carry both (sim/journey.ts `sortieDef`)
    const def = sortieDef(j);
    expect(def.threat ?? 1).toBe(1);
    expect(def.pay ?? 1).toBe(1);
  });

  it('toughens the sky by the threat and quickens its fire a quarter as much', () => {
    expect(threatened(NO_MODS, 1)).toBe(NO_MODS);
    const m = threatened(NO_MODS, 3);
    expect(m.toughness).toBe(3);
    expect(m.fire).toBeCloseTo(1 / 1.5);
    expect(m.traffic).toBe(1);
  });

  it('raises a job’s Cyrite and nothing else', () => {
    const out = bounty({ text: 'x', chits: 100, supplies: 2, standing: { custody: 1 } }, 2);
    expect(out.chits).toBe(200);
    expect(out.supplies).toBe(2);
    expect(out.standing).toEqual({ custody: 1 });
    expect(bounty({ text: 'x', chits: 100 }, 1).chits).toBe(100);
  });
});
