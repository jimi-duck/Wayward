import { describe, expect, it } from 'vitest';
import { CHORDS, CUES, ENGINE, LEVEL, THEME, type CueId } from '../src/content/racesound';
import { RACE, ITEM_IDS } from '../src/content/race';
import { DUEL_SHIPS } from '../src/content/duel';
import { cueFor, RaceSound } from '../src/race/sound';
import { migrateRaceSave } from '../src/race/save';
import type { RaceEvent } from '../src/sim/race/world';

describe('race sound cues', () => {
  it('every cue is a few short parts at a sane pitch and level', () => {
    for (const [id, parts] of Object.entries(CUES)) {
      expect(parts.length, id).toBeGreaterThan(0);
      expect(parts.length, id).toBeLessThanOrEqual(8);
      let sum = 0;
      for (const p of parts) {
        expect(p.d, id).toBeGreaterThan(0);
        expect(p.d + (p.at ?? 0), id).toBeLessThanOrEqual(1.6);
        expect(p.f, id).toBeGreaterThanOrEqual(20);
        expect(p.f, id).toBeLessThanOrEqual(12000);
        // an exponential slide can't reach zero
        if (p.to !== undefined) expect(p.to, id).toBeGreaterThan(0);
        expect(p.g, id).toBeGreaterThan(0);
        expect(p.g, id).toBeLessThanOrEqual(0.5);
        sum += p.g;
      }
      // nothing stacks loud enough to swamp the rest (the compressor catches the odd pile-up)
      expect(sum, id).toBeLessThanOrEqual(1);
    }
  });

  it('your own events are heard; a rival\'s only as a knock nearby', () => {
    const me = 0, them = 3;
    const ev = (e: RaceEvent): CueId | null => cueFor(e, me, 'place' in e ? e.place : 0);
    expect(ev({ type: 'go' })).toBe('go');
    expect(ev({ type: 'startBoost', p: me })).toBe('startBoost');
    expect(ev({ type: 'startBoost', p: them })).toBeNull();
    // crossing the line the first time isn't a lap; the last lap climbs; a best lap adds a note
    expect(ev({ type: 'lap', p: me, lap: 1, time: 40, best: false })).toBeNull();
    expect(ev({ type: 'lap', p: me, lap: 2, time: 40, best: false })).toBe('lap');
    expect(ev({ type: 'lap', p: me, lap: 2, time: 40, best: true })).toBe('lapBest');
    expect(ev({ type: 'lap', p: me, lap: RACE.laps, time: 40, best: false })).toBe('final');
    expect(ev({ type: 'lap', p: them, lap: 2, time: 40, best: true })).toBeNull();
    expect(ev({ type: 'finish', p: me, place: 1, time: 130 })).toBe('win');
    expect(ev({ type: 'finish', p: me, place: 3, time: 130 })).toBe('podium');
    expect(ev({ type: 'finish', p: me, place: 6, time: 130 })).toBe('home');
    expect(ev({ type: 'finish', p: them, place: 1, time: 130 })).toBeNull();
    expect(ev({ type: 'mini', p: me, stage: 1 })).toBe('mini1');
    expect(ev({ type: 'mini', p: me, stage: 3 })).toBe('mini3');
    expect(ev({ type: 'mini', p: them, stage: 3 })).toBeNull();
    expect(ev({ type: 'rail', p: them, x: 0, z: 0, hard: 10 })).toBe('rail');
    expect(ev({ type: 'blast', k: 0, x: 0, z: 0 })).toBe('blast');
    expect(ev({ type: 'hit', p: me, by: them, item: 'web', x: 0, z: 0 })).toBe('webbed');
    expect(ev({ type: 'hit', p: me, by: them, item: 'mine', x: 0, z: 0 })).toBe('hit');
    expect(ev({ type: 'hit', p: them, by: me, item: 'bolt', x: 0, z: 0 })).toBe('gotThem');
    expect(ev({ type: 'lock', p: me, by: them })).toBe('lock');
    expect(ev({ type: 'lock', p: them, by: me })).toBeNull();
  });

  it('every item has its own sound when you use it', () => {
    for (const item of ITEM_IDS) expect(cueFor({ type: 'use', p: 0, item, x: 0, z: 0 }, 0), item).not.toBeNull();
    expect(cueFor({ type: 'use', p: 1, item: 'seeker', x: 0, z: 0 }, 0)).toBeNull();
  });
});

describe('race sound engine and theme', () => {
  it('a bigger hull hums lower, and every hull is audible', () => {
    const hum = (r: number): number => Math.max(34, ENGINE.hum - ENGINE.perR * (r - ENGINE.r0));
    const rs = DUEL_SHIPS.map((s) => s.r);
    expect(hum(Math.max(...rs))).toBeLessThan(hum(Math.min(...rs)));
    for (const r of rs) expect(hum(r)).toBeGreaterThan(34);
    // the drift's notes climb a stage at a time
    expect(ENGINE.charge.slice(1)).toEqual([...ENGINE.charge.slice(1)].sort((a, b) => a - b));
  });

  it('the theme is whole: every chord known, every line a bar long', () => {
    for (const part of THEME.parts) {
      expect(part.chords.length).toBe(4);
      for (const c of part.chords) expect(CHORDS[c]).toBeDefined();
      // a part with the lead only uses chords that have a line
      if (part.lead) for (const c of part.chords) expect(CHORDS[c].lead?.length, c).toBe(16);
    }
    expect(THEME.arp.length).toBe(16);
    for (const i of THEME.arp) expect(i).toBeGreaterThanOrEqual(0);
    for (const i of THEME.arp) expect(i).toBeLessThanOrEqual(3);
    // the last lap adds the lead to every part: only chords with a line, or the lead rests there
    for (const c of Object.values(CHORDS)) if (c.lead) expect(c.lead.length).toBe(16);
    expect(LEVEL.music.on).toBeLessThan(LEVEL.fx.on);
  });

  it('does nothing, quietly, where there is no Web Audio', () => {
    const s = new RaceSound();
    expect(() => { s.wake(); s.set('quiet', 'off'); s.enter(true); s.pause(true); s.ui('go'); s.restart(); }).not.toThrow();
  });
});

describe('race sound settings', () => {
  it('a save from before sound has it on; a bad value is read as on', () => {
    const old = migrateRaceSave({ v: 6, settings: { quality: 'high' } });
    expect(old.settings.sound).toBe('on');
    expect(old.settings.music).toBe('on');
    const odd = migrateRaceSave({ v: 6, settings: { sound: 'loud', music: 'quiet' } });
    expect(odd.settings.sound).toBe('on');
    expect(odd.settings.music).toBe('quiet');
  });
});
