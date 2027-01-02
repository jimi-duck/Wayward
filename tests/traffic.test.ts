import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { World } from '../src/sim/world';
import type { InputFrame } from '../src/input/types';
import { endSortie, newJourney, sortieDef, autoCourse } from '../src/sim/journey';
import type { SortieResult } from '../src/sim/breakout';
import { newRun } from '../src/sim/run';
import { PATROL_FIRST, PATROL_FLAG, PATROL_LOOK, PATROL_MAX, trafficPlan } from '../src/sim/traffic';
import { places } from '../src/sim/breakout';
import { journeyAtHub } from '../src/sim/skip';

// Living traffic past the first system: haulers on routes, port traffic, and Custody patrols that look you over.

const input = (): InputFrame => ({ turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' });
/** Fly `seconds`, answering whatever the story puts up with its first choice. */
const run = (w: World, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) {
    if (w.phase === 'comms' || w.phase === 'hail') { w.answer(0); continue; }
    w.ship.invuln = 1; w.step(STEP, input());
  }
};

function base() {
  const j = newJourney(7);
  const r = newRun(1);
  r.escaped = true;
  const res: SortieResult = { ended: 'jumped', time: 180, carry: { ...j.carry, plates: 3 }, run: r, calloway: false, callowayBeaten: false, huntDelay: 0, stall: 0, captain: null, notice: {}, };
  endSortie(j, res);
  autoCourse(j);
  j.carry.flags.push('archive_woke');
  return sortieDef(j);
}
/** An ordinary system of a kind: the first system's level stripped back. */
function system(kind: 'port' | 'transit' | 'mining' | 'edge', over: object = {}, seed = 5): World {
  const d = { ...base(), first: false, audit: undefined, situation: undefined, here: [], kind, quiet: false, safe: false, calm: false, ...over } as ReturnType<typeof base>;
  if (kind === 'port') d.port = d.port ?? { name: 'Test Port', prices: { cyrite: 5, plate: 30, supplies: 9 } };
  if (kind !== 'port') d.port = null;
  const w = new World(seed, { mode: 'breakout', sortie: d, carry: { ...newJourney(7).carry, flags: ['archive_woke'] } });
  w.skipTraining();
  return w;
}

describe('traffic in an ordinary system', () => {
  it('a port is a crowd, a crossing has a few, the edge and Thren space none or few', () => {
    expect(system('port').traffic!.count).toBeGreaterThanOrEqual(5);
    expect(system('transit').traffic!.count).toBeGreaterThanOrEqual(3);
    expect(system('edge').traffic!.count).toBeLessThanOrEqual(1);
    expect(trafficPlan(system('transit', { here: ['thren'] }))).toBeNull();
  });

  it('keeps clear of the ship and every dock, and is never pursuit', () => {
    const w = system('port');
    run(w, 90);
    for (const a of w.aliens) {
      if (!a.ward) continue;
      expect(a.extra).toBe(true);
      expect(a.ward.temper).not.toBe('hostile');
    }
    expect(w.aliens.some((a) => w.committed(a))).toBe(false);
    expect(places(w.bk!).length).toBeGreaterThan(0);
  });

  it('a port has its own lines: ships coming in to berths, moored, casting off, and a harbour loop', () => {
    const w = system('port');
    const ids = (w.traffic as unknown as { routes: Array<{ id: string }> }).routes.map((r) => r.id);
    expect(ids).toEqual(expect.arrayContaining(['dock-in', 'harbour']));
    const t = w.traffic!;
    expect(t.berths.length).toBe(3);
    // ships are tied up when she arrives, and in four minutes one comes in and one leaves
    expect(t.berths.some((b) => b.by)).toBe(true);
    run(w, 240);
    expect(t.moorings).toBeGreaterThanOrEqual(1);
    expect(t.castOffs).toBeGreaterThanOrEqual(1);
  }, 60000);
});

const trade = (w: World) => w.aliens.filter((a) => w.traffic!.owns(a));

describe('how the trade flies', () => {
  it('like ships: under way from the start, at its cruise, through its corners without stopping', () => {
    const w = system('transit');
    // she sits still, far from any lane: nothing gives way, nothing clears out
    const low: number[] = [];
    for (let i = 0; i < Math.round(60 / STEP); i++) {
      w.ship.invuln = 1; w.ship.vx = w.ship.vz = 0; w.step(STEP, input());
      if (w.aliens.some((a) => w.committed(a))) break;
      for (const a of trade(w)) if (a.lane && a.lane.v > 0 && a.age > 3) low.push(Math.hypot(a.vx, a.vz) / a.lane.v);
    }
    expect(low.length).toBeGreaterThan(100);
    // nobody crawls: the slowest moment is still well over half its cruise (the old drift braked to a stop at every waypoint)
    expect(Math.min(...low)).toBeGreaterThan(0.6);
  });

  it('every hull has a name of its own and an errand', () => {
    const w = system('port');
    const hulls = trade(w);
    const names = hulls.map((a) => a.ward!.tag);
    expect(new Set(names).size).toBe(names.length);
    for (const a of hulls) { expect(a.ward!.tag).toMatch(/ · /); expect(a.ward!.errand).toBeTruthy(); }
  });

  it('freight lines run convoys, in line astern', () => {
    let convoys = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = system('transit', {}, seed);
      convoys += (w.traffic as unknown as { hulls: Array<{ lead?: unknown }> }).hulls.filter((h) => h.lead).length;
    }
    expect(convoys).toBeGreaterThan(0);
  });

  it('gives way to her: a hull she is about to hit eases off and turns away, its lights flashing', () => {
    const w = system('transit');
    const t = w.traffic!;
    const al = trade(w)[0]!;
    // put her dead ahead of it, coming straight at it
    const hx = Math.cos(al.face), hz = -Math.sin(al.face);
    w.ship.x = al.x + hx * 110; w.ship.z = al.z + hz * 110;
    w.ship.heading = al.face + Math.PI;
    let min = Infinity, flashed = false;
    for (let i = 0; i < Math.round(8 / STEP); i++) {
      w.ship.invuln = 1;
      w.ship.vx = -hx * 12; w.ship.vz = -hz * 12;
      w.step(STEP, input());
      if (!w.aliens.includes(al)) break;
      min = Math.min(min, Math.hypot(al.x - w.ship.x, al.z - w.ship.z));
      flashed ||= (al.signal ?? 0) > 0;
    }
    expect(t.yields).toBeGreaterThanOrEqual(1);
    expect(flashed).toBe(true);
    expect(min).toBeGreaterThan(al.r + 2);
  });

  it('clears out of a fight close by, and says so', () => {
    const w = system('transit');
    const al = trade(w)[0]!;
    // she is close enough that the fight is in her sky (out of it, the hull would be culled)
    w.ship.x = al.x - Math.sin(al.face) * 150; w.ship.z = al.z - Math.cos(al.face) * 150; w.ship.vx = w.ship.vz = 0;
    const raider = w.spawnHostile('scout', { x: al.x + 60, y: 0, z: al.z }, null);
    let cleared = false;
    for (let i = 0; i < 60 && !cleared; i++) {
      raider.x = al.x + 60; raider.z = al.z; raider.mode = 'run'; raider.fleeing = false;
      w.ship.invuln = 1; w.step(STEP, input());
      cleared = al.ward?.errand === 'Clearing the area';
    }
    expect(cleared).toBe(true);
  });
});

describe('the first ship out through a gate she has opened', () => {
  // (back in the system after a wreck, with the gate open behind her, it thanked her all over again: 2 January 2027)
  it('says so as the gate opens, and not again when she comes back', () => {
    const heard = (open: boolean): boolean => {
      const j = journeyAtHub(7, undefined, 'belt');
      j.status = 'sortie';
      const def = { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, thren: 0, calloway: Infinity };
      const needs = def.hub!.needs.map((n) => n.flags[0]!), last = needs.pop()!;
      j.carry.flags.push(...needs, ...(open ? [last] : []));
      const w = new World(11, { mode: 'breakout', sortie: def, carry: j.carry });
      const at = w.bk!.lane;
      let said = false;
      for (let i = 0; i < 70 / STEP && !said; i++) {
        const card = w.comms ?? w.call;
        if (card) { w.answer(card.choices.find((x) => x.ok)!.id); continue; }
        if (w.runTime > 6) w.flags.add(last);
        w.ship.x = at.x * 0.5; w.ship.z = at.z * 0.5 + 300; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
        w.events.length = 0;
        w.step(STEP, input());
        said = w.events.some((e) => e.type === 'ping' && e.id === 'traffic_first_through');
      }
      return said;
    };
    expect([heard(false), heard(true)]).toEqual([true, false]);
  });
});

describe('patrols', () => {
  it('look a clean ship over once, then leave, and are not hostile', () => {
    const w = system('transit');
    w.bk!.heat = 0;
    run(w, PATROL_FIRST[1] + 60);
    const t = w.traffic!;
    expect(t.patrolCalls).toBe(1);
    run(w, PATROL_LOOK + 40);
    // the patrol looked and left: none of its hulls ever fired, and the dock's guards were not called
    const crews = (t as unknown as { crews: Array<{ ward?: unknown; fleeing?: boolean }> }).crews;
    expect(crews.every((a) => a.fleeing && !a.ward)).toBe(true);
    expect(t.responders).toBe(0);
    expect(w.alive).toBe(true);
  });

  it('turn on a flagged ship', () => {
    const w = system('transit');
    run(w, PATROL_FIRST[1] + 25);
    w.bk!.heat = PATROL_FLAG + 0.2;
    run(w, 40);
    expect(w.traffic!.patrolCalls).toBeGreaterThanOrEqual(1);
    expect(w.aliens.some((a) => w.committed(a)) || w.traffic!.responders > 0).toBe(true);
  });

  it('call at most PATROL_MAX times, and not at all in a safe system', () => {
    const w = system('transit');
    w.bk!.heat = 0;
    run(w, 1200);
    expect(w.traffic!.patrolCalls).toBeLessThanOrEqual(PATROL_MAX);
    const safe = system('transit', { safe: true });
    run(safe, 300);
    expect(safe.traffic!.patrolCalls).toBe(0);
  }, 60000);
});
