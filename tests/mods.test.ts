import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { stockLevels } from '../src/sim/bay';
import { computeStats } from '../src/sim/build';
import { spawnAlien } from '../src/sim/enemies';
import { BLOWOUT, DECOY, KILL_MEND, LAST_DITCH } from '../src/sim/tuning';
import { World } from '../src/sim/world';

// The upgrades rework, step 4: the mods that change how she flies and fights.

const idle: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };
const fit = (w: World, extra: Record<string, number>) => {
  w.levels = { ...stockLevels(), ...extra };
  (w as unknown as { refreshStats(): void }).refreshStats();
};
function quiet(seed = 3): World {
  const w = new World(seed);
  w.field.rocks = []; w.field.bulwarks = []; w.field.step = () => {};
  w.pace.until = 1e9;
  return w;
}
type Private = { hitShip(s: string): void; killAlien(a: unknown, s: string): void; jamShots(from: number): void };
const inner = (w: World) => w as unknown as Private;

describe('the new mods', () => {
  it('are off on a stock ship and each switches on its own rule', () => {
    const s = computeStats(stockLevels());
    expect([s.blowout, s.lastDitch]).toEqual([false, false]);
    expect([s.killMend, s.jam, s.rollDecoy]).toEqual([0, 0, 0]);
    expect(computeStats({ ...stockLevels(), mk_hull: 2, hl_blowout: 1 }).blowout).toBe(true);
    expect(computeStats({ ...stockLevels(), mk_hull: 4, hl_salvage: 1 }).killMend).toBe(KILL_MEND);
    expect(computeStats({ ...stockLevels(), mk_rig: 2, rg_scrambler: 1 }).jam).toBeGreaterThan(0);
    expect(computeStats({ ...stockLevels(), mk_rig: 4, rg_decoy: 1 }).rollDecoy).toBe(DECOY.life);
    expect(computeStats({ ...stockLevels(), mk_guns: 4, gn_ditch: 1 }).lastDitch).toBe(true);
  });

  it('blowout panels throw back and blind the hulls close by when a plate goes', () => {
    const w = quiet();
    fit(w, { mk_hull: 2, hl_blowout: 1 });
    const al = spawnAlien('lancer', w.ship, 0, w.rng, { x: 0, y: 0, z: -8 });
    al.hp = 999; al.maxHp = 999; al.vx = 0; al.vz = 0; al.nextShot = 0;
    w.aliens.push(al);
    w.shields = 0;
    inner(w).hitShip('test');
    expect(al.vz).toBeLessThan(-BLOWOUT.push * 0.9);
    expect(al.nextShot).toBeGreaterThanOrEqual(w.runTime + BLOWOUT.blind - 0.01);
    expect(al.hp).toBeLessThan(999);
  });

  it('the salvage frame mends a plate every so many kills', () => {
    const w = quiet();
    fit(w, { mk_hull: 4, hl_salvage: 1 });
    w.plates = 1;
    for (let i = 0; i < KILL_MEND; i++) {
      const al = spawnAlien('scout', w.ship, 0, w.rng, { x: 0, y: 0, z: -60 });
      w.aliens.push(al);
      expect(w.plates).toBe(1);
      inner(w).killAlien(al, 'laser');
    }
    expect(w.plates).toBe(2);
  });

  it('last ditch hits harder only on the last plate', () => {
    const w = quiet();
    fit(w, { mk_guns: 4, gn_ditch: 1 });
    const full = w.dmgMult;
    w.plates = 1;
    expect(w.dmgMult).toBeCloseTo(full * LAST_DITCH.damage);
  });

  it('the scrambler throws what a hull fires off its line and stops it seeking', () => {
    const w = quiet();
    fit(w, { mk_rig: 2, rg_scrambler: 1 });
    const shots = () => Array.from({ length: 12 }, (_, i) => ({ id: i, x: 0, y: 0, z: -20, vx: 0, vy: 0, vz: 30, life: 3, r: 0.45, faction: 'gutter', hp: 0, seek: 2, split: 0, from: 'x' }));
    w.shots.push(...(shots() as never[]));
    inner(w).jamShots(0);
    expect(w.shots.every((s) => s.seek === 0)).toBe(true);
    expect(w.shots.some((s) => Math.abs(s.vx) > 1)).toBe(true);
    // the speed is kept: only the line changes
    for (const s of w.shots) expect(Math.hypot(s.vx, s.vz)).toBeCloseTo(30);
  });

  it('a roll leaves a decoy where it began, for a few seconds', () => {
    const w = quiet();
    fit(w, { mk_rig: 4, rg_decoy: 1 });
    w.ship.x = 5; w.ship.z = 7;
    w.ship.invuln = 1;
    w.step(STEP, { ...idle, roll: true });
    expect(w.decoy).toBeTruthy();
    expect(w.decoy!.x).toBeCloseTo(5, 0);
    for (let i = 0; i < 60 * (DECOY.life + 0.5); i++) w.step(STEP, idle);
    expect(w.decoy).toBeNull();
  });

  it('names a mod with one notice the first time it works, and never again', () => {
    const w = quiet();
    fit(w, { mk_hull: 4, hl_salvage: 1 });
    w.plates = 1;
    const told = () => w.events.filter((e) => e.type === 'storyNotice' && e.headline === 'Salvage frame').length;
    let n = 0;
    for (let i = 0; i < KILL_MEND * 2; i++) {
      const al = spawnAlien('scout', w.ship, 0, w.rng, { x: 0, y: 0, z: -60 });
      w.aliens.push(al);
      w.events.length = 0;
      inner(w).killAlien(al, 'laser');
      n += told();
    }
    expect(w.plates).toBe(3);
    expect(n).toBe(1);
    expect(w.flags.has('mod_used:hl_salvage')).toBe(true);
  });
});
