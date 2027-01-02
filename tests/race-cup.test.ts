import { describe, expect, it } from 'vitest';
import { CLASSES, CUP, CUPS, RIVALS, TRACKS, type RivalId } from '../src/content/race';
import { addRace, beatRival, cupOver, newCup, nextTrack, placesOf, standing, standings, trophyFor } from '../src/sim/race/cup';
import { RaceWorld, type Entry } from '../src/sim/race/world';

// Step 8 of the standalone plan: Grand Prix. A cup is four races against the same field, points by place after each,
// ties settled by the last race, a trophy for the top three (docs/RACE.md "Grand Prix").

const FIELD: RivalId[] = ['vance', 'sorensen', 'kade', 'hask', 'ashgrove', 'pell', 'loom'];

function field(): Entry[] {
  const [lo, hi] = CLASSES.pilot.skills;
  return [{ ship: 'c_patrol', bot: true, skill: 0.8 }, ...FIELD.map((id, k) => ({ ship: RIVALS.find((x) => x.id === id)!.ship, bot: true, skill: lo + (hi - lo) * (k / 6), rival: id }))];
}

describe('grand prix', () => {
  it('every cup is four tracks that exist, no track twice', () => {
    const seen = new Set<string>();
    for (const c of CUPS) {
      expect(c.tracks, c.id).toHaveLength(4);
      for (const t of c.tracks) {
        expect(TRACKS.some((x) => x.id === t), t).toBe(true);
        expect(seen.has(t), t).toBe(false);
        seen.add(t);
      }
    }
    expect(CUP.points).toEqual([15, 12, 10, 8, 6, 4, 2, 1]);
  });

  it('ties go to whoever was ahead in the last race', () => {
    const c = newCup('dock', 'pilot', field(), 7, 1);
    addRace(c, [1, 2, 3, 4, 5, 6, 7, 8]);
    addRace(c, [2, 1, 3, 4, 5, 6, 7, 8]);
    // seats 0 and 1 are level on 27; seat 1 won the last race
    expect(c.points[0]).toBe(27);
    expect(c.points[1]).toBe(27);
    expect(standings(c).slice(0, 2)).toEqual([1, 0]);
    expect(standing(c, 0)).toBe(2);
    expect(trophyFor(2)).toBe('silver');
    expect(trophyFor(4)).toBeNull();
  });

  it('a whole Dock Cup, flown by the bots start to finish', () => {
    const entries = field();
    const c = newCup('dock', 'pilot', entries, 7, 11);
    const tracks: string[] = [];
    while (!cupOver(c)) {
      const id = nextTrack(c)!;
      tracks.push(id);
      const w = new RaceWorld(id, c.entries, c.seed + c.done, undefined, undefined, { cls: c.cls, rival: c.rival, hunt: 0 });
      for (let k = 0; k < 60 * 400 && w.state.phase !== 'done'; k++) { w.step([]); w.events.length = 0; }
      expect(w.state.phase, id).toBe('done');
      const places = placesOf(w.state);
      expect([...places].sort((a, b) => a - b), id).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      const got = addRace(c, places);
      expect(got.reduce((a, b) => a + b, 0), id).toBe(58);
    }
    expect(tracks).toEqual(['kellern', 'lantern', 'belt', 'gates']);
    expect(nextTrack(c)).toBeNull();
    expect(c.points.reduce((a, b) => a + b, 0)).toBe(58 * 4);
    const order = standings(c);
    for (let k = 1; k < order.length; k++) expect(c.points[order[k - 1]!]).toBeGreaterThanOrEqual(c.points[order[k]!]!);
    expect(typeof beatRival(c)).toBe('boolean');
  }, 30_000);
});
