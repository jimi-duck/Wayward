import { describe, expect, it } from 'vitest';
import { stepPickups, type Pickup } from '../src/sim/pickups';
import type { ShipState } from '../src/sim/ship';

// Loose finds are things among things: thrown free they carry on, they glance off rock, and the tractor still brings them home.

const ship = (x = 0, z = 0) => ({ x, z, vx: 0, vz: 0 }) as unknown as ShipState;
const crystal = (x: number, z: number, vx: number, vz: number): Pickup => ({ id: 1, kind: 'crystal', x, z, vx, vz, life: 99, value: 1, age: 1 });

describe('loose finds', () => {
  it('drift on the way they were thrown, out of the tractor’s reach', () => {
    const p = crystal(100, 0, 6, 0);
    for (let i = 0; i < 60; i++) stepPickups([p], ship(), 10, 1 / 60);
    // a second's drift: a few units, not a stop dead
    expect(p.x - 100).toBeGreaterThan(2.5);
  });

  it('glance off rock instead of passing through it', () => {
    const p = crystal(100, 0, 20, 0);
    const rock = { x: 110, z: 0, r: 5, vx: 0, vz: 0 };
    let inside = false;
    for (let i = 0; i < 120; i++) {
      stepPickups([p], ship(), 10, 1 / 60, [rock]);
      if (Math.hypot(p.x - rock.x, p.z - rock.z) < rock.r * 0.9) inside = true;
    }
    expect(inside).toBe(false);
    expect(p.x).toBeLessThan(rock.x);
    expect(p.vx).toBeLessThanOrEqual(0.5);
  });

  it('still come home to the tractor, past rock', () => {
    const list = [crystal(8, 0, 0, 0)];
    const rock = { x: 4, z: 0.5, r: 1.2, vx: 0, vz: 0 };
    let got = 0;
    for (let i = 0; i < 180 && !got; i++) got += stepPickups(list, ship(), 12, 1 / 60, [rock]).length;
    expect(got).toBe(1);
  });
});
