import { describe, expect, it } from 'vitest';
import { BEAT_REST, INTRO, lineHold } from '../src/content/intro';

// the intro (owner, 11 December 2026; docs/LORE.md): the regime first, then the Lantern, then Juno; short enough to read
describe('the intro', () => {
  it('runs broadcast, Lantern, then her, in lines a player can read', () => {
    // the broadcast's beats, then the Lantern's, then her title card (owner's copy, 12 December 2026)
    const order = INTRO.map((b) => b.voice).join(' ');
    expect(order).toMatch(/^(cps )+(lantern )+her$/);
    for (const b of INTRO) {
      expect(b.lines.length).toBeLessThanOrEqual(3);
      for (const l of b.lines) expect(l.split(/\s+/).length).toBeLessThanOrEqual(28); // the owner's own lines run to 26
    }
    // about two minutes in all if nobody taps (a tap brings the next line at once): unhurried, owner 12 December 2026
    const secs = INTRO.reduce((s, b) => s + b.lines.reduce((a, l) => a + lineHold(l), 0) + BEAT_REST, 0);
    expect(secs).toBeGreaterThan(90);
    expect(secs).toBeLessThan(130);
  });
});
