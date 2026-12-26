import { Data3DTexture, LinearFilter, RedFormat, RepeatWrapping, UnsignedByteType } from 'three';

// ── a baked noise volume ──────────────────────────────────────────────────
// The rock shader's fine grain (pores, granules, crumble, the top octaves) was simplex noise worked out on every pixel:
// about forty maths steps a call, and a dozen of those calls are grain that only shows close in. Here that grain is read
// from one small volume of noise instead, made once on the page (docs/PERF.md pass 50): a texture read in place of the
// maths.
//
// The volume is gradient noise that wraps (period PERIOD cells, SIZE texels a side), so it tiles seamlessly and a read
// anywhere in space is valid. Its spread is matched to the simplex noise it stands in for (standard deviation 0.373 in
// -1..1), so thresholds tuned on the simplex (a pore where it passes 0.62) keep their meaning. Large forms keep the
// simplex: a texel of this volume is a quarter of a cell, too coarse for a rock's broad shapes close up.

/** Texels a side. 64 cubed at one byte: 256 KB. */
export const NOISE_SIZE = 64;
/** Lattice cells a side: the noise repeats every this many units, and a cell is NOISE_SIZE / NOISE_PERIOD texels across. */
export const NOISE_PERIOD = 16;
/** The simplex noise's standard deviation (measured: 400,000 samples), which the volume is scaled to. */
const SIMPLEX_STD = 0.373;

let volume: Data3DTexture | null = null;

/** The noise volume, made the first time a rock shader is compiled (27 ms on the cloud machine's CPU; a phone's not measured). */
export function noiseVolume(): Data3DTexture {
  if (volume) return volume;
  const raw = gradientVolume(NOISE_SIZE, NOISE_PERIOD, 0x2c7e1);
  let s2 = 0;
  for (let i = 0; i < raw.length; i++) s2 += raw[i]! * raw[i]!;
  const k = SIMPLEX_STD / Math.sqrt(s2 / raw.length);
  const data = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) data[i] = Math.max(0, Math.min(255, Math.round((Math.max(-1, Math.min(1, raw[i]! * k)) * 0.5 + 0.5) * 255)));
  const t = new Data3DTexture(data, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
  t.format = RedFormat;
  t.type = UnsignedByteType;
  t.minFilter = t.magFilter = LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = RepeatWrapping;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  volume = t;
  return t;
}

/** Periodic gradient (Perlin) noise sampled at every texel of an n-cubed volume of `period` cells, quintic fade. */
export function gradientVolume(n: number, period: number, seed: number): Float32Array {
  // a gradient for every lattice point, from twelve cube-edge directions, seeded
  let s = seed >>> 0;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const DIRS = [[1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0], [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1], [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1]];
  const P = period, grad = new Float32Array(P * P * P * 3);
  for (let i = 0; i < P * P * P; i++) { const d = DIRS[Math.floor(rnd() * 12)]!; grad[i * 3] = d[0]!; grad[i * 3 + 1] = d[1]!; grad[i * 3 + 2] = d[2]!; }
  const out = new Float32Array(n * n * n), per = n / period;
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  // each axis's cell, fraction and fade, worked out once per texel row
  const cell = new Int32Array(n), frac = new Float32Array(n), fd = new Float32Array(n);
  for (let i = 0; i < n; i++) { const x = i / per; cell[i] = Math.floor(x); frac[i] = x - cell[i]!; fd[i] = fade(frac[i]!); }
  const dot = (ix: number, iy: number, iz: number, x: number, y: number, z: number) => {
    const g = ((((iz % P) * P) + (iy % P)) * P + (ix % P)) * 3;
    return grad[g]! * x + grad[g + 1]! * y + grad[g + 2]! * z;
  };
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const ix = cell[x]!, iy = cell[y]!, iz = cell[z]!, fx = frac[x]!, fy = frac[y]!, fz = frac[z]!;
    const u = fd[x]!, v = fd[y]!, w = fd[z]!;
    const a = dot(ix, iy, iz, fx, fy, fz), b = dot(ix + 1, iy, iz, fx - 1, fy, fz);
    const c = dot(ix, iy + 1, iz, fx, fy - 1, fz), d = dot(ix + 1, iy + 1, iz, fx - 1, fy - 1, fz);
    const e = dot(ix, iy, iz + 1, fx, fy, fz - 1), f = dot(ix + 1, iy, iz + 1, fx - 1, fy, fz - 1);
    const g = dot(ix, iy + 1, iz + 1, fx, fy - 1, fz - 1), h = dot(ix + 1, iy + 1, iz + 1, fx - 1, fy - 1, fz - 1);
    const x1 = a + (b - a) * u, x2 = c + (d - c) * u, x3 = e + (f - e) * u, x4 = g + (h - g) * u;
    const y1 = x1 + (x2 - x1) * v, y2 = x3 + (x4 - x3) * v;
    out[(z * n + y) * n + x] = y1 + (y2 - y1) * w;
  }
  return out;
}
