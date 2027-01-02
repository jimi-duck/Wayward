import { describe, expect, it } from 'vitest';
import { choices } from '../src/sim/endings';
import { journeyAtHub } from '../src/sim/skip';
import { BY_YARDS, holdBudget } from './budget';

describe('the message budget, Yard Nine to the last gate', () => {
  it('shows her no more than each system allows, and leaves her every ending the story can', () => {
    const j = journeyAtHub(5000, undefined, 'yards'), has = (f: string) => j.carry.flags.includes(f);
    holdBudget(j, ['y_nine', 'breaker', 'tollgate', 'h_forge', 'seam', 'l_toll', 'l_wane'], BY_YARDS);
    expect([j.status, j.end]).toEqual(['over', 'through']);
    // the whole file is on the way, and so are Kessel Hold and the Drift. Only Calloway's own ending asks for more: that she was won over
    const open = choices(j).filter((c) => c.open).map((c) => c.def.id);
    expect(open).toEqual(expect.arrayContaining(['broadcast', 'unite', 'vanish']));
    expect(open.includes('trade')).toBe(has('calloway_turned') || has('calloway_told'));
  }, 180_000);
});
