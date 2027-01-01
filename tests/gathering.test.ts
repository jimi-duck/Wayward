import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { GATHERING } from '../src/content/script/threshold';
import { SCRIPT } from '../src/content/script';
import { newJourney, sortieDef } from '../src/sim/journey';
import { stopAt } from '../src/sim/road';
import { World } from '../src/sim/world';

// The Threshold (living-world plan): everyone she helped comes, as hulls, and lines the lane to the gate.

/** Every flag that brings somebody (content/script/threshold.ts), as the jobs behind them leave them (sim/threads.ts counts the steps). */
// (the favours since 1 January 2027: Brook's crate makes Ilse a friend, Dov's recorder is the Survey's first step, content/favours.ts)
const HELPED = ['drift_walked', 'job_long_walk_won', 'friend_ilse', 'job_the_witness_won', 'job_pirate_toll_won', 'job_missing_shift_won', 'job_last_shift_won', 'friend_dov', 'job_voice_wire_won'];

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** Wane Rest, flown into with these flags; `finale`: bound for the Threshold, so Calloway waits at the gate. */
function wane(flags: string[], finale = false): World {
  const j = newJourney(5, false, 'road');
  const all = j.chart.systems.filter((s) => s.kind !== 'home').sort((a, b) => a.col - b.col);
  const k = all.findIndex((s) => stopAt(j.chart, s)?.script === 'l_wane');
  const line = all.slice(0, k + 1);
  j.trail = [j.chart.home, ...line.map((s) => s.id)];
  j.at = line[line.length - 1]!.id;
  j.status = 'sortie';
  j.dest = finale ? j.chart.edge : null;
  j.carry.flags.push('archive_woke', 'ship_stolen', 'on_road', ...flags);
  return new World(17, { mode: 'breakout', sortie: { ...sortieDef(j), situation: null, calloway: Infinity, place: null }, carry: j.carry });
}

function play(w: World, secs: number): void {
  for (let i = 0; i < secs / STEP; i++) {
    w.ship.invuln = 99; w.ship.vx = w.ship.vz = 0;
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    w.step(STEP, NO);
  }
}

describe('the gathering at the Threshold', () => {
  it('brings each ally on their own line, and every line is in the script', () => {
    const ids = new Set(SCRIPT.map((r) => r.id));
    for (const c of GATHERING) expect(ids.has(c.row)).toBe(true);
  });

  it('brings the ones she built, and lines them up short of the gate, either side of the lane', () => {
    const w = wane(['drift_walked']);
    expect(w.gathering).not.toBeNull();
    play(w, 150);
    const g = w.gathering!;
    expect(g.rows.sort()).toEqual(['th_walk']);
    expect(g.hulls).toHaveLength(4);
    for (const a of g.hulls) expect(a.civil).toBe(true);
    // given time they are in their places: well short of the gate, off the lane
    play(w, 45);
    const lane = w.bk!.lane;
    for (const a of g.hulls) {
      const d = Math.hypot(a.x - lane.x, a.z - lane.z);
      expect(d).toBeGreaterThan(420);
      expect(d).toBeLessThan(700);
    }
  });

  // (Thane, the gathering and every ally went unheard: Calloway called first, and her fight never let up; 25 December 2026)
  it('has everyone she helped there before Calloway’s last card, and each of them heard once', () => {
    const w = wane(HELPED, true);
    const last = w.bk!.def.nemesis!.finale!.id;
    let finale = 0;
    for (let i = 0; i < 90 / STEP && !finale; i++) {
      w.ship.invuln = 99;
      // flown straight down the lane, the quickest anyone flies it
      const g = w.bk!.lane, d = Math.hypot(g.x - w.ship.x, g.z - w.ship.z) || 1;
      w.ship.vx = (g.x - w.ship.x) / d * 39; w.ship.vz = (g.z - w.ship.z) / d * 39;
      const open = w.comms ?? w.call;
      if (open?.def.id === last) finale = w.runTime; else if (open) w.answer(open.def.choices[0]!.id);
      w.step(STEP, NO);
    }
    expect(finale).toBeGreaterThan(0);
    // every ship is on the lane before she calls, Thane has been heard, and at least two of those who came
    expect(w.gathering!.rows.sort()).toEqual(GATHERING.map((c) => c.row).sort());
    const heard = GATHERING.filter((c) => w.floor.log.some((l) => l.id === `story_${c.row}`));
    expect(w.floor.log.some((l) => l.id === 'story_th_thane')).toBe(true);
    expect(heard.length).toBeGreaterThanOrEqual(2);
    // the rest are not told late, over her fight: they are named at the last relay instead (sim/relaywake.ts callCover)
    w.answer(w.comms!.def.choices[0]!.id);
    play(w, 20);
    expect(GATHERING.filter((c) => w.floor.log.some((l) => l.id === `story_${c.row}`))).toEqual(heard);
  });

  it('brings nobody she did not help', () => {
    const w = wane([]);
    play(w, 90);
    expect(w.gathering!.hulls).toHaveLength(0);
  });
});
