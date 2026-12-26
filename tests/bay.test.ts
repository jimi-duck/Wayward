import { describe, expect, it } from 'vitest';
import { UPGRADES, UPGRADE } from '../src/content/upgrades';
import { MODULES } from '../src/content/modules';
import { isWay, markOfWay } from '../src/content/parts';
import { ARCADE_PRICE, FITTING, FITTINGS, NODE, RATINGS, STOCK_DRAW, TAB_ORDER, TABS, WEB } from '../src/content/web';
import { blockOf, budgets, cheapest, cost, install, maxLevel, PICKS, quickPicks, reachable, roleOf, stockLevels, type BayCtx } from '../src/sim/bay';
import { lifters } from '../src/sim/tradeoff';
import { computeStats, felt, upgradeFigures } from '../src/sim/build';
import { feel, feelBudgets, FEEL, overloaded } from '../src/sim/budgets';
import { MODULE_BY_ID } from '../src/content/modules';
import { World } from '../src/sim/world';
import { Rng } from '../src/sim/rng';

const ALL = new Set(UPGRADES.map((u) => u.id));
const ctx = (o: Partial<BayCtx> = {}): BayCtx => ({ levels: stockLevels(), unlocked: ALL, techs: new Set(), arcade: true, krail: 1e9, ...o });

describe('the web', () => {
  it('places every part but salvaged tech, the Reactor and the yard kit still sold exactly once, and nothing else', () => {
    const ids = WEB.map((w) => w.id);
    expect(new Set(ids).size).toBe(ids.length);
    // the yard modules the Marks replaced (sim/modules.ts RETIRED) stay defined for old saves, but are not sold
    const sold = MODULES.filter((m) => m.system === 'signals' || m.system === 'contacts').map((m) => m.id);
    expect([...ids].sort()).toEqual([...UPGRADES.filter((u) => u.kind !== 'tech').map((u) => u.id), ...FITTINGS.map((f) => f.id), ...sold].sort());
  });

  it('leads only from shallower nodes in the same tab, with no two nodes in one place', () => {
    for (const w of WEB) {
      for (const f of w.from ?? []) {
        expect(NODE[f], `${w.id} from ${f}`).toBeDefined();
        expect(NODE[f]!.tab).toBe(w.tab);
        expect(NODE[f]!.tier).toBeLessThan(w.tier);
      }
    }
    const spots = WEB.map((w) => `${w.tab}/${w.tier}/${w.row}`);
    expect(new Set(spots).size).toBe(spots.length);
  });

  it('opens no Story node from an Arcade-only one, so every Story upgrade can be reached', () => {
    for (const w of WEB) {
      if (w.story || !w.from) continue;
      const open = w.from.some((f) => !UPGRADE[f]?.arcade);
      expect(open, `${w.id} comes only from Arcade-only nodes`).toBe(true);
    }
    const levels = { ...stockLevels(), mk_defence: 4 };
    expect(blockOf('df_regenerative', ctx({ arcade: false, docked: true, levels }))).toBeNull();
  });

  it('keeps every tab small enough to read at a glance', () => {
    for (const t of TAB_ORDER) {
      const nodes = WEB.filter((w) => w.tab === t);
      expect(nodes.length, TABS[t].name).toBeGreaterThan(0);
      expect(nodes.length, TABS[t].name).toBeLessThanOrEqual(18);
      expect(Math.max(...nodes.map((w) => w.tier))).toBeLessThanOrEqual(4);
    }
  });

  it('can reach every node from the stock ship, given Krail, power, the unlocks and a port', () => {
    const techs = new Set(['gutter', 'custody', 'office', 'voice', 'thren']);
    /** What a node needs fitted first: where it comes from, and what its upgrade requires, all the way back. */
    const before = (id: string, out = new Set<string>()): Set<string> => {
      for (const f of [...(NODE[id]!.from ?? []), ...(UPGRADE[id]?.requires ?? []).map((r) => r.id)]) if (!out.has(f)) { out.add(f); before(f, out); }
      return out;
    };
    for (const w of WEB) {
      const path = before(w.id);
      // power is not what this is about: a core far bigger than any ship's
      let levels: Record<string, number> = { ...stockLevels(), rx_core: 100 };
      const c = (lv: Record<string, number>) => ctx({ levels: lv, techs, arcade: !w.story, docked: true });
      for (let round = 0; round < 12 && blockOf(w.id, c(levels)) !== null; round++) {
        for (const o of WEB) {
          // never a specialisation that is not on the way: it would close the target's group
          if (o.id === w.id || (UPGRADE[o.id]?.group && !path.has(o.id))) continue;
          const r = install(o.id, c(levels));
          if (typeof r !== 'string') levels = r.levels;
        }
      }
      // fitted already counts (the stock torpedo bay; the test's own core)
      const b = blockOf(w.id, c(levels));
      expect(b === null || b === 'full', `${w.id}: ${b}`).toBe(true);
    }
  });
});

describe('the bay’s rules', () => {
  it('starts every ship with the basics: lasers, torpedoes and a shield charge', () => {
    const s = computeStats(stockLevels());
    expect(s.torpedoes).toBe(true);
    expect(s.shieldMax).toBe(1);
    const { use, cap } = budgets(stockLevels());
    expect(use.load).toBe(STOCK_DRAW.load + (NODE.tp_bay!.draw.load ?? 0));
    expect(cap).toEqual(RATINGS);
    expect(use.load).toBeLessThan(cap.load);
  });

  it('opens a node once something it comes from is fitted', () => {
    expect(blockOf('ph_cone', ctx())).toBe('path');
    const r = install('mk_guns', ctx());
    expect(typeof r).not.toBe('string');
    // the path is open; the slot still waits for level 2
    const one = (r as { levels: Record<string, number> }).levels;
    expect(blockOf('ph_cone', ctx({ levels: one }))).toBe('needs');
    expect(blockOf('ph_cone', ctx({ levels: { ...one, mk_guns: 2 } }))).toBeNull();
  });

  it('charges the Story mode more for deeper nodes and later levels, and the Arcade one price for all', () => {
    expect(cost('ph_lance', 1, false)).toBeGreaterThan(cost('mk_guns', 1, false));
    expect(cost('ph_array', 1, false)).toBeGreaterThan(cost('ph_lance', 1, false));
    expect(cost('mk_guns', 2, false)).toBeGreaterThan(cost('mk_guns', 1, false));
    expect(cost('mk_guns', 7, false)).toBeGreaterThan(cost('mk_guns', 6, false));
    const story = { arcade: false, docked: true, krail: cost('mk_guns', 1, false) - 1 };
    expect(blockOf('mk_guns', ctx(story))).toBe('krail');
    expect(blockOf('mk_guns', ctx({ ...story, krail: story.krail + 1 }))).toBeNull();
    // the Arcade: a Mark, a later Mark and a mod all cost ARCADE_PRICE
    for (const [id, lv] of [['mk_guns', 1], ['mk_guns', 2], ['ph_lance', 1], ['tp_heavy', 1]] as const) expect(cost(id, lv, true), `${id} ${lv}`).toBe(ARCADE_PRICE);
    expect(blockOf('mk_guns', ctx({ krail: ARCADE_PRICE - 1 }))).toBe('krail');
    expect(blockOf('mk_guns', ctx({ krail: ARCADE_PRICE }))).toBeNull();
    const r = install('mk_guns', ctx()) as { cost: number };
    expect(r.cost).toBe(ARCADE_PRICE);
    expect(cheapest(ctx({ krail: 0 }))?.cost).toBe(ARCADE_PRICE);
  });

  it('keeps the slots’ rules: one mod a slot, slot A at level 2, slot B at level 4', () => {
    const two = { ...stockLevels(), mk_guns: 2 };
    expect(blockOf('ph_lance', ctx({ levels: two }))).toBeNull();
    expect(blockOf('ph_array', ctx({ levels: two }))).toBe('needs');
    const taken = { ...two, ph_lance: 1 };
    expect(blockOf('ph_cone', ctx({ levels: taken }))).toBe('needs');
    expect(blockOf('ph_array', ctx({ levels: { ...taken, mk_guns: 4 } }))).toBeNull();
  });

  it('holds to the mode, the unlocks and the salvage', () => {
    expect(blockOf('md_baffles', ctx({ arcade: true }))).toBe('mode');
    expect(blockOf('tp_swarm', ctx({ unlocked: new Set(), levels: { ...stockLevels(), mk_ordnance: 2 } }))).toBe('locked');
    // salvaged tech is never sold: a capital kill fits it (sim/world.ts)
    expect(blockOf('tech_gutter', ctx({ techs: new Set(['gutter']) }))).toBe('mode');
  });

  it('lets a ship draw past its rating (the warning light, not a wall), and never fits a part past its top level', () => {
    let levels = stockLevels();
    // fill the load with whatever draws it
    for (const w of WEB.filter((x) => (x.draw.load ?? 0) > 0)) {
      for (let i = 0; i < 5; i++) {
        const r = install(w.id, ctx({ levels }));
        if (typeof r === 'string') break;
        levels = r.levels;
      }
    }
    const { use, cap } = budgets(levels);
    expect(use.load).toBeGreaterThan(cap.load);
    expect(overloaded(levels)).toBe(true);
    // the core, cooling and frame have no top in the Arcade (a long run can always buy its speed back); every other part has
    for (const w of WEB) if (!FITTING[w.id]) expect(levels[w.id] ?? 0).toBeLessThanOrEqual(maxLevel(w.id));
    expect(blockOf('rx_core', ctx({ levels: { ...levels, rx_core: maxLevel('rx_core') + 4 } }))).toBeNull();
  });

  it('keeps the reactor core open while it has room: there is no refund', () => {
    const rng = new Rng(5);
    for (let trial = 0; trial < 40; trial++) {
      let levels = stockLevels();
      for (let step = 0; step < 60; step++) {
        const open = WEB.filter((w) => blockOf(w.id, ctx({ levels })) === null);
        if ((levels.rx_core ?? 0) < maxLevel('rx_core')) expect(open.map((w) => w.id)).toContain('rx_core');
        if (!open.length) break;
        const r = install(open[rng.int(open.length)]!.id, ctx({ levels }));
        if (typeof r !== 'string') levels = r.levels;
      }
    }
  });

  it('lights what could be fitted with Krail enough', () => {
    const lit = reachable(ctx({ krail: 0 })).map((w) => w.id);
    expect(lit).toContain('mk_guns');
    expect(lit).toContain('rx_core');
    expect(lit).not.toContain('ph_lance');
    expect(lit).not.toContain('tp_bay'); // fitted, and only one level
  });
});

describe('the load, felt', () => {
  // stock draws 7 of 24; a Mark draws 1 a level, a mod 2; the nudge starts at 18 (FEEL.free)
  const near = { ...stockLevels(), mk_guns: 5, mk_drive: 5, mk_hull: 2 }; // 19 of 24
  const over = { ...stockLevels(), mk_guns: 5, mk_ordnance: 5, mk_defence: 5, mk_rig: 5, ph_lance: 1 }; // 29 of 24

  it('leave the stock ship as it flies, and say nothing', () => {
    const f = feel(stockLevels());
    expect(f).toEqual({ accel: 1, speed: 1, turn: 1, cooldown: 1 });
    expect(felt(stockLevels())).toMatchObject({ accel: 1, speed: 1, cooldown: 1 });
    expect(overloaded(stockLevels())).toBe(false);
  });

  it('nudge a little once the load passes three quarters of its rating, before the warning light', () => {
    expect(budgets(near).use.load).toBe(19);
    expect(overloaded(near)).toBe(false);
    const f = feel(near);
    expect(f.accel).toBeLessThan(1);
    expect(f.accel).toBeGreaterThan(0.9);
    expect(f.turn).toBeLessThan(1);
    // and the heavier the load, the more it nudges, with nothing below the threshold
    expect(feel({ ...near, mk_hull: 3 }).accel).toBeLessThan(f.accel);
    expect(feel({ ...stockLevels(), mk_guns: 5 }).accel).toBe(1);
  });

  it('an overloaded ship cycles its guns slower and is slow off the mark; the Reactor takes it back', () => {
    const { use, cap } = budgets(over);
    expect(use.load).toBeGreaterThan(cap.load);
    expect(overloaded(over)).toBe(true);
    const s = feelBudgets(computeStats(over), over), base = computeStats(over);
    expect(s.bankRefill).toBeLessThan(base.bankRefill);
    expect(s.torpReload).toBeGreaterThan(base.torpReload);
    expect(s.laserCooldown).toBeGreaterThan(base.laserCooldown);
    expect(s.accel).toBeLessThan(base.accel);
    expect(s.turn).toBeLessThan(base.turn);
    expect(s.speed).toBeLessThan(base.speed);
    const cored = { ...over, rx_core: 2 };
    expect(overloaded(cored)).toBe(false);
    expect(feel(cored).cooldown).toBeLessThan(feel(over).cooldown);
    expect(feel(cored).speed).toBeGreaterThan(feel(over).speed);
  });

  it('never drops below the floor', () => {
    expect(feel({ ...stockLevels(), mk_hull: 60 }).accel).toBe(FEEL.floor.accel);
  });

  it('shows in the flight hull: acceleration and top speed are set apart', () => {
    const w = new World(1), light = w.hull;
    w.setLevels(over);
    expect(w.hull.thrust).toBeLessThan(light.thrust);
    const f = felt(w.levels);
    expect(f.accel).toBeLessThan(1);
    expect(f.speed).toBeLessThan(1);
    // the main drive raises acceleration; the afterburner raises top speed
    w.setLevels({ ...stockLevels(), mk_drive: 1 });
    expect(felt(w.levels).accel).toBeGreaterThan(1);
    w.setLevels({ ...stockLevels(), mk_drive: 2, mo_afterburner: 1 });
    expect(felt(w.levels).speed).toBeGreaterThan(1.2);
  });

  it('both modes fly with it, and the figures show it', () => {
    const w = new World(1);
    w.setLevels(over);
    expect(w.stats.bankRefill).toBeLessThan(computeStats(over).bankRefill);
    const s = new World(1, { mode: 'breakout' });
    s.setLevels(over);
    expect(s.stats.bankRefill).toBeLessThan(computeStats(over).bankRefill);
    // a mod that tips the ship over shows the guns' refill as a cost
    const edge = { ...stockLevels(), mk_guns: 5, mk_ordnance: 5, mk_defence: 5, mk_rig: 2 }; // 24 of 24
    const fig = upgradeFigures(edge, 'ph_lance').find((f) => f.label === 'Bank refill/sec');
    expect(fig?.cost).toBe(true);
  });
});

describe('suggestions', () => {
  it('offers a few modules that can be fitted (or want only Krail), from different tabs, the same each time (the Story mode)', () => {
    const story = (o: Partial<BayCtx> = {}) => ctx({ arcade: false, docked: true, ...o });
    const picks = quickPicks(story({ krail: 0 }));
    expect(picks.length).toBe(PICKS);
    for (const p of picks) expect(['krail', null]).toContain(blockOf(p.id, story({ krail: 0 })));
    expect(new Set(picks.map((p) => p.tab)).size).toBe(PICKS);
    expect(quickPicks(story({ krail: 0 })).map((p) => p.id)).toEqual(picks.map((p) => p.id));
  });

  it('leans toward what the ship already is, and asks for the Reactor near the rating (the Story mode)', () => {
    const story = (o: Partial<BayCtx> = {}) => ctx({ arcade: false, docked: true, ...o });
    const lasers = { ...stockLevels(), mk_guns: 2 };
    expect(quickPicks(story({ levels: lasers })).map((p) => p.tab)).toContain('guns');
    const full = { ...stockLevels(), mk_guns: 5, mk_ordnance: 5, mk_defence: 5, mk_rig: 2 }; // 24 of 24
    expect(quickPicks(story({ levels: full })).map((p) => p.id)).toContain('rx_core');
  });
});

describe('the Arcade’s three picks', () => {
  const roles = (o: Partial<BayCtx> = {}) => quickPicks(ctx({ krail: 0, ...o })).map((p) => roleOf(p.id));

  it('is always a gun, a defence and a part of the ship, in that order, every opening', () => {
    let levels = stockLevels();
    for (let deal = 0; deal < 20; deal++) {
      const picks = quickPicks(ctx({ levels, deal }));
      expect(picks.map((p) => roleOf(p.id))).toEqual(['weapons', 'defence', 'ship']);
      for (const p of picks) expect(['krail', null]).toContain(blockOf(p.id, ctx({ levels, deal, krail: 0 })));
      levels = { ...levels, [picks[deal % 3]!.id]: (levels[picks[deal % 3]!.id] ?? 0) + 1 };
    }
  });

  it('deals the same opening the same way, and a later opening differently', () => {
    const a = quickPicks(ctx({ deal: 0 })).map((p) => p.id), b = quickPicks(ctx({ deal: 0 })).map((p) => p.id);
    expect(b).toEqual(a);
    const seen = new Set<string>();
    for (let deal = 0; deal < 12; deal++) for (const p of quickPicks(ctx({ deal }))) seen.add(p.id);
    expect(seen.size).toBeGreaterThanOrEqual(6);
  });

  it('starts on the basics, and never opens with the Reactor unless the ship needs one', () => {
    for (let deal = 0; deal < 6; deal++) {
      const ids = quickPicks(ctx({ deal })).map((p) => p.id);
      for (const id of ids) expect(FITTING[id], id).toBeUndefined();
    }
    const full = { ...stockLevels(), mk_guns: 5, mk_ordnance: 5, mk_defence: 5, mk_rig: 2 }; // at the rating
    expect(quickPicks(ctx({ levels: full })).map((p) => p.id)).toContain('rx_core');
  });

  it('offers the fix for a load run well over at every opening, passed over or not, so a long run never stays slow', () => {
    // well past the rating, with the Reactor already past its written top
    const hot = { ...stockLevels(), mk_guns: 8, mk_ordnance: 8, mk_drive: 8, mk_defence: 8, mk_hull: 8, mk_rig: 8, rx_core: 3 };
    const { use, cap } = budgets(hot);
    expect(use.load).toBeGreaterThan(cap.load * 1.25);
    for (let deal = 0; deal < 6; deal++) {
      const ids = quickPicks(ctx({ levels: hot, deal, passed: ['rx_core'] })).map((p) => p.id);
      expect(ids, `deal ${deal}`).toContain('rx_core');
    }
  });

  it('is slower to deal a card again that was passed over', () => {
    const first = quickPicks(ctx({ deal: 1 }));
    const again = quickPicks(ctx({ deal: 2, passed: first.map((p) => p.id) }));
    expect(again.map((p) => p.id)).not.toEqual(first.map((p) => p.id));
    expect(roles({ deal: 2 })).toEqual(['weapons', 'defence', 'ship']);
  });

  it('turns the explorer to a new branch: a part of the ship with nothing fitted', () => {
    // opening 1: the defence card explores, so with a shield fitted it turns to the hull (dealt as one of its ways)
    const card = quickPicks(ctx({ deal: 1, levels: { ...stockLevels(), mk_defence: 1 } }))[1]!;
    expect(UPGRADE[isWay(card.id) ? markOfWay(card.id) : card.id]?.branch).toBe('close');
  });

  it('is kept by the world: the bay deals afresh once it has shut', () => {
    const w = new World(2);
    const a = w.bayCtx().deal;
    w.phase = 'bay';
    w.closeBay();
    expect(w.bayCtx().deal).toBe((a ?? 0) + 1);
  });
});

describe('the engines', () => {
  const stock = stockLevels();
  const build = (more: Record<string, number>) => ({ ...stock, ...more });
  const heavy = build({ mk_guns: 3, mk_defence: 3, mk_hull: 3, mk_ordnance: 3, mk_rig: 2 });

  it('gives the main drive acceleration, and never lowers it Mark by Mark within the rating', () => {
    for (const base of [stock, heavy]) {
      let prev = felt(base);
      for (let lv = 1; lv <= 6; lv++) {
        if (overloaded({ ...base, mk_drive: lv })) break;
        const f = felt({ ...base, mk_drive: lv });
        expect(f.accelAbs, `Main drive ${lv}`).toBeGreaterThanOrEqual(prev.accelAbs);
        prev = f;
      }
    }
  });

  it('gives the afterburner top speed, and never lowers it', () => {
    for (const base of [build({ mk_drive: 2 }), build({ ...heavy, mk_drive: 2 }), build({ mk_drive: 4, mk_defence: 4, df_fortress: 1 })]) {
      const before = felt(base), after = felt({ ...base, mo_afterburner: 1 });
      expect(after.speedAbs).toBeGreaterThan(before.speedAbs);
    }
  });

  it('lets heavy armour cost its top speed even with a full drive, as its card says', () => {
    const drive = build({ mk_drive: 4, mo_afterburner: 1, mk_hull: 4, mk_defence: 4 });
    expect(felt({ ...drive, cl_juggernaut: 1 }).speedAbs).toBeLessThan(felt(drive).speedAbs);
    expect(felt({ ...drive, df_fortress: 1 }).speedAbs).toBeLessThan(felt(drive).speedAbs);
  });

  it('keeps the first parts free: nothing slows the ship until the load passes 75% of its rating', () => {
    const f = felt(build({ mk_guns: 1 }));
    expect(f.speed).toBeCloseTo(1, 5);
    expect(f.accel).toBeCloseTo(1, 5);
  });
});

describe('what lifts a stat', () => {
  it('names the engine parts for top speed and acceleration, best first, and nothing that does not help', () => {
    const w = new World(1, { mode: 'breakout' });
    w.cyrite = 900; w.docked = true;
    const speed = lifters(w.bayCtx(), 'speed'), accel = lifters(w.bayCtx(), 'accel');
    expect(accel.map((l) => l.id)).toContain('mk_drive');
    w.levels = { ...w.levels, mk_drive: 2 };
    expect(lifters(w.bayCtx(), 'speed').map((l) => l.id)).toContain('mo_afterburner');
    for (const l of [...speed, ...accel]) expect(l.gain).toBeGreaterThanOrEqual(0.01);
    expect(accel.map((l) => l.gain)).toEqual([...accel.map((l) => l.gain)].sort((a, b) => b - a));
  });
});
