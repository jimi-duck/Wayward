import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { newRun } from '../src/sim/run';
import { endSortie, newJourney, sortieDef, type Journey } from '../src/sim/journey';
import { HUB_PLAN, SECTOR_LANE } from '../src/content/expanse';
import { HUB_REACH, RAID_FIRST_AT, RAID_MAX, expanseThreat, hubNames, raidBudget, raidGap, raidHulls, sectorName, startExpanse } from '../src/sim/expanse';
import { Rng } from '../src/sim/rng';
import { World } from '../src/sim/world';
import { migrate } from '../src/meta/save';

// The Expanse: free flight after the story. Wide sectors with three hubs, raids that come and go,
// a gate on to the next sector, and a wreck that is never the end.

const NO_INPUT = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function through(seed = 7): Journey {
  const j = newJourney(seed, false, 'road');
  j.status = 'over'; j.end = 'through'; j.ending = 'unite';
  startExpanse(j);
  return j;
}

function worldOf(j: Journey, seed = 3): World {
  return new World(seed, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
}

describe('the Expanse', () => {
  it('flies on from the ending: the journey is live again, in sector one', () => {
    const j = through();
    expect(j.status).toBe('sortie');
    expect(j.end).toBeNull();
    expect(j.expanse).toEqual({ sector: 1, raids: 0, wrecks: 0, hubs: [] });
  });

  it('is a wide sector with three hubs, the nearest the port, and no story, checkpoint or pursuit of its own', () => {
    const j = through();
    const d = sortieDef(j);
    expect(d.lane).toBe(SECTOR_LANE);
    expect(d.expanse!.hubs).toHaveLength(HUB_PLAN.length);
    expect(new Set(d.expanse!.hubs.map((h) => h.name)).size).toBe(3);
    expect(d.quiet).toBe(true);
    expect(d.blockade).toBe(false);
    const w = worldOf(j);
    expect(w.bk!.hubs).toHaveLength(3);
    expect(w.bk!.port).toBe(w.bk!.hubs![0]);
    // the hubs are far apart and off the line
    const [a, b, c] = w.bk!.hubs!;
    expect(Math.hypot(a!.x - b!.x, a!.z - b!.z)).toBeGreaterThan(1500);
    expect(Math.hypot(b!.x - c!.x, b!.z - c!.z)).toBeGreaterThan(1500);
    // the same seed deals the same hubs; the next sector deals others
    expect(hubNames(7, 1)).toEqual(hubNames(7, 1));
    expect(hubNames(7, 2)).not.toEqual(hubNames(7, 1));
    expect(expanseThreat(5)).toBeGreaterThan(expanseThreat(1));
    expect(sectorName(1)).not.toBe(sectorName(2));
  });

  it('sends the first raid after a while, and the world fills with hulls', () => {
    const j = through();
    const w = worldOf(j);
    let said = false;
    for (let i = 0; i < Math.round((RAID_FIRST_AT + 20) / STEP); i++) {
      w.ship.invuln = 99;
      w.step(STEP, NO_INPUT);
      if (w.events.some((e) => e.type === 'storyNotice' && e.headline === 'Raiders inbound')) said = true;
      w.events.length = 0;
    }
    expect(said).toBe(true);
    expect(w.raids!.n).toBe(1);
    expect(w.aliens.filter((a) => !a.ward).length).toBeGreaterThan(0);
  }, 60000);

  it('holds the raids off at a hub, and the nearest hub becomes the port as she crosses the sector', () => {
    const j = through();
    const w = worldOf(j);
    const hubs = w.bk!.hubs!;
    // far across the sector, at the third hub: it is the port now
    w.ship.x = hubs[2]!.x + HUB_REACH * 0.9; w.ship.z = hubs[2]!.z;
    for (let i = 0; i < 20; i++) { w.ship.invuln = 99; w.bk!.castOff = true; w.step(STEP, NO_INPUT); }
    expect(w.bk!.port).toBe(hubs[2]);
    // two minutes inside its reach and no raid is sent
    for (let i = 0; i < Math.round(120 / STEP); i++) { w.ship.invuln = 99; w.bk!.castOff = true; w.step(STEP, NO_INPUT); w.events.length = 0; }
    expect(w.raids!.n).toBe(0);
    expect(w.raids!.found.has(hubs[2]!.name)).toBe(false);
    // dead on the ring: found
    w.ship.x = hubs[2]!.x; w.ship.z = hubs[2]!.z;
    for (let i = 0; i < 5; i++) { w.ship.invuln = 99; w.bk!.castOff = true; w.step(STEP, NO_INPUT); }
    expect(w.raids!.found.has(hubs[2]!.name)).toBe(true);
    // a hub she has not found shows on the scope only when near
    expect(w.seenPlaces().filter((p) => p.kind === 'port').map((p) => p.name)).toContain(hubs[2]!.name);
    expect(w.seenPlaces().filter((p) => p.kind === 'port').map((p) => p.name)).not.toContain(hubs[1]!.name);
  }, 60000);

  it('clamps her at a hub that is not the first: she docks there', () => {
    const j = through();
    const w = worldOf(j);
    const h = w.bk!.hubs![1]!;
    w.ship.x = h.x; w.ship.z = h.z;
    for (let i = 0; i < Math.round(8 / STEP) && w.phase === 'play'; i++) { w.ship.invuln = 99; w.step(STEP, NO_INPUT); }
    expect(w.phase).toBe('dock');
    expect(w.bk!.port).toBe(h);
  });

  it('grows its raids with the sector and the count, within the cap, from hulls the sector knows', () => {
    expect(raidBudget(3, 6)).toBeGreaterThan(raidBudget(1, 0));
    expect(raidGap(1, 0)).toBeGreaterThan(raidGap(9, 20));
    const rng = new Rng(5);
    for (let k = 0; k < 40; k++) {
      const h1 = raidHulls(1, k, rng);
      expect(h1.length).toBeLessThanOrEqual(RAID_MAX);
      expect(h1.every((v) => v === 'scout' || v === 'raptor')).toBe(true);
    }
    const late = new Set<string>();
    for (let k = 0; k < 80; k++) for (const v of raidHulls(7, k, rng)) late.add(v);
    expect(late.has('enforcer') || late.has('interdictor')).toBe(true);
  });

  it('goes on through the gate to the next sector, never ending the journey', () => {
    const j = through();
    const r = newRun(1); r.escaped = true;
    const out = endSortie(j, { ended: 'jumped', time: 300, carry: { ...j.carry, cyrite: 12 }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {}, expanse: { raids: 3, hubs: ['A'] } });
    expect(out.kind).toBe('jumped');
    expect(j.expanse).toMatchObject({ sector: 2, raids: 3, hubs: ['A'] });
    expect(j.status).toBe('sortie');
    expect(sortieDef(j).expanse!.sector).toBe(2);
    expect(sortieDef(j).name).toBe(sectorName(2));
  });

  it('tows her back after a wreck at half the Cyrite: the Expanse has no end, even in hardcore', () => {
    const j = through();
    j.hardcore = true;
    const r = newRun(1);
    const out = endSortie(j, { ended: 'destroyed', time: 100, carry: { ...j.carry, cyrite: 40, supplies: 10 }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {} });
    expect(out.kind).toBe('adrift');
    expect(j.status).toBe('sortie');
    expect(j.expanse!.wrecks).toBe(1);
    expect(j.expanse!.sector).toBe(1);
    expect(j.carry.cyrite).toBe(20);
  });

  it('survives a save and a load', () => {
    const j = through();
    j.expanse!.sector = 3; j.expanse!.hubs = ['Kestrel Rest'];
    const back = migrate(JSON.parse(JSON.stringify(j)));
    expect(back?.expanse).toEqual(j.expanse);
    expect(back?.status).toBe('sortie');
  });
});
