import { describe, expect, it } from 'vitest';
import { DUEL_SHIPS } from '../src/content/duel';
import { ITEM, RACE, RACE_SHIPS, TRACKS, trackDef } from '../src/content/race';
import { IDLE_RACE, type RaceControls } from '../src/sim/race/drive';
import { itemOdds } from '../src/sim/race/items';
import { buildTrack, gap, nearest, pathCheck, place } from '../src/sim/race/track';
import { RaceWorld, type Entry, type RaceEvent } from '../src/sim/race/world';

// The race (docs/RACE.md): tracks close and make sense, six bots get round three laps, a lap must be flown, the lights
// reward a good start, and every step is the same on every run.

const six = (bot = true): Entry[] => (['c_patrol', 'g_interceptor', 'o_shade', 't_weaver', 'c_cruiser', 'g_hunter'] as const).map((ship) => ({ ship, bot }));

function run(w: RaceWorld, inputs: (step: number) => Array<RaceControls | null> = () => [], max = 60 * 400): RaceEvent[] {
  const all: RaceEvent[] = [];
  for (let k = 0; k < max && w.state.phase !== 'done'; k++) {
    w.step(inputs(k));
    all.push(...w.events);
    w.events.length = 0;
  }
  return all;
}

describe('race tracks', () => {
  it('every track turns a whole circle, closes with sane straights and is a sensible length', () => {
    for (const def of TRACKS) {
      const c = pathCheck(def);
      expect(c.turned, def.id).toBe(360);
      expect(Math.min(...c.close), def.id).toBeGreaterThan(20);
      const t = buildTrack(def);
      expect(t.len, def.id).toBeGreaterThan(1300);
      expect(t.len, def.id).toBeLessThan(2600);
      // the line ends where it starts: the last sample is a step from the first
      expect(Math.hypot(t.x[0]! - t.x[t.n - 1]!, t.z[0]! - t.z[t.n - 1]!), def.id).toBeLessThan(3);
    }
  });

  it('every ship has race numbers, and top speeds sit within an eighth of each other', () => {
    const tops = DUEL_SHIPS.map((d) => RACE_SHIPS[d.id].top);
    expect(tops.every((x) => x > 0)).toBe(true);
    expect(Math.max(...tops) / Math.min(...tops)).toBeLessThan(1.13);
  });

  it('rock stands clear of the lane everywhere, and strips, crates and fences sit on gentle lane, never in a warp', () => {
    for (const def of TRACKS) {
      const t = buildTrack(def);
      for (const k of t.rocks) for (let i = 0; i < t.n; i++) {
        if (t.warp[i]) continue;
        expect(Math.hypot(k.x - t.x[i]!, k.z - t.z[i]!) - t.half[i]! - k.r, `${def.id} rock at ${k.x.toFixed(0)},${k.z.toFixed(0)}`).toBeGreaterThan(2);
      }
      const gentle = (i: number, what: string): void => {
        expect(t.warp[i], `${def.id} ${what} in a warp`).toBe(0);
        expect(Math.abs(t.bend[i]!), `${def.id} ${what} on a bend`).toBeLessThan(1 / 60);
      };
      for (const sp of t.strips) { gentle(sp.i0, 'strip'); gentle(sp.i1, 'strip end'); }
      for (const c of t.crates) gentle(c.i, 'crate');
      for (const f of t.fences) gentle(f.i, 'fence');
      for (const r of t.rings) expect(t.warp[r], `${def.id} ring in a warp`).toBe(0);
    }
  });

  it('the scenery stands well off the lane everywhere (it isn\'t solid), panels nearest, the big things furthest', () => {
    for (const def of TRACKS) {
      const t = buildTrack(def);
      for (const d of def.dress ?? []) {
        const p = place(t, Math.round(d.at * t.n) % t.n, d.off), clear = d.kind === 'panel' ? 25 : d.kind === 'crowd' ? 40 : 50;
        let near = Infinity;
        for (let i = 0; i < t.n; i++) if (!t.warp[i]) near = Math.min(near, Math.hypot(p.x - t.x[i]!, p.z - t.z[i]!) - t.half[i]!);
        expect(near, `${def.id} ${d.kind} at ${d.at}`).toBeGreaterThan(clear);
      }
    }
  });

  it('the grid is behind the line, on the lane', () => {
    for (const def of TRACKS) {
      const t = buildTrack(def);
      for (const g of t.grid) {
        const on = nearest(t, g.x, g.z, 0, t.n);
        expect(on.along, def.id).toBeGreaterThan(t.len / 2);
        expect(Math.abs(on.lat), def.id).toBeLessThan(t.half[on.i]!);
      }
    }
  });
});

describe('a race', () => {
  it('six bots finish three laps on every track, with nobody lost for long', () => {
    for (const def of TRACKS) for (const seed of [1, 2, 3]) {
      const w = new RaceWorld(def.id, six(), seed);
      const ev = run(w);
      expect(w.state.phase, `${def.id} ${seed}`).toBe('done');
      const finished = w.state.racers.filter((r) => r!.finish >= 0).length;
      expect(finished, `${def.id} ${seed}`).toBeGreaterThanOrEqual(5);
      expect(ev.filter((e) => e.type === 'tow').length, `${def.id} ${seed}`).toBeLessThan(6);
      const winner = w.state.racers[w.state.order[0]!]!;
      expect(winner.laps.length).toBe(RACE.laps);
      expect(winner.finish, `${def.id} ${seed}`).toBeGreaterThan(80);
      expect(winner.finish, `${def.id} ${seed}`).toBeLessThan(200);
    }
    // whole races on every track: 5 to 7 s on a CI runner, past vitest's 5 s default
  }, 30_000);

  it('places follow the finish, then how far round', () => {
    const w = new RaceWorld('kellern', six(), 4);
    run(w);
    const order = w.state.order.map((i) => w.state.racers[i]!);
    order.forEach((r, k) => expect(r.place).toBe(k + 1));
    const done = order.filter((r) => r.finish >= 0);
    for (let k = 1; k < done.length; k++) expect(done[k]!.finish).toBeGreaterThanOrEqual(done[k - 1]!.finish);
  });

  it('a lap only counts with every ring flown: carried past the rings off to the side, a racer gets no lap', () => {
    const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }], 1);
    const t = w.track, r = w.state.racers[0]!;
    run(w, () => [IDLE_RACE], 60 * 4);
    // carried sample by sample (the search follows a racer a few samples a step) from the grid over the line
    const carry = (from: number, to: number, off = 0): void => {
      for (let k = from; k !== to; k = (k + 1) % t.n) {
        r.s.x = t.x[k]! - t.tz[k]! * off; r.s.z = t.z[k]! + t.tx[k]! * off; r.s.vx = 0; r.s.vz = 0;
        w.step([IDLE_RACE]);
      }
    };
    carry(r.i, 3);
    expect(r.lap).toBe(1);
    // lifted most of the way round without flying the rings between (no step of the race can do that), then on over the line
    const far = Math.round(t.n * 0.9);
    r.s.x = t.x[far]!; r.s.z = t.z[far]!; r.i = far; r.along = far * (t.len / t.n);
    carry(far, 5);
    expect(r.ring).toBe(1);
    expect(r.lap).toBe(1);
    expect(r.laps.length).toBe(0);
  });

  it('thrust held as the lights go out is a start boost; held too early, a stall', () => {
    const go = (from: number): RaceEvent[] => {
      const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }], 1);
      return run(w, () => [{ ...IDLE_RACE, thrust: w.state.phase === 'count' && w.state.t > from ? 0 : 1 }], 60 * 5);
    };
    expect(go(0.25).some((e) => e.type === 'startBoost')).toBe(true);
    expect(go(RACE.count).some((e) => e.type === 'stall')).toBe(true);
    expect(go(1).some((e) => e.type === 'startBoost' || e.type === 'stall')).toBe(false);
  });

  it('steps the same every time, and picks up from a copy of its state', () => {
    const a = new RaceWorld('kellern', six(), 9), b = new RaceWorld('kellern', six(), 9);
    for (let k = 0; k < 60 * 30; k++) { a.step([]); b.step([]); }
    expect(a.checksum()).toBe(b.checksum());
    const c = new RaceWorld('kellern', six(), 9, structuredClone(a.state));
    for (let k = 0; k < 60 * 20; k++) { a.step([]); c.step([]); }
    expect(c.checksum()).toBe(a.checksum());
  });

  it('a track built twice is the same to the last bit', () => {
    const a = buildTrack(trackDef('kellern')), b = buildTrack(trackDef('kellern'));
    for (let i = 0; i < a.n; i++) { expect(a.x[i]).toBe(b.x[i]); expect(a.line[i]).toBe(b.line[i]); }
  });
});

describe('items', () => {
  /** Two pilots on Kellern, past the lights, side by side or one ahead. */
  const two = (): RaceWorld => {
    const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }, { ship: 'g_hunter', bot: false }], 1);
    run(w, () => [IDLE_RACE, IDLE_RACE], 60 * 4 + 5);
    return w;
  };
  const at = (w: RaceWorld, seat: number, i: number, lat = 0): void => {
    const r = w.state.racers[seat]!, p = place(w.track, i, lat), along = i * (w.track.len / w.track.n);
    r.s.x = p.x; r.s.z = p.z; r.s.vx = 0; r.s.vz = 0; r.i = i; r.dist += gap(w.track, r.along, along); r.along = along;
  };

  it('the leader never gets a catch-up item; far back gets them', () => {
    const first = itemOdds(0, 1, 8).map(([id]) => id), last = itemOdds(10, 8, 8).map(([id]) => id);
    for (const id of ['seeker', 'tether', 'skip', 'overdrive']) expect(first).not.toContain(id);
    expect(last).toContain('seeker');
    expect(last).toContain('skip');
    expect(last).toContain('overdrive');
  });

  it('a crate gives an item after the roll, and is gone for a while', () => {
    const w = two(), c = w.track.crates[0]!, r = w.state.racers[0]!;
    at(w, 0, c.i, c.lat);
    w.step([IDLE_RACE, IDLE_RACE]);
    expect(r.item).not.toBe('');
    expect(r.roll).toBeGreaterThan(0);
    expect(w.state.items.crates[0]).toBeGreaterThan(0);
    for (let k = 0; k < 60 * ITEM.crate.roll + 2; k++) w.step([IDLE_RACE, IDLE_RACE]);
    expect(r.roll).toBe(0);
  });

  it('a mine spins out whoever flies into it, unless a shield takes it', () => {
    for (const shield of [false, true]) {
      const w = two(), r = w.state.racers[1]!;
      at(w, 1, 300);
      w.state.items.mines.push({ x: r.s.x, z: r.s.z, t: 5, by: 0 });
      if (shield) r.shield = 3;
      w.step([IDLE_RACE, IDLE_RACE]);
      expect(w.state.items.mines.length).toBe(0);
      expect(r.spin > 0).toBe(!shield);
      expect(r.shield).toBe(0);
    }
  });

  it('a seeker catches the ship one place ahead', () => {
    const w = two(), a = w.state.racers[0]!, b = w.state.racers[1]!;
    at(w, 0, 200); at(w, 1, 260);
    w.step([IDLE_RACE, IDLE_RACE]);
    expect(b.place).toBe(1);
    a.item = 'seeker'; a.roll = 0;
    let hit = false;
    for (let k = 0; k < 60 * 4 && !hit; k++) {
      w.step([k === 0 ? { ...IDLE_RACE, item: true } : IDLE_RACE, IDLE_RACE]);
      hit = w.events.some((e) => e.type === 'hit' && e.p === 1 && e.item === 'seeker');
      w.events.length = 0;
    }
    expect(hit).toBe(true);
    expect(b.spin).toBeGreaterThan(0);
  });

  it('a lane skip jumps along the lane and still counts the rings it passes', () => {
    const w = two(), r = w.state.racers[0]!, t = w.track;
    const ring = t.rings[1]!;
    at(w, 0, ring - 10);
    r.lap = 1; r.ring = 1;
    w.step([IDLE_RACE, IDLE_RACE]);
    const ringBefore = r.ring, dist = r.dist;
    r.item = 'skip'; r.roll = 0;
    w.step([{ ...IDLE_RACE, item: true }, IDLE_RACE]);
    expect(r.dist - dist).toBeGreaterThan(ITEM.skip.ahead * 0.8);
    expect(r.ring).toBe(ringBefore + 1);
  });
});
