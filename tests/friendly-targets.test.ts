import { describe, expect, it } from 'vitest';
import { newJourney, sortieDef } from '../src/sim/journey';
import { World } from '../src/sim/world';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';

const input = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });

function level(): World {
  const j = newJourney(7);
  const def = { ...sortieDef(j), home: false, first: false, safe: false, situation: undefined, kind: 'transit' as const, thren: 0 };
  const w = new World(5, { mode: 'breakout', sortie: def, carry: j.carry });
  w.skipTraining();
  return w;
}

/** A neutral cargo ship, 60 units dead ahead. */
function hauler(w: World) {
  const s = w.ship;
  const al = w.spawnHostile('freighter', { x: s.x + 60, y: 0, z: s.z }, null, true);
  al.ward = { act: 'pass', temper: 'meek', hx: al.x, hz: al.z, ring: 0, warned: 0, tag: 'Hauler' };
  return al;
}

describe('friendly hulls and the seeker', () => {
  it('leaves a neutral hull out of the lock and out of the arcs', () => {
    const w = level();
    w.ship.heading = 0;
    const al = hauler(w);
    expect(w.friendly(al)).toBe(true);
    expect(w.targets().ships.includes(al as never)).toBe(false);
    expect((w as unknown as { reachableHulls: () => Array<{ id: number }> }).reachableHulls().some((h) => h.id === al.id)).toBe(false);
  });

  it('locks a strike job’s cargo ship, and one she has fired on', () => {
    const w = level();
    const prey = hauler(w);
    prey.prey = true;
    expect(w.friendly(prey)).toBe(false);
    expect(w.targets().ships.some((x) => x.id === prey.id)).toBe(true);
    const other = hauler(w);
    expect(w.friendly(other)).toBe(true);
    w.hurtAlien(other, 0.1, 'laser', other.x, 0, other.z);
    expect(w.friendly(other)).toBe(false);
    w.step(STEP, input());
  });

  it('does not make a job’s own fleet fair game', () => {
    const w = level();
    const fleet = hauler(w);
    fleet.job = true;
    w.hurtAlien(fleet, 0.1, 'laser', fleet.x, 0, fleet.z);
    expect(w.friendly(fleet)).toBe(true);
  });
});
