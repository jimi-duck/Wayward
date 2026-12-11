import { describe, expect, it } from 'vitest';
import { NETWORK, sentinelState, storySoFar } from '../src/sim/sofar';

// the Story so far page (owner, 11 December 2026): the world, the Sentinels reached and the next asleep, what she knows, who hunts her
describe('the story so far', () => {
  const name = (s: string) => s;
  it('before ADA-1: the world and her place in it, no Sentinels', () => {
    const v = storySoFar([], name, -1);
    expect(v.world).toHaveLength(3);
    expect(v.world[2]).toMatch(/Cerro/);
    expect(v.sentinels).toEqual([]);
    expect(v.awake).toBe(0);
  });
  it('lists the Sentinels reached, then the next asleep, and counts the network', () => {
    const v = storySoFar(['core_met', 'ship_stolen', 'relay_first', 'relay_halden', 'relay_narrows', 'relay_m_kessel_forced', 'relay_m_kessel', 'calloway_asked'], name, 2);
    expect(v.sentinels.map((s) => [s.script, s.state])).toEqual([['first', 'awake'], ['halden', 'awake'], ['narrows', 'awake'], ['m_kessel', 'dark'], ['rift', 'asleep']]);
    expect(v.awake).toBe(4);
    expect(v.of).toBe(NETWORK.length);
    expect(v.world[2]).toMatch(/Wake the Sentinels/);
    expect(v.hunters.join(' ')).toMatch(/Calloway/);
  });
  it('reads a Narrows woken by its broadcast as awake', () => {
    expect(sentinelState('narrows', new Set(['relay_broadcast']))).toBe('awake');
  });
});
