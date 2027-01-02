import { describe, expect, it } from 'vitest';
import { canBind, cleanKeys, DEFAULT_KEYS, freshKeys, heldAny, KEY_ACTIONS, keyName, rebind } from '../src/race/keys';
import { freshRaceSave, fromLegacy, loadRaceSave, migrateRaceSave, noteCup, noteRecord, noteTrial, RACE_SAVE_KEY, RACE_SAVE_VERSION, recordKey, storeRaceSave } from '../src/race/save';

/** A plain in-memory store, the shape of localStorage the save uses. */
const memory = (init: Record<string, string> = {}) => {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v); }, m };
};

describe('race keys', () => {
  it('starts on the plan\'s table, no key twice', () => {
    const k = freshKeys();
    const all = KEY_ACTIONS.flatMap((a) => k[a]);
    expect(new Set(all).size).toBe(all.length);
    expect(k.drift).toContain('ShiftLeft');
    expect(k.item[0]).toBe('Space');
  });

  it('a key given to one action leaves the other', () => {
    const k = rebind(freshKeys(), 'boost', 'Space');
    expect(k.boost).toEqual(['Space', 'KeyE']);
    expect(k.item).toEqual(['KeyF']);
    expect(heldAny(k, 'boost', new Set(['Space']))).toBe(true);
    expect(heldAny(k, 'item', new Set(['Space']))).toBe(false);
  });

  it('keeps two keys at most, and never pause', () => {
    let k = rebind(freshKeys(), 'left', 'KeyJ');
    expect(k.left).toEqual(['KeyJ', 'KeyA']);
    k = rebind(k, 'left', 'Escape');
    expect(k.left).toEqual(['KeyJ', 'KeyA']);
    expect(canBind('KeyP')).toBe(false);
  });

  it('tidies a kept map: junk out, empty actions get their defaults back', () => {
    const k = cleanKeys({ left: ['KeyJ', 'KeyJ', 5, 'Escape', 'KeyK', 'KeyL'], right: [], boost: 'nope' });
    expect(k.left).toEqual(['KeyJ', 'KeyK']);
    expect(k.right).toEqual(DEFAULT_KEYS.right);
    expect(k.boost).toEqual(DEFAULT_KEYS.boost);
  });

  it('names keys the way a keycap would', () => {
    expect(keyName('KeyA')).toBe('A');
    expect(keyName('ArrowLeft')).toBe('←');
    expect(keyName('ShiftLeft')).toBe('Shift');
    expect(keyName('Digit3')).toBe('3');
  });
});

describe('race save', () => {
  it('reads the old loose keys in on first load', () => {
    const s = loadRaceSave(memory({
      'wayward.race.ship': 'c_enforcer', 'wayward.race.track': 'belt', 'wayward.race.class': 'ace',
      'wayward.race.assist': '0', 'wayward.race.hold': '1',
      'wayward.race.best': JSON.stringify({ quarry: 31.2, 'quarry.ace': 28.4, lantern: 'x', kellern: 30 }),
    }));
    expect(s.v).toBe(RACE_SAVE_VERSION);
    expect(s.ship).toBe('c_enforcer');
    expect(s.cls).toBe('ace');
    expect(s.settings.help).toBe(false);
    expect(s.settings.hold).toBe(true);
    expect(s.records[recordKey('quarry', 'pilot')]).toEqual({ lap: 31.2 });
    expect(s.records['quarry.ace']).toEqual({ lap: 28.4 });
    // a reshaped track's old lap is gone
    expect(s.records['kellern.pilot']).toBeUndefined();
    expect(Object.keys(s.records)).toHaveLength(2);
  });

  it('with nothing kept, steering help waits for the pilot (on at Cadet)', () => {
    expect(fromLegacy(() => null).settings.help).toBeNull();
  });

  it('keeps and reads back, and a broken save starts fresh', () => {
    const store = memory();
    const s = freshRaceSave();
    s.settings.cam = 'far';
    s.keys = rebind(s.keys, 'drift', 'KeyK');
    storeRaceSave(store, s);
    const back = loadRaceSave(store);
    expect(back.settings.cam).toBe('far');
    expect(back.keys.drift[0]).toBe('KeyK');
    store.setItem(RACE_SAVE_KEY, '{nope');
    expect(loadRaceSave(store)).toEqual(freshRaceSave());
  });

  it('tidies what it reads: unknown choices fall back, bad times go', () => {
    const s = migrateRaceSave({ v: 1, settings: { quality: 'ultra', cam: 'near', motion: 'on', hud: 'huge' }, records: { 'quarry.pilot': { lap: -3, race: 99 }, x: 5 } });
    expect(s.settings.quality).toBe('auto');
    expect(s.settings.cam).toBe('near');
    expect(s.settings.motion).toBe('on');
    expect(s.settings.hud).toBe('normal');
    expect(s.records).toEqual({ 'quarry.pilot': { race: 99 } });
  });

  it('keeps only a better lap or race', () => {
    const s = freshRaceSave();
    expect(noteRecord(s, 'gates', 'pilot', 30, 95)).toMatchObject({ lap: true, race: true });
    expect(noteRecord(s, 'gates', 'pilot', 31, 94)).toMatchObject({ lap: false, race: true, was: { lap: 30, race: 95 } });
    expect(s.records['gates.pilot']).toEqual({ lap: 30, race: 94 });
    expect(noteRecord(s, 'gates', 'pilot', null, null)).toMatchObject({ lap: false, race: false });
  });

  it('version 1 saves come up with no cups, and keep everything else', () => {
    const s = migrateRaceSave({ v: 1, ship: 'c_patrol', records: { 'quarry.ace': { lap: 30 } } });
    expect(s.v).toBe(RACE_SAVE_VERSION);
    expect(s.cups).toEqual({});
    expect(s.records['quarry.ace']).toEqual({ lap: 30 });
  });

  it('keeps the best trophy in a cup, and a star once earned', () => {
    const s = freshRaceSave();
    expect(noteCup(s, 'dock', 'pilot', null, true)).toBe(false);
    expect(noteCup(s, 'dock', 'pilot', 'bronze', true)).toBe(true);
    expect(noteCup(s, 'dock', 'pilot', 'silver', false)).toBe(true);
    expect(s.cups['dock.pilot']).toEqual({ trophy: 'silver', star: true });
    expect(noteCup(s, 'dock', 'pilot', 'bronze', false)).toBe(false);
    expect(s.cups['dock.pilot']).toEqual({ trophy: 'silver', star: true });
  });
});

describe('race save: time trials', () => {
  it('a version 2 save comes up with no trials, and a broken trial is dropped', () => {
    const s = migrateRaceSave({ v: 2, cups: { 'dock.pilot': { trophy: 'gold', star: false } } });
    expect(s.v).toBe(RACE_SAVE_VERSION);
    expect(s.trials).toEqual({});
    expect(s.cups['dock.pilot']!.trophy).toBe('gold');
    const t = migrateRaceSave({ v: 3, trials: { quarry: { time: 110, laps: [37, 36, 37], ship: 'g_striker', ghost: 'AAA=' }, lantern: { time: -1 }, x: 'x' } });
    expect(Object.keys(t.trials)).toEqual(['quarry']);
  });

  it('keeps the best run on a track, ghost and all', () => {
    const s = freshRaceSave();
    expect(noteTrial(s, 'kellern', { time: 115, laps: [39, 38, 38], ship: 'g_striker', ghost: 'a' })).toBe(true);
    expect(noteTrial(s, 'kellern', { time: 116, laps: [39, 39, 38], ship: 't_mote', ghost: 'b' })).toBe(false);
    expect(noteTrial(s, 'kellern', { time: 112, laps: [38, 37, 37], ship: 't_mote', ghost: 'c' })).toBe(true);
    expect(s.trials.kellern).toEqual({ time: 112, laps: [38, 37, 37], ship: 't_mote', ghost: 'c' });
    const m = memory();
    storeRaceSave(m, s);
    expect(loadRaceSave(m).trials.kellern!.ghost).toBe('c');
  });
});

describe('race save: reshaped tracks', () => {
  it('a save from before a track was reshaped loses its times and ghost there, and keeps the rest', () => {
    const old = {
      v: 4, opened: ['paint:g_striker.ember'],
      records: { 'kellern.pilot': { lap: 30, race: 95 }, 'belt.ace': { lap: 28 }, 'sentinel.pilot': { lap: 31 } },
      trials: { gates: { time: 85, laps: [28, 28, 29], ship: 'g_striker', ghost: 'AAA=' }, sentinel: { time: 99, laps: [33, 33, 33], ship: 'g_striker', ghost: 'BBB=' } },
    };
    const s = migrateRaceSave(old);
    expect(Object.keys(s.records)).toEqual([]);
    expect(Object.keys(s.trials)).toEqual([]);
    expect(s.opened).toEqual(['paint:g_striker.ember']);
    // from version 5: the Dock Cup's kept, Sentinel Run's gone (reshaped for the Frontier Cup at 6)
    const five = migrateRaceSave({ ...old, v: 5 });
    expect(Object.keys(five.records).sort()).toEqual(['belt.ace', 'kellern.pilot']);
    expect(Object.keys(five.trials)).toEqual(['gates']);
    // and a save made since keeps them
    const now = migrateRaceSave({ ...old, v: RACE_SAVE_VERSION });
    expect(Object.keys(now.records)).toHaveLength(3);
    expect(Object.keys(now.trials)).toHaveLength(2);
  });
});
