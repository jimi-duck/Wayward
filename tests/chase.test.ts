import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { HELD_FLAG, HELD_SILENT_HEAT } from '../src/content/capture';
import { type SortieResult } from '../src/sim/breakout';
import { endSortie, newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { captainDue } from '../src/sim/notice';
import { journeyAtHub } from '../src/sim/skip';
import { newRun } from '../src/sim/run';
import { World } from '../src/sim/world';

// The chase as a story (story delivery plan, pillar 5): a hub's Wanted runs through named clocks, and a capture by
// Calloway in a hub is a scene she is let go from, not the end of the journey.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** A hub journey at Halden's Reach, as if flown there. */
function halden(seed = 5): Journey {
  const j = newJourney(seed, false, 'road', undefined, true);
  const line = j.chart.systems.filter((s) => s.col >= 1 && s.col <= 3).sort((a, b) => a.col - b.col);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'sortie';
  j.dest = null;
  j.carry.flags.push('archive_woke', 'ship_stolen', 'codes_passed');
  return j;
}

function world(j: Journey): World {
  const def = sortieDef(j);
  return new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0 }, carry: j.carry });
}

function result(j: Journey, o: Partial<SortieResult> = {}): SortieResult {
  const r = newRun(1);
  return { ended: 'destroyed', time: 180, carry: { ...j.carry, plates: 0, cyrite: 40, supplies: 30 }, run: r, calloway: true, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {}, ...o };
}

/** Run a few steps, gathering the notices' headlines and answering any card with its first answer. */
function steps(w: World, n: number, seen: string[]): void {
  for (let i = 0; i < n; i++) {
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    w.step(STEP, NO);
    for (const e of w.drain()) if (e.type === 'storyNotice') seen.push(`${e.headline} | ${e.reason ?? ''}`);
  }
}

describe('the chase as a story', () => {
  it('sends the captain her Wanted brought, but never into the middle of a scene', () => {
    for (const scene of [true, false]) {
      const j = journeyAtHub(7, undefined, 'last');
      j.status = 'sortie';
      // along Oren's lights, or with nothing but the Sentinel left to do
      j.carry.flags.push('oren_asked', 'berth_last_oren', 'light_1', 'light_2', 'light_3', 'implant_kept', ...(scene ? [] : ['lamp_1', 'lamp_2', 'lamp_3']));
      const w = world(j), seen: string[] = [];
      w.sortie.notice.captain = captainDue(j.notice, 'custody', j.day);
      expect(w.sortie.notice.captain).not.toBeNull();
      w.captainAt = 1;
      steps(w, 60 * 20, seen);
      expect(w.captainMet, scene ? 'by the lights' : 'at the gate').toBe(!scene);
    }
  });

  it('runs each of the hub’s clocks as Wanted crosses it, and tells only the one that shuts on her', () => {
    const w = world(halden());
    const seen: string[] = [];
    steps(w, 30, seen);
    const [alerted, cutter, shut] = HUBS.halden!.clocks;
    w.bk!.heat = alerted!.at;
    steps(w, 2, seen);
    expect(w.clocksHit).toBe(1);
    w.bk!.heat = cutter!.at;
    const before = w.runTime;
    // (it was Calloway herself, until 1 January 2027: she is met four times, and never because a bar filled up)
    expect([w.captainAt, w.callowayAt]).toEqual([Infinity, Infinity]);
    steps(w, 2, seen);
    expect(w.captainAt).toBeLessThanOrEqual(before + 41);
    expect(w.callowayAt).toBe(Infinity);
    // (the captain's card would open and hold the world: this test is about the clocks)
    w.captainAt = Infinity;
    w.bk!.heat = shut!.at;
    steps(w, 2, seen);
    expect(w.portShut).toBe(true);
    w.bk!.heat = 0.3;
    steps(w, 2, seen);
    expect(w.portShut).toBe(false);
    // the rest is on the Wanted bar, and ADA-1's answer when asked (owner, 1 January 2027; a notice can wait its turn, so the run goes on a little)
    steps(w, 60 * 30, seen);
    expect(HUBS.halden!.clocks.filter((c) => seen.some((s) => s.startsWith(c.name))).map((c) => c.name)).toEqual([shut!.name]);
  });

  it('lets her go after a capture in a hub system: the questions first, then the same system again', () => {
    let held = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const j = halden(seed);
      const at = j.at;
      const out = endSortie(j, result(j));
      expect(out.kind).not.toBe('captured');
      if (out.kind !== 'held') continue;
      held++;
      expect(j.status).toBe('sortie');
      expect(j.at).toBe(at);
      expect(j.carry.flags).toContain(HELD_FLAG);
      const w = world(j);
      for (let i = 0; i < 30 / STEP && !w.comms; i++) w.step(STEP, NO);
      expect(w.comms?.def.id).toBe('calloway_held');
      w.answer('silent');
      expect(w.flags.has(HELD_FLAG)).toBe(false);
      expect(w.bk!.heat).toBeGreaterThanOrEqual(HELD_SILENT_HEAT - 0.01);
    }
    expect(held).toBeGreaterThan(0);
  });
});
