import { datan2, dcos, dexp, dhypot, dlog, dpow, dsin } from './dmath';

// ── fingerprints ───────────────────────────────────────────────────────────
// A two-player duel only works if both devices compute the same bits. These
// hash numbers by their exact bits (FNV-1a over the two 32-bit words), so two
// devices that print the same fingerprint agree to the last digit.
// tools/determinism.html shows them on any device; tests/determinism.test.ts
// pins the maths one.

/** A running FNV-1a hash over the exact bits of numbers. */
export class BitsHash {
  private h = 0x811c9dc5;
  private readonly view = new DataView(new ArrayBuffer(8));
  add(x: number): this {
    this.view.setFloat64(0, x);
    for (let i = 0; i < 8; i++) { this.h ^= this.view.getUint8(i); this.h = Math.imul(this.h, 0x01000193); }
    return this;
  }
  get hex(): string { return (this.h >>> 0).toString(16).padStart(8, '0'); }
}

/** Hash of the deterministic maths over 5,000 seeded inputs, wide ranges included. */
export function dmathFingerprint(): string {
  const h = new BitsHash();
  let s = 12345;
  const r = () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 5000; i++) {
    const x = (r() - 0.5) * 2 * dpow(10, r() * 6 - 2), y = (r() - 0.5) * 2 * dpow(10, r() * 6 - 2);
    const p = r() * 3;
    h.add(dsin(x)).add(dcos(x)).add(datan2(y, x)).add(dhypot(x, y)).add(dexp(x / 100))
      .add(dlog(Math.abs(y) + 1e-9)).add(dpow(p, x / 300));
  }
  return h.hex;
}
