import { describe, expect, it } from 'vitest';
import { NETWORK, passedWord, sentinelState, storySoFar } from '../src/sim/sofar';
import { MEMORY, WORD_FORCED, WORD_TRUSTED } from '../src/content/sentinels';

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

// the network passes word down the line, and each Sentinel gives back its own memory of the night (content/sentinels.ts)
describe('the Sentinels’ word and memories', () => {
  it('passes the last one’s word: told the truth, or forced dark; nothing after only the first gate', () => {
    expect(passedWord('halden', new Set(['relay_first']))).toBeNull();
    expect(passedWord('narrows', new Set(['relay_first', 'relay_halden']))).toBe('trusted');
    expect(passedWord('narrows', new Set(['relay_first', 'relay_halden', 'relay_halden_forced']))).toBe('forced');
    expect(passedWord('rift', new Set(['relay_first', 'relay_halden', 'relay_narrows', 'relay_m_kessel']))).toBe('trusted');
  });
  it('keeps every memory and word to a radio line, for a Sentinel on the network', () => {
    for (const [k, l] of Object.entries(MEMORY)) {
      expect(NETWORK).toContain(k);
      expect(l.split(/\s+/).length).toBeLessThanOrEqual(32);
    }
    for (const l of [WORD_TRUSTED, WORD_FORCED]) expect(l.split(/\s+/).length).toBeLessThanOrEqual(32);
  });
});
