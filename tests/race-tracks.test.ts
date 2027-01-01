import { describe, expect, it } from 'vitest';
import { BENCH_TRACKS, CUPS, KIT_IDS, kitOf, RIVALS, TRACKS } from '../src/content/race';
import { buildTrack } from '../src/sim/race/track';
import { STRETCH, surveyField, surveyTrack } from '../src/sim/race/survey';

// Every track, raced (docs/RACE.md "Track bench", "Adding a track"): eight bots race two whole races on it at Pilot,
// as the bench's Survey does. Each race ends with everyone home, nobody spends real time off the lane, and no stretch
// of the lap is a bend the bots scrape round every time. A new track passes this before it joins a cup.

const ALL = [...TRACKS, ...BENCH_TRACKS];

/** Rail scrapes per racer a lap on the worst stretch before a bend counts as one the field can't take. */
const WORST_STRETCH = 0.6;

describe('race tracks', () => {
  for (const def of ALL) {
    it(`${def.name} races clean at Pilot`, () => {
      const s = surveyTrack(buildTrack(def), { cls: 'pilot', seeds: 2, seed: 11 });
      expect(s.finished).toBe(s.races);
      expect(s.offLane).toBeLessThan(0.03);
      expect(Math.max(0, ...s.hot.map((h) => h.rails))).toBeLessThan(WORST_STRETCH);
      expect(s.race.mean).toBeGreaterThan(0);
      expect(s.best).toBeLessThanOrEqual(s.lap + 1e-9);
    });
  }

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
