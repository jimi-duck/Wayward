import { describe, expect, it } from 'vitest';
import { BENCH_TRACKS, BOOST, CUPS, KIT_IDS, kitOf, RACE, RIVALS, TRACKS, type TrackDef } from '../src/content/race';
import { buildTrack, mirrorDef, place } from '../src/sim/race/track';
import { RaceWorld } from '../src/sim/race/world';
import { STRETCH, surveyField, surveyTrack } from '../src/sim/race/survey';

// Every track, raced (docs/RACE.md "Track bench", "Adding a track"): eight bots race two whole races on it at Pilot,
// as the bench's Survey does. Each race ends with everyone home, nobody spends real time off the lane, and no stretch
// of the lap is a bend the bots scrape round every time. A new track passes this before it joins a cup.

const ALL = [...TRACKS, ...BENCH_TRACKS];

/** Rail scrapes per racer a lap on the worst stretch before a bend counts as one the field can't take. */
const WORST_STRETCH = 0.6;

describe('race tracks', () => {
  let cutting = 0;
  for (const def of ALL) {
    it(`${def.name} races clean at Pilot`, () => {
      const s = surveyTrack(buildTrack(def), { cls: 'pilot', seeds: 2, seed: 11 });
      cutting += s.cutting;
      expect(s.finished).toBe(s.races);
      expect(s.offLane).toBeLessThan(0.03);
      expect(Math.max(0, ...s.hot.map((h) => h.rails))).toBeLessThan(WORST_STRETCH);
      expect(s.race.mean).toBeGreaterThan(0);
      expect(s.best).toBeLessThanOrEqual(s.lap + 1e-9);
    });
  }

  it('the sharp rivals take the shortcuts now and then', () => {
    expect(cutting).toBeGreaterThan(0);
  });

  it('gives every track a kit, its cup’s unless it names one', () => {
    for (const def of ALL) expect(KIT_IDS).toContain(kitOf(def));
    for (const cup of CUPS) for (const id of cup.tracks) {
      const d = ALL.find((x) => x.id === id)!;
      expect(kitOf(d)).toBe(d.kit ?? cup.id);
    }
  });

  it('lines up the field the game’s way', () => {
    const f = surveyField('pilot', 3);
    expect(f).toHaveLength(8);
    expect(f.every((e) => e?.bot)).toBe(true);
    expect(f.at(-1)?.rival).toBeTruthy();
    const aces = new Set(RIVALS.filter((r) => r.ace).map((r) => r.id));
    expect(surveyField('ace', 3).some((e) => e?.rival !== undefined && aces.has(e.rival))).toBe(true);
  });

  it('finds hot spots in stretches of the lap', () => {
    const t = buildTrack(TRACKS[0]!), s = surveyTrack(t, { seeds: 1 });
    for (const h of s.hot) {
      expect(h.at).toBeGreaterThanOrEqual(0);
      expect(h.at).toBeLessThan(1);
      expect(h.i % Math.max(1, Math.round(STRETCH / (t.len / t.n)))).toBe(0);
    }
  });
});

const dock = (): TrackDef[] => CUPS.find((c) => c.id === 'dock')!.tracks.map((id) => TRACKS.find((d) => d.id === id)!).filter((d) => d.cuts);

describe('shortcuts', () => {
  it('open the rail on the inside of their bend, over their stretch only, and flip with Mirror', () => {
    const ds = dock();
    expect(ds.length).toBeGreaterThanOrEqual(3);
    for (const def of ds) {
      const t = buildTrack(def);
      expect(t.cuts, def.id).toHaveLength(2);
      let open = 0;
      for (const [k, c] of t.cuts.entries()) {
        const seg = def.path[def.cuts![k]!.piece]!;
        expect(c.side, def.id).toBe(seg[0] === 'l' ? -1 : 1);
        for (let i = c.i0; i !== c.i1; i = (i + 1) % t.n) expect(t.open[i]).toBe(c.side);
        open += (c.i1 - c.i0 + t.n) % t.n;
      }
      expect(t.open.reduce((a, v) => a + (v !== 0 ? 1 : 0), 0), def.id).toBe(open);
      const m = buildTrack(mirrorDef(def));
      expect(m.cuts.map((c) => c.side), def.id).toEqual(t.cuts.map((c) => -c.side));
    }
  });

  it('keep rock out of their infield, so the line across is clear', () => {
    for (const def of dock()) {
      const t = buildTrack(def);
      for (const c of t.cuts) for (let i = c.i0; i !== c.i1; i = (i + 1) % t.n) for (const k of t.rocks) {
        const dx = k.x - t.x[i]!, dz = k.z - t.z[i]!, lat = -dx * t.tz[i]! + dz * t.tx[i]!, along = dx * t.tx[i]! + dz * t.tz[i]!;
        // a rock off this sample's side of the gap, level with it and near
        const inField = lat * c.side > 0 && Math.abs(along) < 2 && Math.hypot(dx, dz) < 70;
        expect(inField, `${def.id} rock at ${k.x.toFixed(0)},${k.z.toFixed(0)}`).toBe(false);
      }
    }
  });

  it('let a ship out through the gap into the thinner dust; against the rail anywhere else it stays on the lane', () => {
    const def = dock()[0]!, t = buildTrack(def), c = t.cuts[0]!;
    const out = (i: number, side: number): { dusty: boolean; cutting: boolean } => {
      const w = new RaceWorld(def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      const r = w.state.racers[0]!, p = place(t, i, side * (t.half[i]! - 2));
      // nose out across the lane's edge, half along and half out
      const dx = t.tx[i]! - t.tz[i]! * side, dz = t.tz[i]! + t.tx[i]! * side, l = Math.hypot(dx, dz);
      r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-dz, dx); r.s.vx = (dx / l) * 25; r.s.vz = (dz / l) * 25;
      r.i = i; r.along = i * (t.len / t.n); r.lat = side * (t.half[i]! - 2);
      for (let k = 0; k < 40; k++) w.step([{ turn: 0, thrust: 1, drift: false, boost: false, item: false }]);
      return { dusty: r.dusty, cutting: r.cutting };
    };
    const mid = (c.i0 + Math.floor(((c.i1 - c.i0 + t.n) % t.n) / 2)) % t.n;
    expect(out(mid, c.side)).toEqual({ dusty: true, cutting: true });
    expect(out(mid, -c.side)).toEqual({ dusty: false, cutting: false });
    expect(out((c.i1 + 60) % t.n, c.side)).toEqual({ dusty: false, cutting: false });
  });

  it('pay only taken well: on a boost the dust holds a ship near its top speed, without one well under it', () => {
    expect(RACE.cutDust).toBeGreaterThan(RACE.dust);
    expect(RACE.cutDust * BOOST.k).toBeGreaterThan(0.8);
    expect(RACE.cutDust).toBeLessThan(0.7);
  });
});
