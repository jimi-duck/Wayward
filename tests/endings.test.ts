import { beforeEach, describe, expect, it } from 'vitest';
import { ENDING_BY_ID, ENDINGS } from '../src/content/endings';
import { FRAGMENT_FLAGS, FRAGMENT_FLAGS_LONG } from '../src/content/story';
import type { SortieResult } from '../src/sim/breakout';
import { jumps } from '../src/sim/chart';
import { CARD_BY_ID } from '../src/sim/comms';
import { choices, choose, epilogue, journeyRecord, needsOf, pending } from '../src/sim/endings';
import { endSortie, newJourney, options, plot, type Journey } from '../src/sim/journey';
import { raise } from '../src/sim/notice';
import { newRun } from '../src/sim/run';
import { loadJourney, migrate, saveJourney } from '../src/meta/save';
import { loadProfile, recordJourney } from '../src/meta/profile';

const mem = new Map<string, string>();
Object.assign(globalThis, {
  localStorage: {
    getItem: (k: string) => mem.get(k) ?? null,
    setItem: (k: string, v: string) => void mem.set(k, v),
    removeItem: (k: string) => void mem.delete(k),
  },
});

function result(j: Journey, c: Partial<Journey['carry']> = {}): SortieResult {
  const r = newRun(1);
  r.escaped = true;
  return { ended: 'jumped', time: 60, carry: { ...j.carry, plates: 3, supplies: 30, cyrite: 20, ...c }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {} };
}

/** Fly the shortest way to the Threshold, with the carry changed by `c` on the way. */
function toThreshold(c: Partial<Journey['carry']> = {}, seed = 7): Journey {
  const j = newJourney(seed);
  endSortie(j, result(j, c));
  let guard = 0;
  while (j.status === 'chart' && guard++ < 20) {
    const o = options(j).sort((a, b) => jumps(j.chart, a.to.id, j.chart.edge) - jumps(j.chart, b.to.id, j.chart.edge))[0]!;
    plot(j, o.to.id);
    endSortie(j, result(j, c));
  }
  return j;
}

const open = (j: Journey) => choices(j).filter((c) => c.open).map((c) => c.def.id);

describe('the Threshold', () => {
  beforeEach(() => mem.clear());

  it('ends the journey through, with the file still to choose', () => {
    const j = toThreshold();
    expect(j.status).toBe('over');
    expect(j.end).toBe('through');
    expect(pending(j)).toBe(true);
  });

  it('opens only Vanish for a journey that built nothing', () => {
    expect(open(toThreshold())).toEqual(['vanish']);
  });

  it('opens each ending by what the journey built', () => {
    expect(open(toThreshold({ flags: FRAGMENT_FLAGS.slice(0, 3) }))).toContain('broadcast');
    expect(open(toThreshold({ standing: { miners: 2, guild: 3 } }))).toContain('unite');
    expect(open(toThreshold({ standing: { miners: 2 } }))).not.toContain('unite');
    expect(open(toThreshold({ flags: ['calloway_told'] }))).toContain('trade');
  });

  it('opens each ending by a road history, and keeps it shut one step short', () => {
    // Trade: Custody standing (the Wanted job's tow) with the Offices calm, or Calloway turned at the Tollgate
    expect(open(toThreshold({ standing: { custody: 1 } }))).toContain('trade');
    expect(open(toThreshold({ flags: ['calloway_turned'] }))).toContain('trade');
    expect(open(toThreshold({ flags: ['field_dropped', 'ashgrove_fleet'] }))).not.toContain('trade');
    // Unite: Kessel Hold and the Long Walk both, not one alone
    expect(open(toThreshold({ flags: ['pact_holdfast', 'pact_drift'] }))).toContain('unite');
    expect(open(toThreshold({ flags: ['pact_holdfast'] }))).not.toContain('unite');
    // Broadcast: the Voice read it
    expect(open(toThreshold({ flags: ['voice_read'] }))).toContain('broadcast');
    expect(open(toThreshold({ flags: ['oren_truth'] }))).not.toContain('broadcast');
  });

  it('opens Broadcast with most of the file, or half of it and a Signals part, and never with a part alone', () => {
    // (the road's file has eight pieces, and every one counts. It used to count the first four, and any Signals part opened it: 25 December 2026)
    const road = (flags: string[], levels: Journey['carry']['levels'] = {}): string[] => {
      const j = newJourney(7, false, 'road');
      j.status = 'over';
      j.end = 'through';
      j.carry = { ...j.carry, flags: [...j.carry.flags, ...flags], levels: { ...j.carry.levels, ...levels } };
      return open(j);
    };
    const late = [...FRAGMENT_FLAGS_LONG].reverse();
    expect(road(late.slice(0, 6))).toContain('broadcast');
    expect(road(late.slice(0, 5))).not.toContain('broadcast');
    expect(road(late.slice(0, 4), { md_baffles: 1 })).toContain('broadcast');
    expect(road(late.slice(0, 3), { md_baffles: 1 })).not.toContain('broadcast');
    expect(road(['copy_warden', 'freqs', 'calloway_told'], { md_array: 1, md_jammer: 1 })).not.toContain('broadcast');
  });

  it('opens Trade for anybody who told Calloway the truth, at the Tollgate or the Last Toll, and for nobody else', () => {
    const after = (card: string, answer: string): string[] => {
      const f = CARD_BY_ID[card]!.choices.find((c) => c.id === answer)!.win.flag ?? [], j = newJourney(7, false, 'road');
      j.status = 'over';
      j.end = 'through';
      j.carry = { ...j.carry, flags: [...j.carry.flags, ...(typeof f === 'string' ? [f] : f)] };
      return open(j);
    };
    for (const [card, answer] of [['story_tollgate', 'sign'], ['story_tollgate', 'bargain'], ['story_calloway_toll', 'varo']] as const) expect(after(card, answer), answer).toContain('trade');
    for (const [card, answer] of [['story_tollgate', 'shoot'], ['story_tollgate', 'run'], ['story_calloway_toll', 'sam']] as const) expect(after(card, answer), answer).not.toContain('trade');
  });

  it('tells her how many pieces the shut ending still wants', () => {
    const j = newJourney(7, false, 'road');
    j.carry = { ...j.carry, flags: [...j.carry.flags, ...FRAGMENT_FLAGS_LONG.slice(0, 3)] };
    expect(needsOf(j, ENDING_BY_ID.broadcast)).toBe('Needs: 6 of the 8 pieces of evidence (you’ve got 3). Or 4 and a Signals part.');
  });

  it('shuts Trade while the Office of Peace is hunting you', () => {
    const j = toThreshold({ flags: ['calloway_told'] });
    expect(open(j)).toContain('trade');
    raise(j.notice, 'office', 1000, j.carry.standing);
    expect(open(j)).not.toContain('trade');
  });

  it('chooses an open ending once, and reads its epilogue for this journey', () => {
    const j = toThreshold({ flags: ['pod'] });
    expect(choose(j, 'broadcast')).toBeNull();
    const lines = choose(j, 'vanish')!;
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.some((l) => l.includes('Ares Drive'))).toBe(true);
    expect(j.ending).toBe('vanish');
    expect(pending(j)).toBe(false);
    expect(choose(j, 'vanish')).toBeNull();
    expect(epilogue(toThreshold(), 'vanish').some((l) => l.includes('Ares Drive'))).toBe(false);
  });

  it('keeps the save until the file is chosen', () => {
    const j = toThreshold();
    saveJourney(j);
    const back = loadJourney()!;
    expect(pending(back)).toBe(true);
    choose(back, 'vanish');
    saveJourney(back);
    expect(loadJourney()).toBeNull();
  });

  it('has four endings (Seal and Sell cut, 18 December 2026), each with a way in and an epilogue', () => {
    expect(ENDINGS.map((e) => e.id)).toEqual(['broadcast', 'unite', 'trade', 'vanish']);
    for (const e of ENDINGS) {
      expect(e.ways.length).toBeGreaterThan(0);
      expect(e.epilogue.filter((l) => !l.if).length).toBeGreaterThan(1);
    }
  });
});

describe('the Archive', () => {
  beforeEach(() => mem.clear());

  it('keeps journeys, endings, files and people between sessions', () => {
    const j = toThreshold({ flags: ['passengers', 'calloway_told'] });
    choose(j, 'vanish');
    const p = loadProfile();
    expect(p.archive.journeys).toEqual([]);
    recordJourney(p, journeyRecord(j));
    recordJourney(p, journeyRecord(j));
    const q = loadProfile();
    expect(q.archive.journeys.length).toBe(2);
    expect(q.archive.journeys[0]).toMatchObject({ end: 'through', ending: 'vanish' });
    expect(q.archive.endings).toEqual(['vanish']);
    expect(q.archive.files.length).toBe(1);
    expect(q.archive.people).toContain('The Okafor family');
    expect(q.archive.people).toContain('Governor Idris Calloway');
  });

  it('gives a profile from before the Archive an empty one', () => {
    mem.set('asteroid-blaster.profile.v1', JSON.stringify({ version: 1, earned: [] }));
    expect(loadProfile().archive).toEqual({ journeys: [], endings: [], files: [], people: [], records: [], sightings: [] });
  });
});

describe('the cut endings', () => {
  it('a save that took Seal or Sell chooses again', () => {
    
    const j = toThreshold();
    (j as { ending: string | null }).ending = 'seal';
    expect(migrate(JSON.parse(JSON.stringify(j)))!.ending).toBeNull();
    (j as { ending: string | null }).ending = 'trade';
    expect(migrate(JSON.parse(JSON.stringify(j)))!.ending).toBe('trade');
  });
});
