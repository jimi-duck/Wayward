import { describe, expect, it } from 'vitest';
import { BENCH_TRACKS, RIVALS, TRACKS, trackDef, type TrackDef } from '../src/content/race';
import { frameAt, frameUnder, liftPoint } from '../src/sim/race/ribbon';
import { buildTrack, liftOf, mirrorDef, place, type Track } from '../src/sim/race/track';
import { RaceWorld, type Entry } from '../src/sim/race/world';

// Ribbon lanes (docs/RACE.md "Ribbon lanes"): a track's pieces can climb, bank and twist, but only the drawing reads it.
// The race underneath stays flat, so it runs the same to the bit with or without the lift; the flat tracks are drawn as
// before; the frame is sound everywhere; and no track crosses over itself.

const ALL: readonly TrackDef[] = [...TRACKS, ...BENCH_TRACKS];

/** The same track with every lift taken off. */
function flattened(def: TrackDef): TrackDef {
  return { ...def, path: def.path.map((seg): TrackDef['path'][number] => (seg[0] === 's' ? ['s', seg[1], seg[2]] : seg[0] === 'w' ? ['w', seg[1], seg[2]] : [seg[0], seg[1], seg[2], seg[3]])) };
}

const FIELD: Entry[] = RIVALS.slice(0, 8).map((r, k) => ({ ship: r.ship, bot: true, skill: 0.75 + 0.03 * k, rival: r.id }));

function race(def: TrackDef, track: Track): { w: RaceWorld; events: string[] } {
  const w = new RaceWorld(def.id, FIELD, 7, undefined, track);
  const events: string[] = [];
  for (let k = 0; k < 60 * 400 && w.state.phase !== 'done'; k++) {
    w.step([]);
    for (const e of w.events) events.push(JSON.stringify(e));
    w.events.length = 0;
  }
  return { w, events };
}

describe('ribbon lanes', () => {
  it('a track with no lifts is flat: no height, no roll, and a frame that is the world\u2019s', () => {
    for (const def of [...TRACKS, trackDef('ribbon')].map(flattened)) {
      const t = buildTrack(def);
      expect(t.flat, def.id).toBe(true);
      for (let i = 0; i < t.n; i += 7) {
        const f = frameAt(t, i + 0.37, 11);
        expect([f.dx, f.dy, f.dz, f.ux, f.uy, f.uz, f.ry], def.id).toEqual([0, 0, 0, 0, 1, 0, 0]);
      }
    }
  });

  it('the race runs the same to the bit with the lift on or off: bots, items, the clock and every event', () => {
    for (const def of [trackDef('ribbon'), ...TRACKS.filter((d) => !buildTrack(d).flat)]) {
    const lifted = race(def, buildTrack(def)), flat = race(def, buildTrack(flattened(def)));
    expect(buildTrack(def).flat).toBe(false);
    expect(lifted.w.state.phase).toBe('done');
    expect(lifted.events.length).toBeGreaterThan(100);
    expect(lifted.events).toEqual(flat.events);
    expect(JSON.stringify(lifted.w.state)).toBe(JSON.stringify(flat.w.state));
    }
  }, 30_000);

  it('the twist track is raceable: the whole field finishes at every class, on the lane', () => {
    const def = trackDef('ribbon');
    for (const cls of ['cadet', 'pilot', 'ace'] as const) {
      const w = new RaceWorld(def.id, FIELD, 3, undefined, undefined, { cls });
      let off = 0, n = 0;
      for (let k = 0; k < 60 * 400 && w.state.phase !== 'done'; k++) {
        w.step([]); w.events.length = 0;
        for (const r of w.state.racers) if (r && r.finish < 0 && w.state.phase === 'race') { n++; if (Math.abs(r.lat) > w.track.half[r.i]!) off++; }
      }
      expect(w.state.phase, cls).toBe('done');
      expect(w.state.racers.filter((r) => r && r.finish > 0).length, cls).toBe(8);
      expect(off / n, cls).toBeLessThan(0.03);
    }
  });

  it('the lane climbs and comes down smoothly, and the twist rolls a whole turn', () => {
    const t = buildTrack(trackDef('ribbon')), step = t.len / t.n;
    let maxY = 0, steep = 0, rollStep = 0;
    for (let i = 0; i < t.n; i++) {
      const j = (i + 1) % t.n;
      maxY = Math.max(maxY, t.y[i]!);
      steep = Math.max(steep, Math.abs(t.y[j]! - t.y[i]!) / step);
      rollStep = Math.max(rollStep, Math.abs(Math.atan2(Math.sin(t.roll[j]! - t.roll[i]!), Math.cos(t.roll[j]! - t.roll[i]!))));
    }
    expect(maxY).toBeCloseTo(26, 0);
    // no steeper than about 17 degrees, no roll of more than 10 degrees between samples two units apart
    expect(steep).toBeLessThan(0.31);
    expect(rollStep).toBeLessThan(0.18);
    const rolled = Math.max(...t.roll) - Math.min(...t.roll);
    expect(rolled).toBeGreaterThan(Math.PI * 2 - 0.01);
  });

  it('the frame is sound everywhere: unit, square, up out of the lane, and the lift moves smoothly', () => {
    const t = buildTrack(trackDef('ribbon'));
    const dot = (a: number[], b: number[]): number => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
    let was: { x: number; y: number; z: number } | null = null, jump = 0;
    for (let s = 0; s < t.n; s += 0.25) {
      const f = frameAt(t, s, 9);
      const F = [f.fx, f.fy, f.fz], U = [f.ux, f.uy, f.uz], R = [f.rx, f.ry, f.rz];
      for (const v of [F, U, R]) expect(Math.abs(dot(v, v) - 1)).toBeLessThan(1e-9);
      expect(Math.abs(dot(F, U)) + Math.abs(dot(F, R)) + Math.abs(dot(U, R))).toBeLessThan(1e-9);
      // right-handed the way the race is: right = forward x up
      expect(R[0]! - (F[1]! * U[2]! - F[2]! * U[1]!)).toBeCloseTo(0, 9);
      // a racer 9 units right of the centre line, drawn: never more than a step and a bit from the last quarter sample
      const i = Math.floor(s), p = place(t, i, 9), at = { x: 0, y: 0, z: 0 };
      liftPoint(t, p.x, 0, p.z, i, at);
      if (was) jump = Math.max(jump, Math.hypot(at.x - was.x, at.y - was.y, at.z - was.z));
      was = at;
    }
    expect(jump).toBeLessThan(2.5);
  });

  it('across is measured the same way the race measures it: a spot on the lane is lifted onto the lane', () => {
    const t = buildTrack(trackDef('ribbon'));
    for (let i = 0; i < t.n; i += 13) {
      const p = place(t, i, -7), f = frameUnder(t, p.x, p.z, i);
      // the lifted spot is 7 units left of the lifted centre, along the rolled right
      const c = frameAt(t, i, 0), at = { x: p.x + f.dx, y: f.dy, z: p.z + f.dz };
      const cx = t.x[i]! + c.dx, cy = c.dy, cz = t.z[i]! + c.dz;
      expect(Math.hypot(at.x - (cx - 7 * c.rx), at.y - (cy - 7 * c.ry), at.z - (cz - 7 * c.rz))).toBeLessThan(0.05);
    }
  });

  it('a flipped ribbon is the ribbon reflected: the same heights, the roll the other way; twice is the track again', () => {
    const def = trackDef('ribbon');
    expect(mirrorDef(mirrorDef(def))).toEqual(def);
    const a = buildTrack(def), b = buildTrack(mirrorDef(def));
    expect(b.n).toBe(a.n);
    for (let i = 0; i < a.n; i += 5) {
      expect(b.y[i]!).toBeCloseTo(a.y[i]!, 6);
      expect(Math.cos(b.roll[i]!)).toBeCloseTo(Math.cos(a.roll[i]!), 6);
      expect(Math.sin(b.roll[i]!)).toBeCloseTo(-Math.sin(a.roll[i]!), 6);
    }
  });

  it('a bend banks into the bend, whichever way it is written', () => {
    const t = buildTrack(trackDef('ribbon'));
    let seen = 0;
    for (let i = 0; i < t.n; i++) if (Math.abs(t.bend[i]!) > 1 / 60 && Math.abs(Math.sin(t.roll[i]!)) > 0.1 && Math.cos(t.roll[i]!) > 0.5) {
      // plus bend is a right-hander, plus roll leans right
      expect(Math.sign(Math.sin(t.roll[i]!)), `sample ${i}`).toBe(Math.sign(t.bend[i]!));
      seen++;
    }
    expect(seen).toBeGreaterThan(100);
  });

  it('no track crosses over itself: lanes far apart round the lap stay apart on the plane', () => {
    for (const def of ALL) {
      const t = buildTrack(def), step = t.len / t.n;
      for (let i = 0; i < t.n; i += 2) for (let j = i + 2; j < t.n; j += 2) {
        if (Math.min(j - i, t.n - (j - i)) * step < 120) continue;
        const d = Math.hypot(t.x[i]! - t.x[j]!, t.z[i]! - t.z[j]!) - t.half[i]! - t.half[j]!;
        if (d <= 4) throw new Error(`${def.id}: samples ${i} and ${j} are ${d.toFixed(1)} units apart`);
      }
    }
  });

  it('the rises of every track add up to nothing (a climb comes back down by the line)', () => {
    for (const def of ALL) expect(def.path.reduce((a, seg) => a + (liftOf(seg)?.rise ?? 0), 0), def.id).toBeCloseTo(0, 9);
  });
});
