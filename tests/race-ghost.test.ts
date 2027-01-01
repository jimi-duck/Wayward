import { describe, expect, it } from 'vitest';
import { TRACKS, TRIAL } from '../src/content/race';
import { IDLE_RACE, type RaceControls } from '../src/sim/race/drive';
import { decodeGhost, encodeGhost, Ghost, goldRun, medalFor, medalTimes, trialControls, trialWorld } from '../src/sim/race/ghost';

// The time trial (docs/RACE.md "Time trial"): a ghost is only the presses, and played back it flies the same race.

describe('race ghosts', () => {
  it('a tape comes back from its text press for press', () => {
    const tape: RaceControls[] = [];
    for (let k = 0; k < 900; k++) {
      tape.push(trialControls({ turn: Math.sin(k * 0.05), thrust: k % 200 < 150 ? 1 : 0.5, drift: k % 90 > 60, boost: k % 300 > 280, item: false, back: k % 400 > 390 }));
    }
    const back = decodeGhost(encodeGhost(tape));
    expect(back).toEqual(tape);
    expect(decodeGhost('not base64 at all!')).toEqual([]);
    expect(decodeGhost(encodeGhost([]))).toEqual([]);
  });

  it('a press is kept to the tape steps, and a keyboard run is a few bytes', () => {
    const c = trialControls({ turn: 0.337, thrust: 0.91, drift: true, boost: false, item: true });
    expect(c.turn * TRIAL.turnSteps).toBe(Math.round(0.337 * TRIAL.turnSteps));
    expect(c.item).toBe(false);
    const keys = [...Array(600).fill({ ...IDLE_RACE, thrust: 1 }), ...Array(120).fill({ ...IDLE_RACE, thrust: 1, turn: -1 })];
    expect(encodeGhost(keys.map(trialControls)).length).toBeLessThan(20);
  });

  it('a trial has no pods and nobody else', () => {
    const w = trialWorld('kellern', 'g_striker');
    expect(w.state.trial).toBe(true);
    expect(w.state.racers.filter(Boolean)).toHaveLength(1);
    for (let k = 0; k < 60 * 40; k++) w.step([{ ...IDLE_RACE, thrust: 1 }]);
    expect(w.events.some((e) => e.type === 'crate')).toBe(false);
    expect(w.state.racers[0]!.item).toBe('');
  });

  for (const tr of TRACKS) {
    it(`${tr.id}: a ghost replays its run exactly, a whole race under 10 KB, and gold is the gold ghost's time`, () => {
      const run = goldRun(tr.id);
      expect(run.time).toBeGreaterThan(0);
      const text = encodeGhost(run.tape);
      // the plan's budget is 10 KB a lap: a whole race of three fits in it
      expect(text.length).toBeLessThan(10_000);
      // flown again from its text in a fresh world, the ghost's race ends on the same step in the same state
      const g = new Ghost(tr.id, run.ship, decodeGhost(text)), again = goldRun(tr.id);
      for (let k = 0; k < run.tape.length; k++) g.step();
      expect(g.world.state.racers[0]!.finish).toBe(run.time);
      expect(g.world.state.racers[0]!.laps).toEqual(run.laps);
      expect(again.time).toBe(run.time);
      // TRIAL.gold is this time rounded up to the tenth: beat the gold ghost and it's gold (run the test to see the times)
      expect({ track: tr.id, gold: TRIAL.gold[tr.id] }).toEqual({ track: tr.id, gold: Math.ceil(run.time * 10 - 1e-6) / 10 });
      expect(medalFor(tr.id, run.time)).toBe('gold');
    });
  }

  it('medals go by the times: silver and bronze a little slower than gold', () => {
    const m = medalTimes('kellern');
    expect(m.silver).toBeGreaterThan(m.gold);
    expect(m.bronze).toBeGreaterThan(m.silver);
    expect(medalFor('kellern', m.gold + 0.05)).toBe('silver');
    expect(medalFor('kellern', m.silver + 0.05)).toBe('bronze');
    expect(medalFor('kellern', m.bronze + 0.05)).toBe(null);
    expect(medalFor('kellern', -1)).toBe(null);
  });
});
