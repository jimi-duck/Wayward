import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearJourney, hasBackup, loadJourney, migrate, restoreJourney, saveJourney, saveUnreadable,
} from '../src/meta/save';
import { newJourney, VERSION } from '../src/sim/journey';
import { TANK_MAX } from '../src/sim/purse';

// The journey save keeps the save it replaces as a safety copy, reports a save it cannot read, and
// round-trips through an exported file.

describe('the journey save', () => {
  // the tests run without a browser: a small in-memory localStorage stands in
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    clearJourney();
  });
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the save it replaces as a safety copy', () => {
    const a = newJourney(1);
    saveJourney(a);
    expect(hasBackup()).toBe(false);
    const b = newJourney(2);
    saveJourney(b);
    expect(hasBackup()).toBe(true);
    // the latest is damaged: it is reported, and the copy comes back
    localStorage.setItem('wayward.journey', '{ not json');
    expect(loadJourney()).toBeNull();
    expect(saveUnreadable()).toBe(true);
    const back = restoreJourney();
    expect(back?.seed).toBe(1);
    expect(loadJourney()?.seed).toBe(1);
    expect(saveUnreadable()).toBe(false);
  });

  it('does not copy a broken save over a good copy', () => {
    saveJourney(newJourney(1));
    saveJourney(newJourney(2));
    localStorage.setItem('wayward.journey', '{ broken');
    saveJourney(newJourney(3));
    expect(restoreJourney()?.seed).toBe(1);
  });

  it('says nothing is wrong when there is simply no save', () => {
    expect(loadJourney()).toBeNull();
    expect(saveUnreadable()).toBe(false);
  });

  it('reports a save from a newer game as unreadable', () => {
    localStorage.setItem('wayward.journey', JSON.stringify({ version: 99 }));
    expect(loadJourney()).toBeNull();
    expect(saveUnreadable()).toBe(true);
  });
});

describe('a journey saved before the overcharge was removed (version 9 and older)', () => {
  it.each([8, 9])('loses the reactor modules, keeps the rest, and gets its Krail back (saved as version %i)', (version) => {
    const j = newJourney(3) as unknown as { version: number; carry: { krail: number; levels: Record<string, number> } };
    j.version = version;
    j.carry.krail = 10;
    j.carry.levels = { tp_bay: 1, mn_layer: 1, oc_coils: 2, oc_nova: 1, sy_core_mines: 1, mo_impulse: 2 };
    const back = migrate(JSON.parse(JSON.stringify(j)))!;
    expect(back.version).toBe(VERSION);
    expect(Object.keys(back.carry.levels).some((id) => id.startsWith('oc_') || id === 'sy_core_mines')).toBe(false);
    // what is left becomes Marks and a mod (save v31): the mine layer keeps its slot, so the rack climbs to level 4
    expect(back.carry.levels).toMatchObject({ tp_bay: 1, mn_layer: 1, mk_drive: 1, mk_ordnance: 4 });
    // coils 40 + 60, nova 60, core-charged mines 40: 200 refunded, in chits, so 40 Cyrite
    expect(back.carry.cyrite + back.carry.fuel).toBeGreaterThanOrEqual(40);
  });

  it('keeps all of an old save\'s Cyrite in the purse, though it passed through a tank (version 14 to 29)', () => {
    const at = (cyrite: number) => {
      const j = newJourney(4) as unknown as { version: number; carry: { cyrite: number; fuel?: number } };
      j.version = 14;
      j.carry.cyrite = cyrite;
      delete j.carry.fuel;
      return migrate(JSON.parse(JSON.stringify(j)))!;
    };
    // v15 put the jump's share in a drive tank; v30 gives it back now that jumps burn nothing: nothing is lost either way
    expect(at(6).carry).toMatchObject({ fuel: 0, cyrite: 6 });
    const big = at(100);
    expect(big.carry).toMatchObject({ fuel: 0, cyrite: 100 });
    expect(big.version).toBe(VERSION);
  });

  it('leaves a current save alone', () => {
    const j = newJourney(4);
    j.carry.cyrite = 77;
    expect(migrate(JSON.parse(JSON.stringify(j)))!.carry.cyrite).toBe(77);
  });
});

describe('a journey saved before the parts rework (version 30 and older)', () => {
  const at = (levels: Record<string, number>) => {
    const j = newJourney(4) as unknown as { version: number; carry: { levels: Record<string, number> } };
    j.version = 30;
    j.carry.levels = levels;
    return migrate(JSON.parse(JSON.stringify(j)))!.carry.levels;
  };

  it('makes every two levels of a system’s parts a Mark, and keeps the stock bay, the yard kit and salvaged tech', () => {
    expect(at({ tp_bay: 1, ph_emitters: 3, ph_capacitors: 2, ph_bank: 1, md_spoofer: 1, md_ledger: 2, tech_voice: 1, rx_core: 2 }))
      .toEqual({ tp_bay: 1, mk_guns: 3, md_spoofer: 1, md_ledger: 2, tech_voice: 1, rx_core: 2 });
  });

  it('keeps one mod a slot, with its system lifted to the Mark that opens it, and refunds nothing', () => {
    const l = at({ tp_bay: 1, mo_impulse: 1, mo_afterburner: 1, mo_evasion: 1, df_shield: 1, df_fortress: 1 });
    expect(l.mo_afterburner).toBe(1);
    expect(l.mo_evasion).toBeUndefined();
    expect(l.mk_drive).toBe(2);
    expect(l.mk_defence).toBe(4);
  });

  it('turns a retired yard module into the Mark that stands in for it', () => {
    expect(at({ tp_bay: 1, md_plate: 2, md_shop: 1, md_tractor: 1 })).toEqual({ tp_bay: 1, mk_hull: 3, mk_rig: 2 });
  });

  it('drops parts with nothing to stand in for them: the cooling, the frame', () => {
    expect(at({ tp_bay: 1, rx_sinks: 3, hl_frame: 2 })).toEqual({ tp_bay: 1 });
  });
});
