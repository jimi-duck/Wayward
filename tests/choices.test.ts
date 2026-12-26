import { describe, expect, it } from 'vitest';
import { FOLLOWS, MOD_SLOT, SLOT_AT, SYSTEMS, markId } from '../src/content/parts';
import { UPGRADE, UPGRADES } from '../src/content/upgrades';
import { blockOf, stockLevels, type BayCtx } from '../src/sim/bay';
import { becomes, closedBy, closes, fork, forkOf, forks, growth, milestones, pairsOf } from '../src/sim/choices';

const ALL = new Set(UPGRADES.map((u) => u.id));
const story = (levels: Record<string, number>): BayCtx => ({ levels, unlocked: ALL, techs: new Set(), arcade: false, krail: 1e9, docked: true });

describe('the choices in the bay', () => {
  it('gives every system two forks of at least three mods each, opening at level 2 and level 4', () => {
    for (const arcade of [false, true]) {
      const all = forks(stockLevels(), arcade);
      expect(all).toHaveLength(SYSTEMS.length * 2);
      for (const f of all) {
        expect(f.mods.length, `${f.sys} ${f.slot}`).toBeGreaterThanOrEqual(3);
        expect(f.at).toBe(SLOT_AT[f.slot]);
        expect(f.open).toBe(false);
        expect(f.chosen).toBeNull();
      }
    }
  });

  it('leaves the Arcade’s own mods out of the Story’s forks', () => {
    const storyMods = forks(stockLevels(), false).flatMap((f) => f.mods);
    for (const id of storyMods) expect(UPGRADE[id]?.arcade, id).toBeFalsy();
    const arcadeMods = forks(stockLevels(), true).flatMap((f) => f.mods);
    expect(arcadeMods.length).toBeGreaterThan(storyMods.length);
  });

  it('opens a fork at its Mark, and taking a mod closes the others, as the bay’s own rules do', () => {
    const at2 = { ...stockLevels(), [markId('ordnance')]: 2 };
    const f = fork('ordnance', 'a', at2, false);
    expect(f.open).toBe(true);
    const [pick, ...rest] = f.mods;
    expect(closes(pick!, at2, false).sort()).toEqual([...rest].sort());
    const taken = { ...at2, [pick!]: 1 };
    const after = fork('ordnance', 'a', taken, false);
    expect(after.chosen).toBe(pick);
    expect(after.open).toBe(false);
    for (const r of rest) {
      expect(closedBy(r, taken, false)).toBe(pick);
      expect(closes(r, taken, false)).toEqual([]);
      // the bay refuses what the fork says is closed
      expect(blockOf(r, story(taken))).toBe('needs');
    }
    expect(closedBy(pick!, taken, false)).toBeNull();
    // the other slot is untouched
    expect(fork('ordnance', 'b', taken, false).chosen).toBeNull();
  });

  it('finds the fork of every mod, and none for a Mark', () => {
    for (const id of Object.keys(MOD_SLOT)) expect(forkOf(id, stockLevels(), true)?.mods, id).toContain(id);
    expect(forkOf(markId('guns'), stockLevels(), false)).toBeNull();
  });

  it('says what every mod with a follow-up grows into, in words of its own', () => {
    for (const id of Object.keys(FOLLOWS)) {
      const g = growth(id);
      expect(g, id).toBeTruthy();
      const own = UPGRADE[id]!.text;
      expect(g, id).not.toBe(typeof own === 'string' ? own : own(1));
    }
    expect(growth('ut_tactical')).toBeNull();
  });

  it('marks each ladder’s choices, its pairing and its growth', () => {
    const guns = milestones('guns', stockLevels(), false).map((m) => `${m.kind}@${m.at}`);
    expect(guns).toEqual(['choose@2', 'pair@3', 'choose@4', 'grow@5']);
    // no pairing needs the Defence Mark
    expect(milestones('defence', stockLevels(), false).some((m) => m.kind === 'pair')).toBe(false);
    expect(pairsOf(markId('drive')).map((p) => p.pairing.id).sort()).toEqual(['sy_plasma_torps', 'sy_ramjet']);
    // the mods that grow are the ones taken
    const lv = { ...stockLevels(), [markId('ordnance')]: 4, tp_swarm: 1 };
    expect(milestones('ordnance', lv, false).find((m) => m.kind === 'grow')?.grows).toEqual(['tp_swarm']);
  });

  it('names the ship a choice would make', () => {
    const lv = { ...stockLevels(), [markId('ordnance')]: 2 };
    expect(becomes(lv, 'tp_swarm')).toMatch(/swarm/i);
    expect(becomes(lv, 'tp_precision')).toMatch(/precision/i);
    expect(becomes(lv, 'tp_swarm')).not.toBe(becomes(lv, 'tp_precision'));
  });
});
