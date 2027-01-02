import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { GIFT_MAX, GIFTED, guideStep, PATCH_SEEN, startHere, TAUGHT, fillCost, starterPick } from '../src/sim/firstdock';
import { quickPicks } from '../src/sim/bay';
import type { GameEvent } from '../src/sim/events';

// The first dock teaches the stores and the bay (owner, 12 December 2026): supplies, a first upgrade, then out, which at Halden is a word
// with Adam Brook (1 January 2027: she patches up first, and they talk on the way); nothing locked, once a journey, and she can always
// afford the step (Sam sends the difference).

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function halden(cyrite?: number, flags: string[] = []): World {
  const j = journeyAtHub(7, undefined, 'halden');
  j.status = 'sortie';
  if (cyrite !== undefined) j.carry.cyrite = cyrite;
  j.carry.flags.push(...flags);
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

function dock(w: World): void {
  const p = w.bk!.port!;
  w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
  for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  expect(w.phase).toBe('dock');
}
/** Out of the dock: whoever waits has their word, and that casts her off. */
function leave(w: World): void {
  const b = w.berthDue();
  if (b) w.berthSeen(b.id); else w.undock();
  expect(w.phase).toBe('play');
}

describe('the first dock', () => {
  it('walks supplies, then the refit, then cast off', () => {
    const w = halden(0);
    w.supplies = 2;
    dock(w);
    expect(w.firstDock).not.toBeNull();
    expect(guideStep(w)).toBe('supplies');
    while (w.buy('supplies'));
    expect(w.supplies).toBe(w.supplyMax);
    expect(guideStep(w)).toBe('refit');
    const start = startHere(w)!;
    expect(start).toBeTruthy();
    expect(quickPicks(w.bayCtx()).map((n) => n.id)).toContain(start);
    expect(w.openBay()).toBe(true);
    expect(w.install(start)).toBeNull();
    expect(startHere(w)).toBeNull();
    w.phase = 'dock';
    expect(guideStep(w)).toBe('launch');
    expect(w.berthDue()?.cast[0]).toBe('Adam Brook');
    leave(w);
    expect(w.flags.has(TAUGHT)).toBe(true);
    expect(w.flags.has('restocked_halden')).toBe(true);
    expect(guideStep(w)).toBeNull();
  });

  it('tops her up to a full fill and the Start here part, and only once', () => {
    const w = halden(0);
    w.supplies = 2;
    // what the step will cost, worked out before she docks (the dock mends the hull, which is free)
    const p = w.bk!.port!;
    w.ship.x = p.x; w.ship.z = p.z; w.ship.vx = w.ship.vz = 0;
    for (let i = 0; i < 3 / STEP && w.phase !== 'dock'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    const g = w.firstDock!;
    expect(g.gift).toBeGreaterThan(0);
    expect(g.gift).toBeLessThanOrEqual(GIFT_MAX);
    expect(w.flags.has(GIFTED)).toBe(true);
    // after the fill, the Start here part is still affordable
    while (w.buy('supplies'));
    expect(w.cyrite).toBeGreaterThanOrEqual(starterPick(w)!.cost);
    expect(fillCost(w)).toBe(0);
  });

  it('sends nothing to a ship that can already pay', () => {
    const w = halden(5000);
    dock(w);
    expect(w.firstDock!.gift).toBe(0);
    expect(w.flags.has(GIFTED)).toBe(true);
  });

  it('locks nothing: cast off at once and the lesson is over', () => {
    const w = halden(0);
    w.supplies = 2;
    dock(w);
    expect(w.canBuy('supplies')).toBe(true);
    expect(w.openBay()).toBe(true);
    // opening the bay skips the supplies step
    w.phase = 'dock';
    expect(guideStep(w)).toBe('refit');
    leave(w);
    expect(w.flags.has(TAUGHT)).toBe(true);
    // a second dock is a plain dock
    w.ship.x = 0; w.ship.z = 0;
    for (let i = 0; i < 1 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    dock(w);
    expect(w.firstDock).toBeNull();
    expect(guideStep(w)).toBeNull();
  });

  it('never guides a journey that has been taught, or one still before Sam’s code', () => {
    const taught = halden(0, [TAUGHT]);
    dock(taught);
    expect(taught.firstDock).toBeNull();
    const early = halden(0);
    early.flags.delete('ship_stolen');
    dock(early);
    expect(early.firstDock).toBeNull();
  });

  it('keeps the dock step on the objective until she casts off', () => {
    const w = halden();
    dock(w);
    expect(w.gateWhy).toBe('meet Adam Brook at the fuel dock first');
    leave(w);
    w.ship.x = 0; w.ship.z = 0;
    for (let i = 0; i < 1 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    // (the hospice's crate is what Adam Brook asked of her: content/favours.ts)
    expect(w.gateWhy).toBe('take the hospice its medicine first');
  });

  it('tells the first patch where the plate came from, once', () => {
    const w = halden(0);
    w.supplies = 12;
    w.plates = Math.max(0, w.stats.maxPlates - 2);
    const firsts: boolean[] = [];
    for (let i = 0; i < 60 / STEP && firsts.length < 2; i++) {
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events as GameEvent[]) if (e.type === 'patched') firsts.push(e.first);
      w.events.length = 0;
    }
    expect(firsts).toEqual([true, false]);
    expect(w.flags.has(PATCH_SEEN)).toBe(true);
  });
});
