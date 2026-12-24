import { describe, expect, it } from 'vitest';
import { HANDSHAKE_BEAT, HANDSHAKE_LOW, HANDSHAKE_STEADY, handshakeLight } from '../src/render/handshake';

// The relay's handshake on her hull: her lights stutter while ADA-1 talks to a Sentinel, steady with reduced motion.
describe('the handshake flicker', () => {
  it('dips three times a beat and is lit most of it', () => {
    const n = 960, lv = Array.from({ length: n }, (_, i) => handshakeLight((i / n) * HANDSHAKE_BEAT));
    const dips = lv.filter((v, i) => v === HANDSHAKE_LOW && lv[(i + n - 1) % n] === 1).length;
    expect(dips).toBe(3);
    expect(lv.filter((v) => v === 1).length / n).toBeGreaterThan(0.6);
  });
  it('repeats every beat', () => {
    for (const t of [0.05, 0.2, 0.5, 1.1]) expect(handshakeLight(t + 3 * HANDSHAKE_BEAT)).toBe(handshakeLight(t));
  });
  it('holds steady with reduced motion', () => {
    for (const t of [0, 0.05, 0.4, 1.3]) expect(handshakeLight(t, true)).toBe(HANDSHAKE_STEADY);
  });
});
