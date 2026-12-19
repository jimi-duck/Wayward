// ── deterministic maths ────────────────────────────────────────────────────
// ECMAScript lets each engine approximate Math.sin, cos, atan2, exp, log, pow
// and hypot its own way, so Chrome and Safari can disagree in the last digit.
// A single player never notices; two devices running one duel do, because a
// digit apart at step 1,000 is a ship somewhere else by step 5,000.
//
// These are ports of the fdlibm routines (the reference most engines started
// from), written with only + - * /, Math.sqrt, Math.round and bit access, all
// of which IEEE 754 fixes exactly. Every engine therefore returns the same
// bits. Accuracy is within a unit or two of the last place, which is all the
// simulation needs. `src/sim` uses these instead of Math; the renderer does
// not have to.

const buf = new DataView(new ArrayBuffer(8));
function hiWord(x: number): number { buf.setFloat64(0, x); return buf.getUint32(0); }
function withHiWord(x: number, hi: number): number { buf.setFloat64(0, x); buf.setUint32(0, hi >>> 0); return buf.getFloat64(0); }
/** 2^k for -1022 <= k <= 1023, built from its bits. */
function pow2(k: number): number { buf.setUint32(0, ((k + 1023) << 20) >>> 0); buf.setUint32(4, 0); return buf.getFloat64(0); }
function scalb(x: number, k: number): number {
  if (k > 1023) { x *= pow2(1023); k -= 1023; if (k > 1023) k = 1023; }
  else if (k < -1022) { x *= pow2(-1022); k += 1022; if (k < -1022) k = -1022; }
  return x * pow2(k);
}

const PI = 3.141592653589793;
const PIO2 = 1.5707963267948966;

// sin and cos: reduce to [-pi/4, pi/4] with a two-part pi/2, then the kernels.
const INVPIO2 = 6.36619772367581382433e-01;
const PIO2_1 = 1.57079632673412561417e+00;
const PIO2_1T = 6.07710050650619224932e-11;
const S1 = -1.66666666666666324348e-01, S2 = 8.33333333332248946124e-03, S3 = -1.98412698298579493134e-04,
  S4 = 2.75573137070700676789e-06, S5 = -2.50507602534068634195e-08, S6 = 1.58969099521155010221e-10;
const C1 = 4.16666666666666019037e-02, C2 = -1.38888888888741095749e-03, C3 = 2.48015872894767294178e-05,
  C4 = -2.75573143513906633035e-07, C5 = 2.08757232129817482790e-09, C6 = -1.13596475577881948265e-11;

function ksin(x: number): number {
  const z = x * x, v = z * x;
  const r = S2 + z * (S3 + z * (S4 + z * (S5 + z * S6)));
  return x + v * (S1 + z * r);
}
function kcos(x: number): number {
  const z = x * x;
  const r = z * (C1 + z * (C2 + z * (C3 + z * (C4 + z * (C5 + z * C6)))));
  const hz = 0.5 * z, w = 1 - hz;
  return w + (((1 - w) - hz) + z * r);
}
/** Quadrant and remainder of x / (pi/2). */
function reduce(x: number): [number, number] {
  const n = Math.round(x * INVPIO2);
  const r = (x - n * PIO2_1) - n * PIO2_1T;
  return [((n % 4) + 4) % 4, r];
}

export function dsin(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (x > -0.7853981633974483 && x < 0.7853981633974483) return ksin(x);
  const [q, r] = reduce(x);
  return q === 0 ? ksin(r) : q === 1 ? kcos(r) : q === 2 ? -ksin(r) : -kcos(r);
}

export function dcos(x: number): number {
  if (!Number.isFinite(x)) return NaN;
  if (x > -0.7853981633974483 && x < 0.7853981633974483) return kcos(x);
  const [q, r] = reduce(x);
  return q === 0 ? kcos(r) : q === 1 ? -ksin(r) : q === 2 ? -kcos(r) : ksin(r);
}

// atan and atan2.
const ATANHI = [4.63647609000806093515e-01, 7.85398163397448278999e-01, 9.82793723247329054082e-01, 1.57079632679489655800e+00];
const ATANLO = [2.26987774529616870924e-17, 3.06161699786838301793e-17, 1.39033110312309984516e-17, 6.12323399573676603587e-17];
const AT0 = 3.33333333333329318027e-01, AT1 = -1.99999999998764832476e-01, AT2 = 1.42857142725034663711e-01,
  AT3 = -1.11111104054623557880e-01, AT4 = 9.09088713343650656196e-02, AT5 = -7.69187620504482999495e-02,
  AT6 = 6.66107313738753120669e-02, AT7 = -5.83357013379057348645e-02, AT8 = 4.97687799461593236017e-02,
  AT9 = -3.65315727442169155270e-02, AT10 = 1.62858201153657823623e-02;

export function datan(x: number): number {
  if (Number.isNaN(x)) return NaN;
  const neg = x < 0;
  let a = neg ? -x : x;
  if (a >= 7.37869762948382064640e+19) return neg ? -PIO2 : PIO2;
  let id = -1;
  if (a < 0.4375) {
    if (a < 3.725290298461914e-9) return x;
  } else if (a < 1.1875) {
    if (a < 0.6875) { id = 0; a = (2 * a - 1) / (2 + a); } else { id = 1; a = (a - 1) / (a + 1); }
  } else if (a < 2.4375) { id = 2; a = (a - 1.5) / (1 + 1.5 * a); } else { id = 3; a = -1 / a; }
  const z = a * a, w = z * z;
  const s1 = z * (AT0 + w * (AT2 + w * (AT4 + w * (AT6 + w * (AT8 + w * AT10)))));
  const s2 = w * (AT1 + w * (AT3 + w * (AT5 + w * (AT7 + w * AT9))));
  if (id < 0) { const r = a - a * (s1 + s2); return neg ? -r : r; }
  const r = ATANHI[id]! - ((a * (s1 + s2) - ATANLO[id]!) - a);
  return neg ? -r : r;
}

export function datan2(y: number, x: number): number {
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (y === 0) return x < 0 || Object.is(x, -0) ? (Object.is(y, -0) ? -PI : PI) : y;
  if (x === 0) return y > 0 ? PIO2 : -PIO2;
  if (!Number.isFinite(x) || !Number.isFinite(y)) {
    if (!Number.isFinite(y) && !Number.isFinite(x)) { const q = x > 0 ? PI / 4 : 3 * PI / 4; return y > 0 ? q : -q; }
    if (!Number.isFinite(y)) return y > 0 ? PIO2 : -PIO2;
    return x > 0 ? (y > 0 ? 0 : -0) : (y > 0 ? PI : -PI);
  }
  const a = datan(Math.abs(y / x));
  if (x > 0) return y > 0 ? a : -a;
  return y > 0 ? PI - a : a - PI;
}

// exp and log.
const LN2_HI = 6.93147180369123816490e-01, LN2_LO = 1.90821492927058770002e-10, INVLN2 = 1.44269504088896338700e+00;
const P1 = 1.66666666666666019037e-01, P2 = -2.77777777770155933842e-03, P3 = 6.61375632143793436117e-05,
  P4 = -1.65339022054652515390e-06, P5 = 4.13813679705723846039e-08;

export function dexp(x: number): number {
  if (Number.isNaN(x)) return NaN;
  if (x > 709.782712893384) return Infinity;
  if (x < -745.1332191019411) return 0;
  if (x > -3.725290298461914e-9 && x < 3.725290298461914e-9) return 1 + x;
  const k = Math.round(x * INVLN2);
  const hi = x - k * LN2_HI, lo = k * LN2_LO, r = hi - lo;
  const t = r * r;
  const c = r - t * (P1 + t * (P2 + t * (P3 + t * (P4 + t * P5))));
  const y = 1 - ((lo - (r * c) / (2 - c)) - hi);
  return k === 0 ? y : scalb(y, k);
}

const LG1 = 6.666666666666735130e-01, LG2 = 3.999999999940941908e-01, LG3 = 2.857142874366239149e-01,
  LG4 = 2.222219843214978396e-01, LG5 = 1.818357216161805012e-01, LG6 = 1.531383769920937332e-01, LG7 = 1.479819860511658591e-01;

export function dlog(x: number): number {
  if (Number.isNaN(x) || x < 0) return NaN;
  if (x === 0) return -Infinity;
  if (x === Infinity) return Infinity;
  let k = 0;
  if (x < 2.2250738585072014e-308) { x *= 18014398509481984; k -= 54; } // subnormal: scale by 2^54
  let hx = hiWord(x);
  k += (hx >>> 20) - 1023;
  hx &= 0x000fffff;
  const i = (hx + 0x95f64) & 0x100000;
  x = withHiWord(x, hx | (i ^ 0x3ff00000)); // normalise x into [sqrt(2)/2, sqrt(2))
  k += i >>> 20;
  const f = x - 1;
  const s = f / (2 + f), z = s * s, w = z * z;
  const t1 = w * (LG2 + w * (LG4 + w * LG6));
  const t2 = z * (LG1 + w * (LG3 + w * (LG5 + w * LG7)));
  const R = t2 + t1, hfsq = 0.5 * f * f;
  return k * LN2_HI - ((hfsq - (s * (hfsq + R) + k * LN2_LO)) - f);
}

export function dpow(x: number, y: number): number {
  if (y === 0) return 1;
  if (y === 1) return x;
  if (y === 2) return x * x;
  if (Number.isNaN(x) || Number.isNaN(y)) return NaN;
  if (Number.isInteger(y) && Math.abs(y) <= 64) {
    let n = Math.abs(y), b = x, r = 1;
    while (n > 0) { if (n & 1) r *= b; b *= b; n >>= 1; }
    return y < 0 ? 1 / r : r;
  }
  if (x === 0) return y > 0 ? 0 : Infinity;
  if (x < 0) return NaN;
  return dexp(y * dlog(x));
}

/** sqrt of the sum of squares: Math.sqrt is exact in IEEE 754, Math.hypot is not. */
export function dhypot(a: number, b: number, c?: number): number {
  return Math.sqrt(c === undefined ? a * a + b * b : a * a + b * b + c * c);
}
