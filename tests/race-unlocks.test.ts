import { describe, expect, it } from 'vitest';
import { CLASSES, CUP_ORDER, CUP_SHIPS, CUPS, PAINTS, RIVALS, START_SHIPS, TRACKS, type RivalId } from '../src/content/race';
import { DUEL_SHIPS } from '../src/content/duel';
import { freshRaceSave, migrateRaceSave, noteCup, noteTrial } from '../src/race/save';
import { buildTrack, mirrorDef, pathCheck } from '../src/sim/race/track';
import { earned, howToOpen, isOpen, medalPoints, openNew, openTrack, type UnlockId } from '../src/sim/race/unlocks';
import { RaceWorld, type Entry } from '../src/sim/race/world';
import { medalTimes } from '../src/sim/race/ghost';

// Step 10 of the standalone plan: unlocks and the garage. Trophies open everything, with no money and no grind; what is
// opened stays open; Mirror class flies every track flipped left to right (docs/RACE.md "Unlocks and garage").

const inGame = (cup: string): boolean => CUPS.some((c) => c.id === cup);

describe('unlocks', () => {
  it('twelve ships: four to start, two for each cup, none twice', () => {
    const all = [...START_SHIPS, ...CUP_ORDER.flatMap((c) => CUP_SHIPS[c])];
    expect(new Set(all).size).toBe(12);
    expect(new Set(all)).toEqual(new Set(DUEL_SHIPS.map((s) => s.id)));
    // one starter from each side
    expect(new Set(START_SHIPS.map((s) => s.split('_')[0])).size).toBe(4);
  });

  it('a fresh save: the first cup and its tracks, Cadet and Pilot, the starters, and the ships of cups still to come', () => {
    const s = freshRaceSave();
    const fresh = openNew(s);
    expect(fresh).toContain('cup:dock');
    expect(fresh).toContain('class:cadet');
    expect(fresh).toContain('class:pilot');
    for (const id of START_SHIPS) expect(fresh).toContain(`ship:${id}`);
    for (const tr of CUPS[0]!.tracks) expect(fresh).toContain(`track:${tr}`);
    for (const cup of CUP_ORDER) for (const id of CUP_SHIPS[cup]) expect(fresh.includes(`ship:${id}`), id).toBe(!inGame(cup));
    expect(fresh).not.toContain('class:ace');
    expect(fresh).not.toContain('class:mirror');
    for (const p of PAINTS) expect(fresh).not.toContain(`paint:${p.id}`);
    // a second look opens nothing more
    expect(openNew(s)).toEqual([]);
  });

  it('walks a fresh save through every unlock there is today', () => {
    const s = freshRaceSave();
    openNew(s);
    // any trophy in the first cup: its two ships and the next cup
    noteCup(s, 'dock', 'cadet', 'bronze', false);
    const a = openNew(s);
    for (const id of CUP_SHIPS.dock) expect(a).toContain(`ship:${id}`);
    expect(a).toContain('cup:frontier');
    expect(a).not.toContain('class:ace');
    // gold in every cup in the game at Pilot: the later cups' ships and the cup after each, and Ace; at Ace: Mirror
    for (const c of CUPS) noteCup(s, c.id, 'pilot', 'gold', false);
    const b = openNew(s);
    for (const c of CUPS.slice(1)) for (const id of CUP_SHIPS[c.id]) expect(b).toContain(`ship:${id}`);
    expect(b.filter((x) => x.startsWith('class:'))).toEqual(['class:ace']);
    for (const c of CUPS) noteCup(s, c.id, 'ace', 'gold', true);
    expect(openNew(s)).toEqual(['class:mirror']);
    // time trial medals: bronze one, silver two, gold three; a paint for every four
    const run = (time: number) => ({ time, laps: [time / 3, time / 3, time / 3], ship: 'g_striker', ghost: 'AAA=' });
    noteTrial(s, 'kellern', run(medalTimes('kellern').gold));  // gold: 3
    expect(medalPoints(s)).toBe(3);
    expect(openNew(s)).toEqual([]);
    noteTrial(s, 'belt', run(medalTimes('belt').bronze));     // bronze: 4
    expect(medalPoints(s)).toBe(4);
    expect(openNew(s)).toEqual(['paint:night']);
    for (const tr of TRACKS) noteTrial(s, tr.id, run(60));
    expect(medalPoints(s)).toBe(TRACKS.length * 3);
    expect(openNew(s)).toEqual(PAINTS.filter((p) => p.medals > 4 && p.medals <= TRACKS.length * 3).map((p) => `paint:${p.id}`));
    // everything in the game is open now, once each cup's tracks have been raced in it
    for (const c of CUPS) for (const tr of c.tracks) openTrack(s, tr);
    const all: UnlockId[] = [...CUPS.map((c) => `cup:${c.id}` as const), ...Object.keys(CLASSES).map((c) => `class:${c}` as UnlockId), ...DUEL_SHIPS.map((x) => `ship:${x.id}` as const), ...TRACKS.map((x) => `track:${x.id}` as const)];
    for (const id of all) expect(isOpen(s, id), id).toBe(true);
  });

  it('what is opened stays open, even when the rules would not give it now', () => {
    const s = freshRaceSave();
    s.opened.push('class:ace');
    expect(earned(s)).not.toContain('class:ace');
    openNew(s);
    expect(isOpen(s, 'class:ace')).toBe(true);
  });

  it('a track of a later cup opens once raced in its cup', () => {
    const s = freshRaceSave();
    const later = TRACKS.find((t) => !CUPS[0]!.tracks.includes(t.id) && CUPS.some((c) => c.tracks.includes(t.id)));
    // every track is in the first cup until the later cups come (steps 13 to 16)
    if (!later) { expect(openTrack(s, 'kellern')).toBe(true); expect(openTrack(s, 'kellern')).toBe(false); return; }
    openNew(s);
    expect(isOpen(s, `track:${later.id}`)).toBe(false);
    expect(openTrack(s, later.id)).toBe(true);
    expect(isOpen(s, `track:${later.id}`)).toBe(true);
  });

  it('says how every locked thing opens', () => {
    for (const cup of CUP_ORDER.slice(1)) expect(howToOpen(`cup:${cup}`).text).toMatch(/\{cup\}/);
    for (const cup of CUP_ORDER) for (const id of CUP_SHIPS[cup]) expect(howToOpen(`ship:${id}`).text, id).not.toBe('');
    expect(howToOpen('class:ace').text).toBe('Gold in every cup at Pilot');
    expect(howToOpen('class:mirror').text).toBe('Gold in every cup at Ace');
    for (const p of PAINTS) expect(howToOpen(`paint:${p.id}`).vars?.n).toBe(p.medals);
  });

  it('an old save opens nothing until it loads, then what its trophies earn', () => {
    const s = migrateRaceSave({ v: 3, cups: { 'dock.cadet': { trophy: 'silver', star: false } } });
    expect(s.opened).toEqual([]);
    expect(s.paints).toEqual({});
    const got = openNew(s);
    for (const id of CUP_SHIPS.dock) expect(got).toContain(`ship:${id}`);
    const back = migrateRaceSave(JSON.parse(JSON.stringify({ ...s, paints: { g_striker: 'night', x: 3 }, opened: [...s.opened, 7, 'class:ace', 'class:ace'] })));
    expect(back.paints).toEqual({ g_striker: 'night' });
    expect(back.opened.filter((x) => x === 'class:ace')).toHaveLength(1);
    expect(back.opened).not.toContain(7);
  });
});

describe('mirror class', () => {
  it('every track flipped twice is the track again, and turns the other way round', () => {
    for (const def of TRACKS) {
      expect(mirrorDef(mirrorDef(def)), def.id).toEqual(def);
      expect(pathCheck(mirrorDef(def)).turned, def.id).toBeCloseTo(-pathCheck(def).turned, 6);
    }
  });

  it('a flipped track is the same track reflected: the same length, every point with z the other way', () => {
    for (const def of TRACKS) {
      const a = buildTrack(def), b = buildTrack(mirrorDef(def));
      expect(b.len, def.id).toBeCloseTo(a.len, 3);
      expect(b.n).toBe(a.n);
      for (let i = 0; i < a.n; i += 37) {
        expect(b.x[i]!, `${def.id} ${i}`).toBeCloseTo(a.x[i]!, 3);
        expect(b.z[i]!, `${def.id} ${i}`).toBeCloseTo(-a.z[i]!, 3);
      }
      expect(b.crates.length).toBe(a.crates.length);
      expect(b.rocks.length).toBe(a.rocks.length);
    }
  });

  it('the field races every flipped track to the flag at Mirror class, The Nine included', () => {
    const nine = RIVALS.filter((r) => r.ace);
    const ids = ['vance', 'sorensen', 'kade', 'hask', 'ashgrove', 'pell'] as RivalId[];
    const field: Entry[] = [
      ...nine.map((r) => ({ ship: r.ship, bot: true, skill: 0.95, rival: r.id })),
      ...ids.map((id, k) => ({ ship: RIVALS.find((x) => x.id === id)!.ship, bot: true, skill: 0.8 + 0.2 * (k / 5), rival: id })),
    ].slice(0, 8);
    for (const def of TRACKS) {
      const w = new RaceWorld(def.id, field, 3, undefined, undefined, { cls: 'mirror' });
      // the world flew the flipped track
      expect(w.track.z[20]!, def.id).toBeCloseTo(-buildTrack(def).z[20]!, 3);
      for (let k = 0; k < 60 * 400 && w.state.phase !== 'done'; k++) { w.step([]); w.events.length = 0; }
      expect(w.state.phase, def.id).toBe('done');
      expect(w.state.racers.filter((r) => r && r.finish > 0).length, def.id).toBeGreaterThanOrEqual(7);
    }
  }, 60_000);
});
