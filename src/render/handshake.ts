// ── the relay's handshake, on her hull ────────────────────────────────────
// While ADA-1 talks to a Sentinel (the uplink's ring, or a hearing's link), the Wayward's lights stutter in a
// handshake's rhythm: two short dips, a long one, then a beat of quiet, again and again, so the talk shows on the ship
// and not only in the HUD's "ADA-1 · talking to the Sentinel". With reduced motion they hold a steady half-light.
// No Three.js here: sector.ts feeds the level to render/wayward.ts setLightLevel.

/** Seconds a handshake's beat lasts. */
export const HANDSHAKE_BEAT = 1.6;
/** The dips in one beat: when each starts and how long it lasts (seconds). */
const DIPS: readonly (readonly [number, number])[] = [[0, 0.07], [0.16, 0.07], [0.34, 0.26]];
/** How dark a dip goes, and the reduced-motion level. */
export const HANDSHAKE_LOW = 0.2;
export const HANDSHAKE_STEADY = 0.6;

/** Her light level (1 as she is) at time `t` (seconds) while the handshake runs. */
export function handshakeLight(t: number, reduced = false): number {
  if (reduced) return HANDSHAKE_STEADY;
  const u = ((t % HANDSHAKE_BEAT) + HANDSHAKE_BEAT) % HANDSHAKE_BEAT;
  return DIPS.some(([at, len]) => u >= at && u < at + len) ? HANDSHAKE_LOW : 1;
}
