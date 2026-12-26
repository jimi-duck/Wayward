import { describe, expect, it } from 'vitest';
import { guideTarget } from '../src/sim/guide';
import { NAV_NOISE, NAV_SETTLE, World } from '../src/sim/world';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { autoCourse, endSortie, newJourney, sortieDef } from '../src/sim/journey';
import { newRun } from '../src/sim/run';
import type { SortieResult } from '../src/sim/breakout';

// A jammed Jump Gate (World.navNoise: a cloud, or Thren close by) throws its mark about. Up close the mark has to sit on the ring,
// or the HUD reads "13 m · Inside" a few hundred metres from the gate and she waits there for a jump that never comes
// (owner, 26 December 2026, Ringhold: "jump gate isn't working").

const idle = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });

function jammed(dist: number): World {
  // Ringhold, the hull hers and its Sentinel woken: the gate is open
  const j = newJourney(7, false, 'road', undefined, true);
  const r = newRun(1);
  r.escaped = true;
  const res: SortieResult = { ended: 'jumped', time: 180, carry: { ...j.carry, plates: 3 }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {} };
  endSortie(j, res);
  autoCourse(j);
  j.carry.flags.push('archive_woke', 'ship_stolen', 'codes_passed', 'hull_repainted', 'relay_first');
  const w = new World(5, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
  w.skipTraining();
  const b = w.bk!;
  w.ship.x = b.lane.x - dist; w.ship.z = b.lane.z; w.ship.vx = w.ship.vz = 0;
  w.navNoise = 1;
  return w;
}

describe('a jammed Jump Gate', () => {
  it('still wanders from afar', () => {
    const w = jammed(600);
    let most = 0;
    for (let i = 0; i < 40; i++) { w.runTime = i * 0.37; const g = guideTarget(w)!; most = Math.max(most, Math.hypot(g.x - w.bk!.lane.x, g.z - w.bk!.lane.z)); }
    expect(most).toBeGreaterThan(NAV_NOISE * 0.5);
  });

  it('holds its mark on the ring once she is close', () => {
    const w = jammed(NAV_SETTLE - 1);
    for (let i = 0; i < 40; i++) {
      w.runTime = i * 0.37;
      const g = guideTarget(w)!;
      expect(g.kind).toBe('lane');
      expect(Math.hypot(g.x - w.bk!.lane.x, g.z - w.bk!.lane.z)).toBe(0);
    }
  });

  it('takes her through when she flies onto the mark, jammed all the way in', () => {
    const w = jammed(300);
    for (let i = 0; i < 60 * 90 && w.phase !== 'over'; i++) {
      if (w.phase === 'comms') { w.answer(0); continue; }
      w.navNoise = 1;
      const g = guideTarget(w)!, s = w.ship;
      // fly straight at the mark, at a crawl, and sit on it
      const dx = g.x - s.x, dz = g.z - s.z, d = Math.hypot(dx, dz), v = Math.min(8, d);
      s.vx = d > 0.5 ? (dx / d) * v : 0; s.vz = d > 0.5 ? (dz / d) * v : 0;
      s.invuln = 1;
      w.step(STEP, idle());
    }
    expect(w.phase, `${w.phase} dl ${Math.hypot(w.ship.x - w.bk!.lane.x, w.ship.z - w.bk!.lane.z).toFixed(1)} ${w.bk!.def.name} ${w.gateWhy}`).toBe('over');
    expect(w.result().ended).toBe('jumped');
  });
});
