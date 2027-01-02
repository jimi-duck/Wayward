import { describe, expect, it } from 'vitest';
import type { DuelShipId } from '../src/content/duel';
import { BRAKE, DRIFT, HELM, ICE, RACE, RACE_SHIPS, RAIL, TO_NINETY } from '../src/content/race';
import { drive, helmTo, stage, type Drive, type RaceControls } from '../src/sim/race/drive';
import { hit } from '../src/sim/race/items';
import { assist } from '../src/sim/race/assist';
import { padRace, stickTurn } from '../src/race/pad';
import { newShip } from '../src/sim/ship';
import { RaceWorld, RACE_STEP, type Entry } from '../src/sim/race/world';

// The feel numbers (docs/RACE.md "Handling"): measured the way the feel bench measures them, held here so a change to
// the drive shows up as a failed number rather than a race that feels off.

const dt = RACE_STEP;
const go = (over: Partial<RaceControls> = {}): RaceControls => ({ turn: 0, thrust: 1, drift: false, boost: false, item: false, ...over });

function fresh(): Drive {
  return { s: newShip(), tank: 0, boosting: false, push: 0, pushK: 1, drift: 0, charge: 0, hop: 0, spin: 0, safe: 0, stall: 0, slow: 0, murk: 0, dusty: false, cutting: false };
}

/** Seconds from a standstill to nine tenths of top speed, throttle open, on a straight. */
function toNinety(id: DuelShipId): number {
  const st = RACE_SHIPS[id], d = fresh();
  for (let k = 1; k < 60 * 10; k++) {
    drive(d, go(), st, dt);
    if (Math.hypot(d.s.vx, d.s.vz) >= st.top * 0.9) return k * dt;
  }
  return Infinity;
}

describe('race feel', () => {
  it('a light ship is off the line in about 2.5 s, a medium one 3 and a heavy one 3.5', () => {
    for (const id of Object.keys(RACE_SHIPS) as DuelShipId[]) {
      const want = TO_NINETY[RACE_SHIPS[id].build];
      expect(Math.abs(toNinety(id) - want), id).toBeLessThan(0.1);
    }
  });

  it('ice lets a ship slide wide where it would grip, and a drift on it charges faster', () => {
    const st = RACE_SHIPS.c_patrol;
    // full throttle, then full helm for a second: how far the ship's path swings off its nose
    const slip = (icy: boolean): number => {
      const d = { ...fresh(), icy };
      for (let k = 0; k < 60 * 4; k++) drive(d, go(), st, dt);
      let worst = 0;
      for (let k = 0; k < 60; k++) {
        drive(d, go({ turn: 1 }), st, dt);
        const hx = Math.cos(d.s.heading), hz = -Math.sin(d.s.heading), v = Math.hypot(d.s.vx, d.s.vz) || 1;
        worst = Math.max(worst, Math.acos(Math.max(-1, Math.min(1, (d.s.vx * hx + d.s.vz * hz) / v))));
      }
      return worst;
    };
    expect(slip(true)).toBeGreaterThan(slip(false) * 1.5);
    const charged = (icy: boolean): number => {
      const d = { ...fresh(), icy };
      for (let k = 0; k < 60 * 4; k++) drive(d, go(), st, dt);
      for (let k = 0; k < 10; k++) drive(d, go({ turn: 1 }), st, dt);
      for (let k = 0; k < 30; k++) drive(d, go({ turn: 0, drift: true }), st, dt);
      return d.charge;
    };
    expect(charged(true) / charged(false)).toBeCloseTo(ICE.charge, 1);
  });

  it('a key turns the ship the next step, reaches full helm in 0.12 s, springs back twice as fast and counter-steers at once', () => {
    let h = helmTo(0, 1, dt);
    expect(h).toBeGreaterThan(0);
    let k = 1;
    while (h < 1) { h = helmTo(h, 1, dt); k++; }
    expect(Math.abs(k * dt - HELM.rise)).toBeLessThanOrEqual(dt + 1e-9);
    let back = 0;
    while (h > 0) { h = helmTo(h, 0, dt); back++; }
    expect(Math.abs(back * dt - HELM.fall)).toBeLessThanOrEqual(dt + 1e-9);
    expect(HELM.fall * 2).toBeCloseTo(HELM.rise, 5);
    expect(helmTo(0.8, -1, dt)).toBeLessThan(0);
  });

  it('a drift hops in and reaches its stages at 0.7, 1.5 and 2.5 s held neutral, each boost longer than the last', () => {
    const st = RACE_SHIPS.c_patrol, d = fresh();
    for (let k = 0; k < 60 * 4; k++) drive(d, go(), st, dt);
    // turn in, press drift: the hop
    for (let k = 0; k < 10; k++) drive(d, go({ turn: 1 }), st, dt);
    drive(d, go({ turn: 1, drift: true }), st, dt);
    expect(d.drift).toBe(1);
    expect(d.hop).toBeGreaterThan(0);
    const at: number[] = [];
    // held neutral: the stick at the middle of the drift's range (helm 0)
    for (let k = 1; k < 60 * 3 && at.length < 3; k++) {
      drive(d, go({ turn: 0, drift: true }), st, dt);
      if (stage(d.charge) > at.length) at.push((k + 1) * dt);
    }
    expect(at[0]).toBeCloseTo(DRIFT.stages[0], 1);
    expect(at[1]).toBeCloseTo(DRIFT.stages[1], 1);
    expect(at[2]).toBeCloseTo(DRIFT.stages[2], 1);
    expect(DRIFT.stages).toEqual([0.7, 1.5, 2.5]);
    expect(DRIFT.boosts.map((b) => b.t)).toEqual([0.5, 0.9, 1.4]);
    // let go at the third stage: the longest boost
    drive(d, go(), st, dt);
    expect(d.drift).toBe(0);
    expect(d.push).toBeCloseTo(DRIFT.boosts[2]!.t, 1);
  });

  it('the brake bites from top speed, in a turn too (a carve used to hold the ship at its cap)', () => {
    for (const turn of [0, 0.35, 1]) {
      const st = RACE_SHIPS.g_striker, d = fresh();
      for (let k = 0; k < 60 * 8; k++) drive(d, go(), st, dt);
      for (let k = 0; k < 30; k++) drive(d, go({ turn }), st, dt);
      const v0 = Math.hypot(d.s.vx, d.s.vz);
      for (let k = 0; k < 30; k++) drive(d, go({ turn, thrust: 0 }), st, dt);
      // half a second of brake takes over half the speed away, whatever the helm (about two thirds straight on)
      expect(Math.hypot(d.s.vx, d.s.vz) / v0, `turn ${turn}`).toBeLessThan(turn === 0 ? Math.exp(-BRAKE * 0.5) + 0.02 : 0.5);
    }
  });

  it('a hit spins a ship out for 0.7 s, then nothing lands for a second', () => {
    const entries: Entry[] = [{ ship: 'c_patrol', bot: true }, { ship: 'g_hunter', bot: true }];
    const w = new RaceWorld('kellern', entries, 3);
    for (let k = 0; k < 60 * 6; k++) { w.step([]); w.events.length = 0; }
    const r = w.state.racers[0]!;
    hit(w, 0, 1, 'mine', r.s.x, r.s.z);
    expect(r.spin).toBe(RACE.spin);
    expect(RACE.spin).toBe(0.7);
    let k = 0;
    while (r.spin > 0) { w.step([]); w.events.length = 0; k++; }
    expect(k * dt).toBeCloseTo(0.7, 1);
    // a second mine at once does nothing
    hit(w, 0, 1, 'mine', r.s.x, r.s.z);
    expect(r.spin).toBe(0);
    for (let j = 0; j < 60 * RACE.safe + 2; j++) { w.step([]); w.events.length = 0; }
    hit(w, 0, 1, 'mine', r.s.x, r.s.z);
    expect(r.spin).toBeGreaterThan(0);
  });
});

describe('race rails', () => {
  /** A pilot's ship on Kellern Ring's start straight, flying at `deg` degrees toward the right-hand rail at full speed. */
  function brush(deg: number): { w: RaceWorld; before: number; after: number; rails: number } {
    const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }], 5);
    while (w.state.phase === 'count') w.step([null]);
    const r = w.state.racers[0]!, t = w.track, i = (r.i + 20) % t.n;
    const tx = t.tx[i]!, tz = t.tz[i]!, rx = -tz, rz = tx, edge = t.half[i]! - 1.5;
    // just inside the rail, heading out at the angle, at top speed
    r.s.x = t.x[i]! + rx * (edge - 0.2); r.s.z = t.z[i]! + rz * (edge - 0.2);
    const a = deg * Math.PI / 180, vx = tx * Math.cos(a) + rx * Math.sin(a), vz = tz * Math.cos(a) + rz * Math.sin(a);
    r.s.heading = Math.atan2(-vz, vx);
    r.s.vx = vx * 41.5; r.s.vz = vz * 41.5;
    r.i = i;
    const along = (): number => r.s.vx * t.tx[r.i]! + r.s.vz * t.tz[r.i]!;
    // the speed along the lane the step before the touch, and the step it lands
    let before = along(), after = before, rails = 0;
    for (let k = 0; k < 30; k++) {
      const was = along();
      w.step([go({ turn: 0 })]);
      const n = w.events.filter((e) => e.type === 'rail').length;
      if (n && !rails) { before = was; after = along(); }
      rails += n;
      w.events.length = 0;
    }
    return { w, before, after, rails };
  }

  it('a graze costs about a tenth of the speed, a steep hit about a quarter, and the ship stays in the lane', () => {
    const graze = brush(4), steep = brush(40);
    const lost = (b: { before: number; after: number }): number => 1 - b.after / b.before;
    // the step itself turns the slide into speed a little (the carve): allow a few per cent
    expect(lost(graze)).toBeGreaterThan(RAIL.loss[0] - 0.04);
    expect(lost(graze)).toBeLessThan(RAIL.loss[0] + 0.04);
    expect(lost(steep)).toBeGreaterThan(RAIL.loss[1] - 0.04);
    expect(lost(steep)).toBeLessThan(RAIL.loss[1] + 0.04);
    for (const b of [graze, steep]) {
      const r = b.w.state.racers[0]!;
      expect(Math.abs(r.lat)).toBeLessThanOrEqual(b.w.track.half[r.i]!);
      expect(r.dusty).toBe(false);
      // one touch, one cost: a scrape doesn't drain the ship step after step
      expect(b.rails).toBe(1);
    }
  });

  it('six bots race three laps on every track without leaving the lane (but through a shortcut)', () => {
    for (const id of ['kellern', 'belt', 'gates', 'sentinel'] as const) {
      const entries: Entry[] = (['c_patrol', 'g_interceptor', 'o_shade', 't_weaver', 'c_cruiser', 'g_hunter'] as const).map((ship) => ({ ship, bot: true }));
      const w = new RaceWorld(id, entries, 11);
      let off = 0, tows = 0;
      for (let k = 0; k < 60 * 300 && w.state.phase !== 'done'; k++) {
        w.step([]);
        for (const r of w.state.racers) if (r?.dusty && !r.cutting) off++;
        tows += w.events.filter((e) => e.type === 'tow').length;
        w.events.length = 0;
      }
      expect(w.state.phase, id).toBe('done');
      expect(tows, id).toBe(0);
      expect(off, id).toBe(0);
    }
  }, 30_000);
});

describe('race pad and steering help', () => {
  it('the stick has a small dead zone and a curve; the buttons map as the controls card says', () => {
    expect(stickTurn(0.1)).toBe(0);
    expect(stickTurn(-0.12)).toBe(0);
    expect(stickTurn(1)).toBe(1);
    expect(stickTurn(-1)).toBe(-1);
    const half = stickTurn(0.56);
    expect(half).toBeGreaterThan(0.2);
    expect(half).toBeLessThan(0.5);
    expect(stickTurn(-0.56)).toBeCloseTo(-half, 9);
    const b = (on: number[], rt = 0, lt = 0) => Array.from({ length: 17 }, (_, i) => ({ pressed: on.includes(i), value: i === 7 ? rt : i === 6 ? lt : on.includes(i) ? 1 : 0 }));
    // as the plan's controls table: RB drift, LB boost, X item, Y look behind, B or LT brake, A or RT accelerate
    expect(padRace([0.8, 0], b([5]))).toMatchObject({ drift: true, boost: false, item: false, brake: false, behind: false });
    expect(padRace([0, 0], b([4])).boost).toBe(true);
    expect(padRace([0, 0], b([2])).item).toBe(true);
    expect(padRace([0, 0], b([3])).behind).toBe(true);
    expect(padRace([0, 0], b([1])).brake).toBe(true);
    expect(padRace([0, 0], b([], 0, 0.8)).brake).toBe(true);
    expect(padRace([0, 0], b([], 0.9)).accel).toBeCloseTo(0.9);
    expect(padRace([0, 0], b([0])).accel).toBe(1);
  });

  it('hands off with steering help, a ship gets round Kellern Ring off the rails', () => {
    const w = new RaceWorld('kellern', [{ ship: 'c_cruiser', bot: false }], 7);
    let rails = 0;
    for (let k = 0; k < 60 * 120 && w.state.racers[0]!.lap < 2; k++) {
      const r = w.state.racers[0]!;
      w.step([w.state.phase === 'race' ? assist(w.track, r, go()) : go()]);
      rails += w.events.filter((e) => e.type === 'rail').length;
      w.events.length = 0;
    }
    expect(w.state.racers[0]!.lap).toBe(2);
    expect(rails).toBeLessThanOrEqual(2);
  });

  it("the pilot's own steer wins, except a push into a rail it is already on", () => {
    const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }], 7);
    while (w.state.phase === 'count') w.step([null]);
    const r = w.state.racers[0]!;
    expect(assist(w.track, r, go({ turn: -0.6 })).turn).toBe(-0.6);
    r.lat = w.track.half[r.i]! * 0.95;
    expect(assist(w.track, r, go({ turn: 1 })).turn).toBe(0.5);
    expect(assist(w.track, r, go({ turn: -1 })).turn).toBe(-1);
  });
});

describe('race rails and drifts', () => {
  it('a drift pressed along a rail builds no charge', () => {
    const w = new RaceWorld('kellern', [{ ship: 'c_patrol', bot: false }], 5);
    while (w.state.phase === 'count') w.step([null]);
    for (let k = 0; k < 60 * 3; k++) w.step([go()]);
    // turn in toward the left rail on the start straight and hold a drift there
    let touched = false;
    for (let k = 0; k < 60 * 3; k++) {
      w.step([go({ turn: -1, drift: true })]);
      touched ||= w.events.some((e) => e.type === 'rail');
      w.events.length = 0;
    }
    const r = w.state.racers[0]!;
    expect(touched).toBe(true);
    expect(r.drift).not.toBe(0);
    expect(stage(r.charge)).toBe(0);
  });
});
