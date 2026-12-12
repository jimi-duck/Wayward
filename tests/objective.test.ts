import { describe, expect, it } from 'vitest';
import { autoCourse, endSortie, newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { newRun } from '../src/sim/run';
import type { SortieResult } from '../src/sim/breakout';
import { World } from '../src/sim/world';
import { goalOf } from '../src/sim/goal';
import { guideTarget, hudLead } from '../src/sim/guide';
import { courseTitle } from '../src/sim/objective';
import { lessonOf } from '../src/sim/tutor';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';

// What the objective says against what she sees (owner, 11 December 2026: "what the objectives are vs what I see"): the HUD's title,
// the pause card and the marker agree, and a "Jump to …" names the system the gate really goes to.

const input = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });

/** A road journey with the hubs, past Cerro: standing in the first system. */
function first(seed: number, flags: string[]): Journey {
  const j = newJourney(seed, false, 'road', undefined, true);
  const r = newRun(1);
  r.escaped = true;
  const res: SortieResult = { ended: 'jumped', time: 180, carry: { ...j.carry, plates: 3 }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {} };
  endSortie(j, res);
  autoCourse(j);
  j.carry.flags.push(...flags);
  return j;
}
const level = (j: Journey): World => {
  const w = new World(5, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
  w.skipTraining();
  w.fuel = w.tankCap;
  return w;
};
const fly = (w: World, seconds: number): void => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) { w.ship.invuln = 1; w.step(STEP, input()); }
};

describe('objective vs marker', () => {
  it('the first system: the Sentinel is the objective while the gate waits on it, then the jump names Halden’s Reach', () => {
    const w = level(first(3, ['ship_stolen', 'hull_repainted', 'archive_woke']));
    fly(w, 1);
    expect(w.gateWhy).toBe('reactivate the Sentinel');
    expect(courseTitle(w)?.text).toBe('Reactivate the Sentinel');
    expect(goalOf(w).goal).toBe('Reactivate the Sentinel');
    expect(guideTarget(w)?.kind).toBe('relay');
    w.flags.add('relay_first');
    fly(w, 1);
    expect(w.storyGoal().main).toBe('Jump to Halden’s Reach');
    expect(goalOf(w).goal).toBe('Jump to Halden’s Reach');
    expect(guideTarget(w)?.kind).toBe('lane');
  });

  it('while Ned holds her for the letter, nothing points at the gate', () => {
    const w = level(first(3, ['ship_stolen', 'hull_repainted']));
    fly(w, 1);
    if (!w.letterDue) return; // (a seed whose letter is read already)
    expect(guideTarget(w)?.kind).not.toBe('lane');
    expect(goalOf(w).goal).toBe('Stand by for Ned');
  });

  it('Cerro’s lessons: the tape and radar lead to what the lesson names, not the Jump Gate', () => {
    const j = newJourney(3, false, 'road', undefined, true);
    const w = new World(5, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
    w.train();
    fly(w, 1);
    const les = lessonOf(w);
    expect(les).toBeTruthy();
    const lead = hudLead(w);
    if (les!.mark) expect(lead && Math.hypot(lead.x - les!.mark.x, lead.z - les!.mark.z)).toBeLessThan(0.5);
    else expect(lead).toBeNull();
  });
});
