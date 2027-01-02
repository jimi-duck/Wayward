import { describe, expect, it } from 'vitest';
import { BENCH_TRACKS, BLAST, BOOST, CUPS, FLARE, FREIGHT, KIT_IDS, kitOf, MOVER, PILLAR, RACE, RIVALS, THRESHOLD, TRACKS, WELL, type TrackDef } from '../src/content/race';
import { blastIn, blastNow, buildTrack, fenceSide, flareAt, freighterAt, freighterOver, mirrorDef, moverAt, place, within } from '../src/sim/race/track';
import { RaceWorld, RACE_STEP } from '../src/sim/race/world';
import { STRETCH, surveyField, surveyTrack } from '../src/sim/race/survey';
import { BORE, boreRadii, boreSpan, moonOf } from '../src/sim/race/moon';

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
    }, 30_000);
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

// Lantern Mile's freighters (docs/RACE.md "Freighters"): each crosses the lane one way, waits past the far edge and
// comes back, on its own beat. The lane opens out where they cross, the bots plan round their passes, and a ship that
// flies into one spins out.
describe('freighters', () => {
  const crossing = (): TrackDef[] => ALL.filter((d) => d.crossers?.length);

  it('cross where the lane runs straight and opens out, and wait off it between passes', () => {
    expect(crossing().map((d) => d.id)).toContain('lantern');
    for (const def of crossing()) {
      const t = buildTrack(def), step = t.len / t.n;
      for (const c of t.crossers) {
        for (let k = -Math.round(40 / step); k <= Math.round(40 / step); k++) expect(Math.abs(t.bend[(c.i + k + t.n) % t.n]!), `${def.id} ${c.i}`).toBeLessThan(0.002);
        expect(t.half[c.i]).toBe(FREIGHT.wide);
        const dur = (2 * (t.half[c.i]! + FREIGHT.reach)) / FREIGHT.speed;
        expect(c.period, `${def.id} ${c.i}`).toBeGreaterThan(dur + 1);
      }
    }
  });

  it('take turns each way, and the passes the bots plan round are the ones flown', () => {
    const t = buildTrack(crossing()[0]!), c = t.crossers[0]!, half = t.half[c.i]!, clear = FREIGHT.len / 2 + 3;
    const a = freighterAt(c, half, c.period * 2 - c.phase + 0.5), b = freighterAt(c, half, c.period * 3 - c.phase + 0.5);
    expect(a.moving && b.moving).toBe(true);
    expect(a.dir).toBe(-b.dir);
    for (const x of [-half, -7, 0, 4, half]) for (const clock of [0, 3.3, 11.7]) {
      // sampled every hundredth of a second: the stretches a freighter is over x
      const seen: [number, number][] = [];
      let from = -1;
      for (let k = 0; k <= 2000 && seen.length < 2; k++) {
        const f = freighterAt(c, half, clock + k / 100), over = f.moving && Math.abs(x - f.lat) < clear;
        if (over && from < 0) from = k / 100;
        if (!over && from >= 0) { seen.push([from, k / 100]); from = -1; }
      }
      const got = freighterOver(c, half, x, clock, clear);
      expect(got.length).toBe(2);
      got.forEach(([p0, p1], k) => {
        expect(Math.abs(Math.max(0, p0) - seen[k]![0]), `${x} ${clock}`).toBeLessThan(0.02);
        expect(Math.abs(p1 - seen[k]![1]), `${x} ${clock}`).toBeLessThan(0.02);
      });
    }
  });

  it('go the other way round with Mirror', () => {
    const def = crossing()[0]!, t = buildTrack(def), m = buildTrack(mirrorDef(def));
    t.crossers.forEach((c, k) => {
      for (const clock of [0.5, 4, 9.2]) expect(freighterAt(m.crossers[k]!, t.half[c.i]!, clock).lat).toBeCloseTo(-freighterAt(c, t.half[c.i]!, clock).lat, 9);
    });
  });

  it('spin out a ship that flies into one; a shield takes it instead', () => {
    const def = crossing()[0]!, t = buildTrack(def), c = t.crossers[0]!, step = t.len / t.n;
    const fly = (shield: number): { hit: boolean; blocked: boolean; spin: number } => {
      const w = new RaceWorld(def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      // a freighter over the middle of the lane, the ship just short of its line, in the middle
      w.state.clock = c.period * 2 - c.phase + (t.half[c.i]! + FREIGHT.reach) / FREIGHT.speed;
      const i = (c.i - Math.round(3 / step) + t.n) % t.n, p = place(t, i, 0), r = w.state.racers[0]!;
      r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-t.tz[i]!, t.tx[i]!); r.s.vx = t.tx[i]! * 30; r.s.vz = t.tz[i]! * 30;
      r.i = i; r.along = i * step; r.lat = 0; r.shield = shield;
      w.events.length = 0;
      w.step([{ turn: 0, thrust: 1, drift: false, boost: false, item: false }]);
      return { hit: w.events.some((e) => e.type === 'hit' && e.item === 'freighter'), blocked: w.events.some((e) => e.type === 'blocked'), spin: r.spin };
    };
    const bare = fly(0), shielded = fly(5);
    expect(bare.hit).toBe(true);
    expect(bare.spin).toBeGreaterThan(0);
    expect(shielded).toEqual({ hit: false, blocked: true, spin: 0 });
  });

  it('the bots see them coming: in two races a freighter catches one only now and then', () => {
    const def = crossing()[0]!, t = buildTrack(def);
    let hits = 0;
    for (const seed of [11, 12]) {
      const w = new RaceWorld(def.id, surveyField('pilot', seed), seed, undefined, t, { cls: 'pilot' });
      for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
        w.step([]);
        hits += w.events.filter((e) => e.type === 'hit' && e.item === 'freighter').length;
        w.events.length = 0;
      }
    }
    // 8 racers, 3 laps, 3 crossings, 2 races: 144 crossings
    expect(hits).toBeLessThanOrEqual(6);
  });
});

describe('blast charges', () => {
  const blasting = (): TrackDef[] => ALL.filter((d) => d.blasts?.length);

  it('sit on calm lane or in a shortcut, and go off once a period, as the lamp counts down to', () => {
    expect(blasting().map((d) => d.id)).toContain('quarry');
    for (const def of blasting()) {
      const t = buildTrack(def);
      for (const b of t.blasts) {
        const cut = t.cuts.some((c) => Math.sign(b.lat) === c.side && (b.i - c.i0 + t.n) % t.n <= (c.i1 - c.i0 + t.n) % t.n);
        if (!cut) expect(Math.abs(b.lat), `${def.id} ${b.i}`).toBeLessThanOrEqual(t.half[b.i]!);
        // never in a twist or a steep bank: a charge on a lane on its side doesn't read
        expect(Math.abs(Math.atan2(Math.sin(t.roll[b.i]!), Math.cos(t.roll[b.i]!))), `${def.id} ${b.i}`).toBeLessThan(0.4);
        // the clock added up a step at a time, as the race runs it
        let fired = 0, clock = 0, was = blastIn(b, 0);
        for (let k = 1; k <= Math.round((b.period * 3) / RACE_STEP); k++) {
          const before = clock;
          clock += RACE_STEP;
          const left = blastIn(b, clock);
          // the count runs down to the step it goes, then starts again from a whole period
          if (blastNow(b, before, clock)) { fired++; expect(was).toBeLessThanOrEqual(RACE_STEP + 1e-9); expect(left).toBeGreaterThan(b.period - RACE_STEP - 1e-9); }
          else expect(left).toBeLessThan(was);
          was = left;
        }
        expect(fired).toBe(3);
      }
    }
  });

  it('go to the other side of the lane with Mirror', () => {
    const def = blasting()[0]!, t = buildTrack(def), m = buildTrack(mirrorDef(def));
    t.blasts.forEach((b, k) => expect(m.blasts[k]!.lat).toBe(-b.lat));
  });

  it('spin out a ship within reach as they go; a shield takes it, and one out of reach flies on', () => {
    const def = blasting()[0]!, t = buildTrack(def), b = t.blasts[0]!, step = t.len / t.n;
    const sit = (lat: number, shield: number): { hit: boolean; blocked: boolean; spin: number; went: boolean } => {
      const w = new RaceWorld(def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      // the ship on the charge's sample, the charge a step from going
      w.state.clock = b.period * 4 - b.phase - RACE_STEP / 2;
      const i = b.i, p = place(t, i, lat), r = w.state.racers[0]!;
      r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-t.tz[i]!, t.tx[i]!); r.s.vx = r.s.vz = 0;
      r.i = i; r.along = i * step; r.lat = lat; r.shield = shield;
      w.events.length = 0;
      w.step([{ turn: 0, thrust: 0, drift: false, boost: false, item: false }]);
      return {
        hit: w.events.some((e) => e.type === 'hit' && e.item === 'blast'), blocked: w.events.some((e) => e.type === 'blocked'), spin: r.spin,
        went: w.events.some((e) => e.type === 'blast'),
      };
    };
    const on = sit(b.lat, 0), shielded = sit(b.lat, 5), out = sit(b.lat + Math.sign(-b.lat || 1) * (BLAST.r + 3), 0);
    expect(on.went && on.hit).toBe(true);
    expect(on.spin).toBeGreaterThan(0);
    expect(shielded).toEqual({ hit: false, blocked: true, spin: 0, went: true });
    expect(out).toEqual({ hit: false, blocked: false, spin: 0, went: true });
  });

  it('the sharp bots time them; a weaker one reads only the lamp and gets caught now and then', { timeout: 60_000 }, () => {
    const def = blasting()[0]!, t = buildTrack(def);
    // three races each: one race is a throw of the dice (eight sharp bots are caught 0 to 2 times in one)
    const caught = (skill: number): number => [5, 6, 7].reduce((a, seed) => a + once(skill, seed), 0);
    const once = (skill: number, seed: number): number => {
      let hits = 0;
      const w = new RaceWorld(def.id, surveyField('pilot', 5).map((e) => ({ ...e, skill })), seed, undefined, t, { cls: 'pilot' });
      for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
        w.step([]);
        hits += w.events.filter((e) => e.type === 'hit' && e.item === 'blast').length;
        w.events.length = 0;
      }
      return hits;
    };
    const sharp = caught(0.9), weak = caught(0.6);
    expect(sharp).toBeLessThanOrEqual(5);
    expect(weak).toBeLessThanOrEqual(18);
  });
});

describe('ice', () => {
  it('lies where the rows put it, and a ship on it knows', () => {
    const def = ALL.find((d) => d.ice?.length)!, t = buildTrack(def), step = t.len / t.n;
    expect(def.id).toBe('ice');
    let units = 0;
    for (let i = 0; i < t.n; i++) units += t.icy[i]!;
    const want = def.ice!.reduce((a, p) => a + p.len, 0);
    expect(Math.abs(units * step - want)).toBeLessThan(def.ice!.length * step * 2);
    // fly the field round: each racer's icy flag is the lane's under it
    const w = new RaceWorld(def.id, surveyField('pilot', 3), 3, undefined, t, { cls: 'pilot' });
    let on = 0, off = 0;
    for (let n = 0; n < 60 * 40; n++) {
      w.step([]);
      w.events.length = 0;
      for (const r of w.state.racers) if (r && w.state.phase === 'race') { if (r.icy) { on++; expect(t.icy[r.i]).toBe(1); } else off++; }
    }
    expect(on).toBeGreaterThan(0);
    expect(off).toBeGreaterThan(0);
  });

  it('mirrors with the track', () => {
    const def = ALL.find((d) => d.ice?.length)!;
    expect(Array.from(buildTrack(mirrorDef(def)).icy)).toEqual(Array.from(buildTrack(def).icy));
  });
});

describe('the wreck', () => {
  const wreck = (): TrackDef => ALL.find((d) => d.hall)!;

  it('runs inside from a little before its first piece to a little past its last, the same with Mirror', () => {
    const def = wreck(), t = buildTrack(def), m = buildTrack(mirrorDef(def)), step = t.len / t.n;
    expect(def.id).toBe('wreck');
    let inside = 0;
    for (let i = 0; i < t.n; i++) inside += t.hall[i]!;
    // pieces 6 and 7: a straight of 320 and a quarter turn of radius 45, plus its lead and tail
    const h = def.hall!, want = 320 + (45 * Math.PI) / 2 + (h.lead ?? 0) + (h.tail ?? 0);
    expect(Math.abs(inside * step - want)).toBeLessThan(12);
    expect(Array.from(m.hall)).toEqual(Array.from(t.hall));
  });

  it('keeps its bulkhead doors in the hangar, on its straight', () => {
    const t = buildTrack(wreck()), doors = t.fences.filter((f) => f.door);
    expect(doors.length).toBe(2);
    for (const f of doors) {
      expect(t.hall[f.i]).toBe(1);
      expect(Math.abs(t.bend[f.i]!)).toBeLessThan(0.002);
    }
  });

  it('a shut door spins out a ship that flies into it; the open side lets it through', () => {
    const def = wreck(), t = buildTrack(def), f = t.fences.find((x) => x.door)!, step = t.len / t.n;
    const fly = (lat: number): { door: boolean; spin: number } => {
      const w = new RaceWorld(def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      // mid-period, so it won't switch as the ship goes through
      w.state.clock = f.period * 4 - f.phase + f.period / 2;
      const i = (f.i - Math.round(2 / step) + t.n) % t.n, p = place(t, i, lat), r = w.state.racers[0]!;
      r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-t.tz[i]!, t.tx[i]!); r.s.vx = t.tx[i]! * 30; r.s.vz = t.tz[i]! * 30;
      r.i = i; r.along = i * step; r.lat = lat;
      w.events.length = 0;
      for (let k = 0; k < 10; k++) w.step([{ turn: 0, thrust: 1, drift: false, boost: false, item: false }]);
      return { door: w.events.some((e) => e.type === 'hit' && e.item === 'door'), spin: r.spin };
    };
    const shut = fenceSide(f, f.period * 4 - f.phase + f.period / 2).side, h = t.half[f.i]! / 2;
    const into = fly(shut * h), past = fly(-shut * h);
    expect(into.door).toBe(true);
    expect(into.spin).toBeGreaterThan(0);
    expect(past).toEqual({ door: false, spin: 0 });
  });

  it('the bots read the doors: in two races they shut on one only now and then', () => {
    const def = wreck(), t = buildTrack(def);
    let hits = 0;
    for (const seed of [11, 12]) {
      const w = new RaceWorld(def.id, surveyField('pilot', seed), seed, undefined, t, { cls: 'pilot' });
      for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
        w.step([]);
        hits += w.events.filter((e) => e.type === 'hit' && e.item === 'door').length;
        w.events.length = 0;
      }
    }
    // 8 racers, 3 laps, 2 doors, 2 races: 96 doors flown through
    expect(hits).toBeLessThanOrEqual(12);
  });
});

describe('the moon', () => {
  const hollow = (): TrackDef => ALL.find((d) => d.bore)!;

  it('bores through from one portal to the other, opening into the hollow, the same with Mirror', () => {
    const def = hollow(), t = buildTrack(def), m = buildTrack(mirrorDef(def));
    expect(def.id).toBe('hollow');
    let bore = 0, open = 0;
    for (let i = 0; i < t.n; i++) { if (t.hall[i] === 2) bore++; if (t.hall[i] === 3) open++; }
    expect(bore).toBeGreaterThan(0);
    expect(open).toBeGreaterThan(0);
    expect(Array.from(m.hall)).toEqual(Array.from(t.hall));
    // the tube is its bore's width past the lane, and the hollow's in the hollow
    const rad = boreRadii(t), span = boreSpan(t)!;
    for (let i = 0; i < t.n; i++) {
      if (t.hall[i] === 3) expect(rad[i]).toBeCloseTo(BORE.hollow, 6);
      if (t.hall[i] === 2 && i !== span.i0) expect(rad[i]).toBeGreaterThanOrEqual(t.half[i]! + BORE.pad - 1e-6);
    }
  });

  it('is a ball round the tube, with rock over it, and clear of the rest of the lap', () => {
    const t = buildTrack(hollow()), moon = moonOf(t)!, span = boreSpan(t)!;
    expect(moon).not.toBeNull();
    const d = (i: number, up = 0): number => Math.hypot(t.x[i]! - moon.x, t.y[i]! + up - moon.y, t.z[i]! - moon.z);
    const step = t.len / t.n, mouth = Math.round(BORE.mouth / step);
    for (let k = mouth; k < ((span.i1 - span.i0 + t.n) % t.n) - mouth; k++) {
      const i = (span.i0 + k) % t.n;
      expect(d(i, moon.tube[i]! - BORE.floor) + moon.tube[i]! + BORE.skin).toBeLessThanOrEqual(moon.r + 1e-6);
    }
    const along = (span.i1 - span.i0 + t.n) % t.n;
    for (let k = along + mouth; k < t.n - mouth; k++) {
      const i = (span.i0 + k) % t.n;
      expect(d(i) - t.half[i]!).toBeGreaterThanOrEqual(moon.r + BORE.clear - 1e-6);
    }
    // a portal at each end, wider than the tube
    for (const q of moon.portals) expect(q.r).toBeGreaterThan(moon.tube[q.i]!);
  });

  it('stands its crystal pillars on the lane in the hollow, far enough apart to weave, and Mirror flips them', () => {
    const def = hollow(), t = buildTrack(def), m = buildTrack(mirrorDef(def));
    expect(t.pillars.length).toBeGreaterThanOrEqual(3);
    for (const [k, p] of t.pillars.entries()) {
      expect(t.hall[p.i]).toBe(3);
      expect(Math.abs(p.lat)).toBeLessThan(t.half[p.i]!);
      // room past it on the wide side for a ship
      expect(t.half[p.i]! - Math.abs(p.lat) - p.r).toBeGreaterThan(PILLAR.clear + 2);
      expect(m.pillars[k]!.lat).toBeCloseTo(-p.lat, 6);
    }
  });

  it('the bots weave the pillars: in two races they clip one only now and then', () => {
    const def = hollow(), t = buildTrack(def);
    let hits = 0;
    for (const seed of [11, 12]) {
      const w = new RaceWorld(def.id, surveyField('pilot', seed), seed, undefined, t, { cls: 'pilot' });
      for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
        w.step([]);
        for (const e of w.events) if (e.type === 'rock' && t.pillars.some((q) => Math.hypot(q.x - e.x, q.z - e.z) < q.r + 3)) hits++;
        w.events.length = 0;
      }
    }
    // 8 racers, 3 laps, 4 pillars, 2 races: 192 pillars flown past
    expect(hits).toBeLessThanOrEqual(10);
  }, 60_000);
});

describe('gas', () => {
  const nebula = (): TrackDef => ALL.find((d) => d.gas?.length)!;

  it('lies over the stretches its rows give, the same with Mirror', () => {
    const def = nebula(), t = buildTrack(def), m = buildTrack(mirrorDef(def)), step = t.len / t.n;
    expect(def.id).toBe('nebula');
    let inside = 0;
    for (let i = 0; i < t.n; i++) inside += t.gas[i]!;
    const want = def.gas!.reduce((a, g) => a + g.len, 0);
    expect(Math.abs(inside * step - want)).toBeLessThan(def.gas!.length * 2 * step + 1e-6);
    for (const g of def.gas!) expect(t.gas[Math.round(g.at * t.n + g.len / step / 2) % t.n]).toBe(1);
    expect(Array.from(m.gas)).toEqual(Array.from(t.gas));
  });
});

describe('movers', () => {
  const swaying = (): TrackDef => ALL.find((d) => d.movers?.some((m) => m.kind === 'sway'))!;
  const drifting = (): TrackDef => ALL.find((d) => d.movers?.some((m) => m.kind === 'drift'))!;

  it('a tendril (or a cargo pod) sways through the lane between its bounds; ice drifts edge to edge and round again', () => {
    const t = buildTrack(swaying()), c = buildTrack(drifting()), f = buildTrack(ALL.find((d) => d.id === 'freeport')!);
    expect(t.def.id).toBe('reef');
    expect(c.def.id).toBe('comet');
    expect(f.movers.every((m) => m.look === 'pod')).toBe(true);
    for (const [tr, m] of [...t.movers.map((m) => [t, m] as const), ...f.movers.map((m) => [f, m] as const)]) {
      const t = tr;
      let lo = Infinity, hi = -Infinity;
      for (let clock = 0; clock < m.period; clock += m.period / 64) { const l = moverAt(m, t.half[m.i]!, clock); lo = Math.min(lo, l); hi = Math.max(hi, l); }
      expect(lo).toBeCloseTo(m.off - Math.abs(m.amp), 1);
      expect(hi).toBeCloseTo(m.off + Math.abs(m.amp), 1);
      // never past the lane's edge, and on gentle lane, where a ship can see it coming
      expect(Math.max(Math.abs(lo), Math.abs(hi))).toBeLessThanOrEqual(t.half[m.i]!);
      expect(Math.abs(t.bend[m.i]!)).toBeLessThan(1 / 60);
    }
    for (const m of c.movers) {
      const span = c.half[m.i]! + MOVER.edge, dir = m.off < 0 ? -1 : 1;
      expect(moverAt(m, c.half[m.i]!, m.period - m.phase)).toBeCloseTo(-dir * span, 6);
      expect(moverAt(m, c.half[m.i]!, m.period * 1.5 - m.phase)).toBeCloseTo(0, 6);
      expect(moverAt(m, c.half[m.i]!, m.period * 1.999 - m.phase) * dir).toBeGreaterThan(span * 0.99);
      expect(Math.abs(c.bend[m.i]!)).toBeLessThan(1 / 60);
    }
  });

  it('go the other way across the lane with Mirror', () => {
    for (const def of [swaying(), drifting()]) {
      const t = buildTrack(def), m = buildTrack(mirrorDef(def));
      for (const [k, a] of t.movers.entries()) for (const clock of [0.3, 2.2, 7.9]) {
        expect(moverAt(m.movers[k]!, m.half[a.i]!, clock)).toBeCloseTo(-moverAt(a, t.half[a.i]!, clock), 9);
      }
    }
  });

  it('are solid: a ship flying into one is pushed off it and slowed; one flying past goes on', () => {
    const def = swaying(), t = buildTrack(def), m = t.movers.find((x) => x.off === 0)!, step = t.len / t.n;
    const fly = (into: boolean): { rock: boolean; v: number } => {
      const w = new RaceWorld(def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      const lat0 = moverAt(m, t.half[m.i]!, w.state.clock + 0.3), lat = into ? lat0 : lat0 + (lat0 > 0 ? -9 : 9);
      const i = (m.i - Math.round(9 / step) + t.n) % t.n, p = place(t, i, lat), r = w.state.racers[0]!;
      r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-t.tz[i]!, t.tx[i]!); r.s.vx = t.tx[i]! * 30; r.s.vz = t.tz[i]! * 30;
      r.i = i; r.along = i * step; r.lat = lat;
      w.events.length = 0;
      let rock = false;
      for (let k = 0; k < 24; k++) { w.step([{ turn: 0, thrust: 0, drift: false, boost: false, item: false }]); rock ||= w.events.some((e) => e.type === 'rock'); w.events.length = 0; }
      return { rock, v: Math.hypot(r.s.vx, r.s.vz) };
    };
    const hit = fly(true), miss = fly(false);
    expect(hit.rock).toBe(true);
    expect(miss.rock).toBe(false);
    expect(hit.v).toBeLessThan(miss.v);
  });

  it('the bots read them: in two races at Pilot they clip one only now and then', () => {
    // 8 racers, 3 laps, 2 races: 336 tendrils swung past (seven), 288 lumps of ice (six)
    // and Freeport Market's five cargo pods (240 passed)
    for (const [def, most] of [[swaying(), 36], [drifting(), 12], [ALL.find((d) => d.id === 'freeport')!, 30]] as const) {
      const t = buildTrack(def);
      let hits = 0;
      for (const seed of [11, 12]) {
        const w = new RaceWorld(def.id, surveyField('pilot', seed), seed, undefined, t, { cls: 'pilot' });
        for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
          w.step([]);
          hits += w.events.filter((e) => e.type === 'rock').length;
          w.events.length = 0;
        }
      }
      expect({ track: def.id, hits: Math.min(hits, most + 1) }).toEqual({ track: def.id, hits: Math.min(hits, most) });
    }
  }, 120_000);
});

describe('flares', () => {
  const def = (): TrackDef => ALL.find((d) => d.id === 'flare')!;

  it('warn, then blow, then calm, once a period; on gentle lane, with time to get across between them', () => {
    const t = buildTrack(def());
    expect(t.flares.length).toBeGreaterThan(0);
    for (const f of t.flares) {
      expect(f.period).toBeGreaterThan(FLARE.warn + FLARE.blow + 1);
      const at = (s: number): string => flareAt(f, s - f.phase + f.period * 3).now;
      expect(at(0.1)).toBe('warn');
      expect(at(FLARE.warn + 0.1)).toBe('blow');
      expect(at(FLARE.warn + FLARE.blow + 0.1)).toBe('calm');
      expect(at(f.period + 0.1)).toBe('warn');
      for (let i = f.i0; within(i, f.i0, f.i1); i = (i + 1) % t.n) expect(Math.abs(t.bend[i]!)).toBeLessThan(1 / 60);
    }
  });

  it('blow the other way with Mirror', () => {
    const t = buildTrack(def()), m = buildTrack(mirrorDef(def()));
    t.flares.forEach((f, k) => { expect(m.flares[k]!.dir).toBe(-f.dir); expect(m.flares[k]!.i0).toBe(f.i0); });
  });

  it('carry a ship across: one going with it fills its tank, one steering against it does not', () => {
    const t = buildTrack(def()), f = t.flares[0]!, step = t.len / t.n;
    const fly = (against: boolean): { moved: number; tank: number } => {
      const w = new RaceWorld(t.def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
      while (w.state.phase === 'count') w.step([null]);
      // just into the stretch, on the side it blows from, as it starts to blow
      w.state.clock = f.period * 4 - f.phase + FLARE.warn + 0.05;
      const i = (f.i0 + 10) % t.n, lat = -f.dir * 8, p = place(t, i, lat), r = w.state.racers[0]!;
      const hd = Math.atan2(-t.tz[i]!, t.tx[i]!) + (against ? f.dir * 0.35 : 0);
      r.s.x = p.x; r.s.z = p.z; r.s.heading = hd; r.s.vx = t.tx[i]! * 30; r.s.vz = t.tz[i]! * 30;
      r.i = i; r.along = i * step; r.lat = lat; r.tank = 0;
      for (let k = 0; k < 60; k++) w.step([{ turn: 0, thrust: 1, drift: false, boost: false, item: false }]);
      return { moved: (r.lat - lat) * f.dir, tank: r.tank };
    };
    const go = fly(false), fight = fly(true);
    expect(go.moved).toBeGreaterThan(FLARE.drift * 0.6);
    expect(go.tank).toBeGreaterThan(FLARE.fill * 0.6);
    expect(fight.tank).toBe(0);
  });

  it('the bots ride them: in a race at Pilot the field is carried for a good while', () => {
    const t = buildTrack(def());
    let ride = 0;
    const w = new RaceWorld(t.def.id, surveyField('pilot', 5), 5, undefined, t, { cls: 'pilot' });
    for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
      w.step([]);
      w.events.length = 0;
      for (const r of w.state.racers) if (r?.ride) ride += RACE_STEP;
    }
    // eight racers, three laps, three flares: a second or more carried each time through one that blows
    expect(ride).toBeGreaterThan(8 * 3 * 1.2);
  }, 60_000);
});

describe('the well', () => {
  const def = (): TrackDef => ALL.find((d) => d.id === 'well')!;

  it('stands open on the inside of its bend, the hole at the bend’s centre; Mirror puts it on the other side', () => {
    const t = buildTrack(def()), m = buildTrack(mirrorDef(def()));
    expect(t.hole).not.toBeNull();
    let n = 0;
    for (let i = 0; i < t.n; i++) {
      if (!t.well[i]) continue;
      n++;
      expect(t.open[i]).toBe(t.well[i]);
      // the bend turns toward the hole (bend is plus turning right, and +1 is the right)
      if (Math.abs(t.bend[i]!) > 1 / 200) expect(Math.sign(t.bend[i]!)).toBe(t.well[i]);
      expect(Math.abs(Math.hypot(t.x[i]! - t.hole!.x, t.z[i]! - t.hole!.z) - t.hole!.r)).toBeLessThan(3);
    }
    expect(n * (t.len / t.n)).toBeGreaterThan(300);
    for (let i = 0; i < t.n; i++) expect(m.well[i]! + t.well[i]!).toBe(0);
  });

  // a ship in the well, held on a line across it by a simple helm, for a second
  const fly = (t: ReturnType<typeof buildTrack>, lat: number, v: number, thrust: number): { v: number; lat: number; sling: number; dusty: boolean; cutting: boolean } => {
    const step = t.len / t.n, w = new RaceWorld(t.def.id, [{ ship: 'g_striker', bot: false }], 1, undefined, t);
    while (w.state.phase === 'count') w.step([null]);
    let i = 0;
    while (!t.well[i] || !t.well[(i + t.n - 20) % t.n]) i++;
    const p = place(t, i, lat), r = w.state.racers[0]!;
    r.s.x = p.x; r.s.z = p.z; r.s.heading = Math.atan2(-t.tz[i]!, t.tx[i]!); r.s.vx = t.tx[i]! * v; r.s.vz = t.tz[i]! * v;
    r.i = i; r.along = i * step; r.lat = lat;
    let sling = 0;
    for (let k = 0; k < 60; k++) {
      const to = place(t, r.i + 12, lat), want = Math.atan2(-(to.z - r.s.z), to.x - r.s.x);
      let d = want - r.s.heading;
      d -= Math.PI * 2 * Math.round(d / (Math.PI * 2));
      w.step([{ turn: thrust ? Math.max(-1, Math.min(1, -d * 3.2)) : 0, thrust, drift: false, boost: false, item: false }]);
      sling = Math.max(sling, r.sling ?? 0);
    }
    const s = r.s, along = s.vx * t.tx[r.i]! + s.vz * t.tz[r.i]!;
    return { v: along, lat: r.lat, sling, dusty: r.dusty, cutting: r.cutting };
  };

  it('flings a ship flown close to its edge on faster than one in the middle; over the edge it drags a ship in', () => {
    const t = buildTrack(def());
    let side = 0;
    for (let i = 0; i < t.n && !side; i++) side = t.well[i]!;
    const hug = fly(t, side * (t.half[0]! - 3.5), 40, 1), mid = fly(t, 0, 40, 1);
    expect(hug.sling).toBeGreaterThan(WELL.sling * 0.6);
    expect(mid.sling).toBe(0);
    expect(hug.v).toBeGreaterThan(mid.v + 2);
    // a ship over the edge coasting: pulled further in, in the heavy dust (no shortcut's lighter kind)
    const lat = side * (t.half[0]! + 4), over = fly(t, lat, 20, 0);
    expect(over.dusty).toBe(true);
    expect(over.cutting).toBe(false);
    expect((over.lat - lat) * side).toBeGreaterThan(WELL.pull * 0.4);
  });

  it('the bots fly the sling: in a race at Pilot they take a good share of it, and none goes over the edge for long', () => {
    const t = buildTrack(def());
    let inside = 0, sling = 0, dust = 0;
    const w = new RaceWorld(t.def.id, surveyField('pilot', 3), 3, undefined, t, { cls: 'pilot' });
    for (let n = 0; n < 60 * 60 * 6 && w.state.phase !== 'done'; n++) {
      w.step([]);
      w.events.length = 0;
      for (const r of w.state.racers) {
        if (!r || !t.well[r.i]) continue;
        inside += RACE_STEP; sling += (r.sling ?? 0) * RACE_STEP;
        if (r.dusty) dust += RACE_STEP;
      }
    }
    expect(sling / inside).toBeGreaterThan(WELL.sling * 0.35);
    expect(dust).toBeLessThan(2);
  }, 60_000);
});

describe('the Threshold', () => {
  it('stands across its bend’s ends: the lane flies through its mouth there, well inside the stone, and hits it nowhere', () => {
    const t = buildTrack(ALL.find((d) => d.id === 'crown')!), th = t.threshold!;
    expect(th).not.toBeNull();
    const nx = t.tx[th.i0]!, nz = t.tz[th.i0]!, ri = th.r * THRESHOLD.inner, ro = th.r * THRESHOLD.outer;
    // the bend's far end lies in the ring's face too (a half circle), across the centre from the first
    expect(Math.abs((t.x[th.i1]! - th.x) * nx + (t.z[th.i1]! - th.z) * nz)).toBeLessThan(3);
    let through = 0;
    for (let i = 0; i < t.n; i++) {
      if (t.warp[i]) continue;
      const dx = t.x[i]! - th.x, dz = t.z[i]! - th.z;
      if (Math.abs(dx * nx + dz * nz) > THRESHOLD.deep / 2 + t.half[i]! + 4) continue;
      const across = Math.hypot(-dx * nz + dz * nx, t.y[i]! - t.y[th.i0]!), reach = t.half[i]! + 6;
      expect(across < ri - reach || across > ro + 20 + reach).toBe(true);
      if (across < ri) through++;
    }
    expect(through).toBeGreaterThan(0);
  });
});
