import { describe, expect, it, vi } from 'vitest';
import { QualityGovernor, TABLET_PIXELS, keptTier, saveTier, tabletRatio, tierIndex } from '../src/render/quality';

const HIGH = tierIndex('high');
const MEDIUM = tierIndex('medium');
const PHONE = tierIndex('phone');

function feed(q: QualityGovernor, dt: number | (() => number), n: number): number {
  let moves = 0;
  for (let i = 0; i < n; i++) if (q.sample(typeof dt === 'number' ? dt : dt())) moves++;
  return moves;
}

/** Feed `dt` for about `s` seconds of frames. */
const secs = (q: QualityGovernor, dt: number, s: number) => feed(q, dt, Math.round(s / dt));

/**
 * A laptop GPU that is all fill: a frame costs `fixed` plus `fill` seconds for every million pixels drawn, on a window
 * of 1440 x 661 CSS pixels at a pixel ratio of 2 (the readout that started pass 18: High at 2878 x 1322, 19fps).
 */
function laptop(q: QualityGovernor, fixed: number, fill: number): number {
  const dpr = Math.min(2, q.tier.dprCap) * q.scale;
  return fixed + fill * (1440 * 661 * dpr * dpr) / 1e6;
}

describe('QualityGovernor', () => {
  it('holds the tier at a healthy 60fps', () => {
    const q = new QualityGovernor(HIGH);
    expect(feed(q, 1 / 60, 2000)).toBe(0);
    expect(q.tier.name).toBe('high');
  });

  it('keeps its tier through two hitches at a steady 60fps (the M1 Mac report, 19 December 2026)', () => {
    const q = new QualityGovernor(MEDIUM, false, undefined, false, () => 2);
    secs(q, 1 / 60, 5);
    // a 90 ms frame and an 80 ms frame close together lift the smoothed interval past 48fps for a moment
    let moves = feed(q, 0.09, 1) + feed(q, 1 / 60, 3) + feed(q, 0.08, 1);
    moves += secs(q, 1 / 60, 10);
    expect(moves).toBe(0);
    expect(q.tier.name).toBe('medium');
    expect(q.scale).toBe(1);
  });

  it('drops one tier at a time under sustained load, then stops at low', () => {
    const q = new QualityGovernor(HIGH);
    secs(q, 1 / 40, 2.9);
    expect(q.tier.name).toBe('high'); // no verdict before three seconds
    secs(q, 1 / 40, 0.2);
    expect(q.tier.name).toBe('medium');
    secs(q, 1 / 40, 3.6);
    expect(q.tier.name).toBe('phone');
    secs(q, 1 / 40, 8);
    expect(q.tier.name).toBe('low');
    // on Low it may still draw smaller (no lower than half), then it holds an even 30 and stops
    secs(q, 1 / 40, 30);
    expect(q.scale).toBeGreaterThanOrEqual(0.5);
    expect(q.thirty).toBe(true);
    expect(secs(q, 1 / 40, 10)).toBe(0);
  });

  it('gives its verdict in three seconds however slow the frames, not after a count of them', () => {
    const q = new QualityGovernor(HIGH);
    secs(q, 1 / 19, 3.2);
    expect(q.tier.name).toBe('medium');
  });

  it('never steps back up above a tier that proved too slow', () => {
    const q = new QualityGovernor(HIGH);
    secs(q, 1 / 40, 3.2);
    secs(q, 1 / 60, 70);
    expect(q.tier.name).toBe('medium');
    expect(q.wantsUp).toBe(false);
    expect(q.stepUp()).toBe(false);
    expect(q.ceiling).toBe(MEDIUM);
  });

  it('asks for the tier above after half a minute with room, and moves only when told', () => {
    const q = new QualityGovernor(PHONE);
    feed(q, 1 / 60, 2200);
    expect(q.tier.name).toBe('phone');
    expect(q.wantsUp).toBe(true);
    expect(q.stepUp()).toBe(true);
    expect(q.tier.name).toBe('medium');
    expect(q.wantsUp).toBe(false); // a new half minute on the new tier
    feed(q, 1 / 60, 2200);
    expect(q.stepUp()).toBe(true);
    expect(q.tier.name).toBe('high');
    expect(q.wantsUp).toBe(false); // nothing above
  });

  it('a tier tried and found slow becomes the ceiling', () => {
    const q = new QualityGovernor(PHONE);
    feed(q, 1 / 60, 2200);
    q.stepUp();
    secs(q, 1 / 40, 4);
    expect(q.tier.name).toBe('phone');
    secs(q, 1 / 60, 70);
    expect(q.wantsUp).toBe(false);
  });

  it('no room at a 30fps cap or with jitter, so no climb', () => {
    const capped = new QualityGovernor(PHONE);
    feed(capped, 1 / 30, 4000);
    expect(capped.wantsUp).toBe(false);
    const jumpy = new QualityGovernor(PHONE);
    let flip = false;
    feed(jumpy, () => ((flip = !flip) ? 0.012 : 0.02), 4000);
    expect(jumpy.wantsUp).toBe(false);
  });

  it('a pinned tier never climbs', () => {
    const q = new QualityGovernor(PHONE, true);
    feed(q, 1 / 60, 4000);
    expect(q.wantsUp).toBe(false);
    expect(q.pinned).toBe(true);
  });

  it('starts no higher than a kept ceiling', () => {
    const q = new QualityGovernor(HIGH, false, PHONE);
    expect(q.tier.name).toBe('phone');
  });

  it('treats a steady 30fps as a display cap, not as overload', () => {
    const q = new QualityGovernor(HIGH);
    feed(q, 1 / 30, 1000);
    expect(q.tier.name).toBe('high');
  });

  it('still drops on a jittery 30fps', () => {
    const q = new QualityGovernor(HIGH);
    let flip = false;
    feed(q, () => ((flip = !flip) ? 0.022 : 0.045), 400);
    expect(q.tier.name).not.toBe('high');
  });

  it('ignores a stall among good frames, and nonsense intervals', () => {
    const q = new QualityGovernor(HIGH);
    for (let i = 0; i < 100; i++) { feed(q, 0.5, 1); feed(q, 1 / 60, 30); }
    feed(q, 0, 1000);
    feed(q, Number.NaN, 1000);
    expect(q.tier.name).toBe('high');
  });

  it('a long run of very slow frames is a slow machine, not a stall', () => {
    const q = new QualityGovernor(HIGH);
    feed(q, 0.15, 60);
    expect(q.tier.name).toBe('medium');
  });

  it('still measures a phone that only manages 15fps', () => {
    const q = new QualityGovernor(HIGH, false, undefined, true);
    feed(q, 1 / 15, 400);
    expect(q.tier.name).not.toBe('high');
  });

  it('never moves a pinned tier', () => {
    const q = new QualityGovernor(HIGH, true);
    feed(q, 1 / 25, 2000);
    expect(q.tier.name).toBe('high');
    expect(q.average).toBeCloseTo(1 / 25);
  });

  it('pin(0) puts it on low and keeps it there whatever the load; pin(null) lets it judge again', () => {
    const q = new QualityGovernor(HIGH);
    q.pin(0);
    expect(q.tier.name).toBe('low');
    expect(feed(q, 1 / 20, 600)).toBe(0);
    q.pin(PHONE);
    q.pin(null);
    expect(q.pinned).toBe(false);
    expect(q.tier.name).toBe('phone');
    secs(q, 1 / 40, 3.2);
    expect(q.tier.name).toBe('low');
  });
});

describe('QualityGovernor on a high-density laptop screen', () => {
  const retina = () => 2;

  it('draws smaller, keeping the tier, before it gives up the look', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    secs(q, 1 / 40, 3.2);
    expect(q.tier.name).toBe('high');
    expect(q.scale).toBeLessThan(1);
  });

  it('goes straight to the size that fits when far behind, instead of a step at a time', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    // 19fps at full size, nearly all of it fill: needs about a third of the pixels
    secs(q, 1 / 19, 3.2);
    expect(q.tier.name).toBe('high');
    expect(q.scale).toBeLessThanOrEqual(0.67);
  });

  it('never draws below one pixel per CSS pixel: past that it gives up a tier, at the same size', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    // all fill, and still slow at one pixel per CSS pixel: each smaller size pays, but not enough
    const fill = 0.04 / (1440 * 661 / 1e6);
    for (let t = 0; t < 60 && q.tier.name === 'high';) { const dt = laptop(q, 0.002, fill); q.sample(dt); t += dt; }
    expect(q.tier.name).toBe('medium');
    // Medium draws at most 1.5; it keeps about the one pixel per CSS pixel High had reached, not 1.5
    expect(1.5 * q.scale).toBeLessThan(1.1);
    expect(1.5 * q.scale).toBeGreaterThanOrEqual(0.99);
  });

  it('on Low, the last stop, a computer may draw down to three quarters of a pixel per CSS pixel when that pays, then holds an even 30', () => {
    const q = new QualityGovernor(0, false, undefined, false, retina);
    expect(q.scale).toBe(1);
    // 19 fps on Low at full size, most of it pixels: the smaller size is worth it
    const fill = (1 / 19 - 0.02) / (1440 * 661 / 1e6);
    for (let t = 0; t < 40;) { const dt = laptop(q, 0.02, fill); q.sample(dt); t += dt; }
    expect(q.tier.name).toBe('low');
    expect(q.scale).toBe(0.75);
    expect(q.thirty).toBe(true);
  });

  it('puts the size back when drawing smaller bought too little, and holds an even 30 at full size', () => {
    const q = new QualityGovernor(0, false, undefined, false, retina);
    // Chrome on an M1 once its rocks were cheap (pass 26): 20 fps at full size, 24 at a quarter of the pixels
    const fill = (1 / 20 - 1 / 24) / (1440 * 661 * 0.75 / 1e6);
    let moves = 0;
    for (let t = 0; t < 40;) { const dt = laptop(q, 1 / 24 - fill * 1440 * 661 * 0.25 / 1e6, fill); if (q.sample(dt)) moves++; t += dt; }
    expect(q.scale).toBe(1);
    expect(q.thirty).toBe(true);
    expect(moves).toBe(3);
  });

  it('a record kept before steps down had to pay is judged again from the top', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
    store.set('t', JSON.stringify({ tier: 'low', at: Date.now(), dpr: 0.5, thirty: true, v: 2 }));
    expect(keptTier('t')).toBeNull();
    vi.unstubAllGlobals();
  });

  it('behind the start-up screen (quick) it settles in a few seconds, and says when it is quiet', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    q.quick = true;
    let t = 0;
    while (t < 9 && !q.quiet) { q.sample(1 / 20); t += 1 / 20; }
    expect(q.quiet).toBe(true);
    expect(t).toBeLessThan(7);
    expect(q.tier.name).toBe('high');
    expect(q.thirty).toBe(true);
    // a fast device is quiet at once
    const f = new QualityGovernor(HIGH, false, undefined, false, retina);
    f.quick = true;
    t = 0;
    while (t < 9 && !f.quiet) { f.sample(1 / 60); t += 1 / 60; }
    expect(t).toBeLessThan(1.5);
  });

  it('takes a lower tier back when it bought too little, and holds an even 30 on the higher one', () => {
    // Chrome on an M1 (pass 27): about 20 fps on every tier and size, pixels or not
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    let moves = 0;
    for (let t = 0; t < 60;) { const dt = 1 / 20; if (q.sample(dt)) moves++; t += dt; }
    expect(q.tier.name).toBe('high');
    expect(q.scale).toBe(1);
    expect(q.thirty).toBe(true);
    expect(q.ceiling).toBe(HIGH);
    // a size step, its undoing, a tier step, its undoing
    expect(moves).toBe(4);
  });

  it('a screen of one pixel per CSS pixel has no smaller size to give: it drops a tier as before', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, () => 1);
    secs(q, 1 / 40, 3.2);
    expect(q.tier.name).toBe('medium');
    expect(q.scale).toBe(1);
  });

  it('settles a fill-bound laptop at 60fps on High within seconds, and keeps it', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    // 6 ms of fixed work, the rest fill: 52 ms a frame at full size, the readout that started this
    const fill = (0.052 - 0.006) / (1440 * 661 * 4 / 1e6);
    let t = 0;
    while (t < 12) { const dt = laptop(q, 0.006, fill); q.sample(dt); t += dt; }
    expect(q.tier.name).toBe('high');
    expect(laptop(q, 0.006, fill)).toBeLessThan(0.021);
    // and holds there: no more moves in a minute
    let moves = 0;
    t = 0;
    while (t < 60) { const dt = laptop(q, 0.006, fill); if (q.sample(dt)) moves++; t += dt; }
    expect(moves).toBe(0);
  });

  it('climbs back a size at a quiet moment when there is room, and never retries a size that proved slow', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, retina);
    secs(q, 1 / 40, 3.2);
    const small = q.scale;
    secs(q, 1 / 60, 35);
    expect(q.wantsUp).toBe(true);
    expect(q.stepUp()).toBe(true);
    const big = q.scale;
    expect(big).toBeGreaterThan(small);
    // too slow at the bigger size: back down, and that size is off the table on this tier
    secs(q, 1 / 40, 4);
    expect(q.scale).toBeLessThanOrEqual(small);
    for (let i = 0; i < 4; i++) { secs(q, 1 / 60, 35); q.stepUp(); }
    expect(q.scale).toBeLessThan(big);
    expect(q.wantsUp).toBe(false);
  });
});

describe('QualityGovernor on a phone (breathe)', () => {
  const iphone = () => 3;

  it('draws smaller three times (back to about one pixel per CSS pixel) before it gives up a tier', () => {
    const q = new QualityGovernor(PHONE, false, undefined, true, iphone);
    secs(q, 1 / 40, 3.2);
    expect(q.tier.name).toBe('phone');
    expect(q.scale).toBe(0.85);
    secs(q, 1 / 40, 3.6);
    expect(q.scale).toBe(0.75);
    secs(q, 1 / 40, 3.6);
    expect(q.scale).toBe(0.67);
    secs(q, 1 / 40, 3.6);
    expect(q.tier.name).toBe('low');
    expect(q.scale).toBe(1);
  });

  it('never draws under one pixel per CSS pixel: Low has no smaller size and holds an even 30 at once', () => {
    const q = new QualityGovernor(0, false, undefined, true, iphone);
    secs(q, 1 / 40, 3.6);
    expect(q.scale).toBe(1);
    expect(q.thirty).toBe(true);
    expect(feed(q, 1 / 40, 600)).toBe(0);
  });

  it('holds an even 30 once nothing is left to give, and stops judging', () => {
    const q = new QualityGovernor(PHONE, false, undefined, true, iphone);
    secs(q, 1 / 40, 3.6 * 6);
    expect(q.thirty).toBe(true);
    expect(feed(q, 1 / 40, 600)).toBe(0);
  });

  it('gives the drawing size back first when there is room', () => {
    const q = new QualityGovernor(PHONE, false, PHONE, true, iphone);
    secs(q, 1 / 40, 3.2);
    expect(q.scale).toBe(0.85);
    secs(q, 1 / 60, 35);
    expect(q.wantsUp).toBe(true);
    expect(q.stepUp()).toBe(true);
    expect(q.scale).toBe(1);
    expect(q.tier.name).toBe('phone');
  });
});

describe('the size a device settled on is kept between visits', () => {
  it('saves and reads back the drawing size with the tier', () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } });
    saveTier('t', 'high', 1.34);
    expect(keptTier('t')).toEqual({ tier: HIGH, dpr: 1.34 });
    // a record of 3, written after every move in play, is judged again from the top
    store.set('t', JSON.stringify({ tier: 'medium', ceil: MEDIUM, at: Date.now(), v: 3 }));
    expect(keptTier('t')).toBeNull();
    // a device that settled on an even 30 says so
    saveTier('t', 'low', 0.5, true);
    expect(keptTier('t')).toEqual({ tier: 0, dpr: 0.5, thirty: true });
    vi.unstubAllGlobals();
  });

  it('a laptop starts at the kept size, not full size, and keeps its tier', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, () => 2);
    q.startAt(1.0);
    expect(q.tier.name).toBe('high');
    expect(q.drawn).toBeCloseTo(1.0);
    // still climbs back when there is room
    feed(q, 1 / 60, 2200);
    expect(q.wantsUp).toBe(true);
  });
});

describe('each launch starts from the last start-up verdict and tries one step better (pass 31)', () => {
  it('a run that dropped in a fight starts the next launch back at the verdict, every tier open again', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, () => 1);
    secs(q, 1 / 40, 3.2); // a heavy fight: High is given up for the visit
    expect(q.tier.name).toBe('medium');
    expect(q.ceiling).toBe(MEDIUM);
    q.restore({ tier: HIGH, dpr: 1 }, HIGH);
    expect(q.tier.name).toBe('high');
    expect(q.ceiling).toBe(HIGH);
  });

  it('with nothing kept a launch stands where a fresh visit does, with nothing to try', () => {
    const q = new QualityGovernor(MEDIUM, false, undefined, false, () => 2);
    q.restore(null, HIGH);
    expect(q.tier.name).toBe('high');
    expect(q.drawn).toBeCloseTo(2);
    expect(q.probe(HIGH)).toBe(false);
  });

  it('a step better that holds is kept: a kept Medium heals to High', () => {
    const q = new QualityGovernor(MEDIUM, false, undefined, false, () => 1);
    q.quick = true;
    q.restore({ tier: MEDIUM, dpr: 1 }, HIGH);
    expect(q.probe(HIGH)).toBe(true);
    expect(q.tier.name).toBe('high');
    expect(q.quiet).toBe(false);
    secs(q, 1 / 60, 2);
    expect(q.tier.name).toBe('high');
    expect(q.quiet).toBe(true);
  });

  it('a step better that misses puts everything back, the even 30 too, in one verdict', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, () => 2);
    q.quick = true;
    q.restore({ tier: HIGH, dpr: 2, thirty: true }, HIGH);
    expect(q.thirty).toBe(true);
    expect(q.probe(HIGH)).toBe(true);
    expect(q.thirty).toBe(false);
    // Chrome on an M1: 20fps uncapped whatever it draws
    secs(q, 1 / 20, 1.5);
    expect(q.thirty).toBe(true);
    expect(q.tier.name).toBe('high');
    expect(q.drawn).toBeCloseTo(2);
    expect(q.quiet).toBe(false);
    secs(q, 1 / 30, 1.5);
    expect(q.quiet).toBe(true);
  });

  it('tries the size above before the tier above', () => {
    const q = new QualityGovernor(HIGH, false, undefined, false, () => 2);
    q.restore({ tier: HIGH, dpr: 1.5 }, HIGH);
    expect(q.probe(HIGH)).toBe(true);
    expect(q.tier.name).toBe('high');
    expect(q.drawn).toBeCloseTo(1.7);
  });

  it('a phone never tries above Phone at launch', () => {
    const q = new QualityGovernor(PHONE, false, undefined, true, () => 3);
    q.restore({ tier: PHONE, dpr: 1.5 }, PHONE);
    expect(q.probe(PHONE)).toBe(false);
    expect(q.tier.name).toBe('phone');
  });
});

describe('QualityGovernor on a tablet (docs/PERF.md pass 32)', () => {
  // an iPad 10 in landscape: 1180 x 820 CSS pixels at a pixel ratio of 2
  const ratio = () => tabletRatio(1180, 820);
  const ipad = () => new QualityGovernor(PHONE, false, undefined, true, () => 2, ratio);

  it('draws its post-chain tiers to the pixel budget, never under one pixel per CSS pixel', () => {
    const q = ipad();
    expect(q.drawn).toBeCloseTo(Math.sqrt(TABLET_PIXELS / (1180 * 820)), 3);
    expect(1180 * 820 * q.drawn ** 2).toBeLessThanOrEqual(TABLET_PIXELS + 1);
    // a big tablet (an iPad Pro 12.9) is never drawn under one
    expect(tabletRatio(1366, 1024)).toBe(1);
    // Low has no budget: one pixel per CSS pixel, as before
    expect(new QualityGovernor(0, false, undefined, true, () => 2, ratio).drawn).toBe(1);
  });

  it('breathes down to about 0.85 before it gives up the look', () => {
    const q = ipad();
    secs(q, 1 / 40, 3.2);
    expect(q.scale).toBe(0.85);
    secs(q, 1 / 40, 3.6);
    expect(q.scale).toBe(0.75);
    expect(q.drawn).toBeGreaterThan(0.84);
    expect(q.tier.name).toBe('phone');
  });

  it('keeps the look at an even 30 when it would hold one, instead of dropping to Low', () => {
    const q = ipad();
    secs(q, 1 / 40, 3.6 * 4);
    expect(q.tier.name).toBe('phone');
    expect(q.thirty).toBe(true);
    // capped at 30 and holding it: nothing more moves
    expect(feed(q, 1 / 30, 600)).toBe(0);
  });

  it('drops to Low when even 30 will not hold', () => {
    const q = ipad();
    secs(q, 1 / 25, 3.6 * 3);
    expect(q.tier.name).toBe('low');
    const p = ipad();
    secs(p, 1 / 40, 3.6 * 4);
    expect(p.thirty).toBe(true);
    // a heavier stretch later: the even 30 is missed, so the tier goes after all
    secs(p, 1 / 24, 3.6);
    expect(p.tier.name).toBe('low');
    expect(p.thirty).toBe(false);
  });
});
