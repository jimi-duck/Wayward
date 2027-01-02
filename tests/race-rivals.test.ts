import { describe, expect, it } from 'vitest';
import { CAPTAINS } from '../src/content/captains';
import { DUEL_SHIPS } from '../src/content/duel';
import { CLASSES, RACE, RIVALS, TRACKS, type ClassId, type RivalId } from '../src/content/race';
import { buildTrack, nearest } from '../src/sim/race/track';
import { RaceWorld, type Entry, type RaceOpts } from '../src/sim/race/world';

// Step 5 of the standalone plan: eight on the grid, the captains as rivals with their own styles, three classes and a
// cup rival who hunts you (docs/RACE.md "Rivals and classes").

const FIELD: RivalId[] = ['vance', 'sorensen', 'kade', 'hask', 'ashgrove', 'pell', 'loom'];

function field(cls: ClassId, first: Entry = { ship: 'c_patrol', bot: true, skill: 0.75 }): Entry[] {
  const [lo, hi] = CLASSES[cls].skills;
  return [first, ...FIELD.map((id, k) => ({ ship: RIVALS.find((x) => x.id === id)!.ship, bot: true, skill: lo + (hi - lo) * (k / 6), rival: id }))];
}

function race(id: (typeof TRACKS)[number]['id'], entries: Entry[], seed: number, opts: RaceOpts, each?: (w: RaceWorld) => void): RaceWorld {
  const w = new RaceWorld(id, entries, seed, undefined, undefined, opts);
  for (let k = 0; k < 60 * 400 && w.state.phase !== 'done'; k++) { w.step([]); each?.(w); w.events.length = 0; }
  return w;
}

describe('rivals and classes', () => {
  it('seven rivals and a champion, each one of the game\'s captains in a ship of the race', () => {
    expect(RACE.seats).toBe(8);
    expect(RIVALS.filter((x) => !x.ace)).toHaveLength(7);
    expect(RIVALS.filter((x) => x.ace).map((x) => x.id)).toEqual(['nine']);
    for (const r of RIVALS) {
      expect(CAPTAINS.some((c) => c.id === r.captain), r.id).toBe(true);
      expect(DUEL_SHIPS.some((d) => d.id === r.ship), r.id).toBe(true);
    }
    expect(new Set(RIVALS.map((x) => x.style)).size).toBe(RIVALS.length);
  });

  it('every track has eight places on the grid, on the lane, behind the line', () => {
    for (const def of TRACKS) {
      const t = buildTrack(def);
      expect(t.grid, def.id).toHaveLength(8);
      for (const g of t.grid) {
        const on = nearest(t, g.x, g.z, 0, t.n);
        expect(Math.abs(on.lat), def.id).toBeLessThan(t.half[on.i]! - 1.5);
        expect(t.warp[on.i], def.id).toBe(0);
      }
    }
  });

  it('a class sets the speed: Cadet races are slower than Pilot, Ace faster', () => {
    const home = (cls: ClassId): number => {
      const w = race('kellern', field(cls), 3, { cls });
      expect(w.state.phase).toBe('done');
      return w.state.racers[w.state.order[0]!]!.finish;
    };
    const cadet = home('cadet'), pilot = home('pilot'), ace = home('ace');
    expect(cadet).toBeGreaterThan(pilot * 1.08);
    expect(ace).toBeLessThan(pilot * 0.95);
  }, 30_000);

  it('eight rivals take every bend of every track at every class: no tows, no lane left but through a shortcut', () => {
    for (const cls of ['cadet', 'pilot', 'ace'] as const) {
      for (const def of TRACKS) {
        let tows = 0, off = 0;
        const w = race(def.id, field(cls), 9, { cls }, (wd) => {
          tows += wd.events.filter((e) => e.type === 'tow').length;
          for (const r of wd.state.racers) if (r?.dusty && !r.cutting) off++;
        });
        expect(w.state.phase, `${cls} ${def.id}`).toBe('done');
        expect(tows, `${cls} ${def.id}`).toBe(0);
        expect(off, `${cls} ${def.id}`).toBe(0);
      }
    }
    // whole races on every track at every class: 20 s or so on a CI runner, past vitest's 5 s default
  }, 90_000);

  it("the cup rival's seekers go for the pilot it hunts whenever that pilot is ahead", () => {
    let aimed = 0, missed = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      race(TRACKS[seed % TRACKS.length]!.id, field('pilot'), seed, { rival: 7, hunt: 0 }, (w) => {
        for (const e of w.events) {
          if (e.type !== 'use' || e.item !== 'seeker' || e.p !== 7) continue;
          const prey = w.state.racers[0]!, me = w.state.racers[7]!, k = w.state.items.seekers.at(-1)!;
          if (prey.finish < 0 && prey.place < me.place) { if (k.to === 0) aimed++; else missed++; }
        }
      });
    }
    expect(missed).toBe(0);
    expect(aimed).toBeGreaterThan(0);
  }, 30_000);

  it('Quiet Pell saves boosts for the last lap', () => {
    let early = 0, late = 0;
    for (const seed of [1, 2, 3, 4]) {
      race('belt', field('pilot'), seed, {}, (w) => {
        const pell = w.state.racers.findIndex((r) => r?.rival === 'pell');
        for (const e of w.events) if (e.type === 'use' && e.p === pell && (e.item === 'cell' || e.item === 'skip')) { if (w.state.racers[pell]!.lap < RACE.laps) early++; else late++; }
      });
    }
    expect(early).toBe(0);
    expect(late).toBeGreaterThan(0);
  }, 30_000);
  it('once the race is done the field still out finishes on its own times, not on the moment it ended', () => {
    const w = new RaceWorld('kellern', field('pilot'), 7, undefined, undefined, { cls: 'pilot', rival: 7, hunt: 0 });
    for (let k = 0; k < 60 * 400 && w.state.first < 0; k++) { w.step([]); w.events.length = 0; }
    // as when you are home: the race is done, and the rest fly on by themselves
    w.state.phase = 'done';
    const at = w.state.clock;
    for (let k = 0; k < 60 * 120 && w.state.racers.some((r) => r && r.finish < 0); k++) { w.step([]); w.events.length = 0; }
    const later = w.state.racers.map((r) => r!.finish).filter((f) => f > at);
    expect(later.length).toBeGreaterThan(3);
    // each on its own time (two crossing in the same step is a photo finish, not the moment the race ended)
    expect(new Set(later.map((f) => f.toFixed(2))).size).toBeGreaterThanOrEqual(later.length - 1);
    expect(Math.max(...later) - Math.min(...later)).toBeGreaterThan(1);
  });
});
