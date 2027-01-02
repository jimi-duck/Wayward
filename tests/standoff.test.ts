import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { CARD_BY_ID } from '../src/sim/comms';
import { goalOf } from '../src/sim/goal';
import { sortieDef } from '../src/sim/journey';
import { courseTitle } from '../src/sim/objective';
import { relayOf } from '../src/sim/breakout';
import { scriptKey } from '../src/sim/road';
import { journeyAtHub } from '../src/sim/skip';
import { ABOARD, HAIL_AT, PATIENCE, PATROL_BACK, PATROL_N } from '../src/sim/standoff';
import { World } from '../src/sim/world';

// The Scrapgate's patrol (sim/standoff.ts, the calmer story, 1 January 2027): three patrol ships tell her to cut her engines, and she
// answers with the ship. Stop and they come aboard, keep going and they chase, shoot and it is a fight. There is no card: it was one, with
// two answers that were both a fight.

const NO: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };

/** The Scrapgate as she flies in, with nobody else after her. */
function scrapgate(flags: string[] = [], cyrite = 200): World {
  const j = journeyAtHub(7);
  j.status = 'sortie';
  j.at = j.chart.systems.find((s) => scriptKey(j.chart, s) === 'scrapgate')!.id;
  j.carry.flags.push(...flags);
  j.carry.cyrite = cyrite;
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Fly on toward the gate with this much throttle, until `done`; what the patrol said. */
function fly(w: World, secs: number, thrust: number, done: () => boolean = () => false): string[] {
  const said: string[] = [];
  for (let i = 0; i < secs / STEP && !done(); i++) {
    const s = w.ship, g = w.bk!.lane, want = Math.atan2(-(g.z - s.z), g.x - s.x), off = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
    s.invuln = 99;
    w.step(STEP, { ...NO, thrust, turn: thrust ? Math.max(-1, Math.min(1, -off * 4)) : 0, brk: false });
    for (const e of w.events.splice(0)) if (e.type === 'ping' && e.id.startsWith('now_patrol_')) said.push(e.text);
  }
  return said;
}
/** In as far as their call. */
function hailed(w: World): World {
  fly(w, 40, 1, () => !!w.standoff?.live);
  expect(w.standoff!.state).toBe('hail');
  return w;
}
const hostile = (w: World): number => w.aliens.filter((a) => a.variant === 'picket' && !a.ward && !a.fleeing).length;

describe('the patrol at the Scrapgate', () => {
  it('waits across her way, in sight and doing no harm, and no card says so', () => {
    const w = scrapgate(), so = w.standoff!, g = w.bk!.lane;
    expect(w.bk!.def.checkpoint).toBeUndefined();
    expect(w.bk!.def.blockade).toBe(false);
    expect(CARD_BY_ID.scrapgate_pickets).toBeUndefined();
    expect(so.hulls.map((a) => a.ward?.tag)).toEqual(Array.from({ length: PATROL_N }, () => 'Custody patrol'));
    for (const a of so.hulls) expect(Math.abs(Math.hypot(g.x - a.x, g.z - a.z) - PATROL_BACK)).toBeLessThan(12);
    fly(w, 2, 0);
    expect([so.state, so.live, w.inDanger(), hostile(w)]).toEqual(['wait', false, false, 0]);
  });

  it('is no patrol at all where Val never sold her heading, or anywhere else', () => {
    expect(scrapgate(['vell_exposed']).standoff).toBeNull();
    for (const pick of ['halden', 'belt', 'last'] as const) {
      const j = journeyAtHub(7, undefined, pick);
      j.status = 'sortie';
      expect(new World(11, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry }).standoff, pick).toBeNull();
    }
  });

  it('calls her over as she comes up on it, after the arrival’s quiet, and the goal says what she can do', () => {
    const w = scrapgate(), said = fly(w, 40, 1, () => !!w.standoff?.live);
    const near = Math.min(...w.standoff!.hulls.map((a) => Math.hypot(a.x - w.ship.x, a.z - w.ship.z)));
    expect(w.runTime).toBeGreaterThanOrEqual(10 - STEP);
    expect(near).toBeLessThan(HAIL_AT);
    fly(w, STEP, 1);
    expect(said.concat(w.floor.log.map((l) => l.id)).join()).toContain('now_patrol_hail');
    expect(courseTitle(w)?.text).toBe('Stop, run or shoot');
    expect(goalOf(w).goal).toBe('Stop, run or shoot');
    expect(w.phase).toBe('play');
    expect(w.comms).toBeNull();
  });

  it('comes aboard if she stops, keeps some of her Cyrite as evidence, and goes', () => {
    const w = hailed(scrapgate([], 200)), so = w.standoff!, held = w.cyrite, t0 = w.runTime;
    fly(w, 20, 0, () => so.state === 'board');
    expect(so.state).toBe('board');
    expect(courseTitle(w)?.text).toBe('Hold still');
    const said = fly(w, 20, 0, () => so.state === 'done');
    expect(so.end).toBe('searched');
    expect(so.kept).toBe(50);
    // (give or take a crumb picked up while she waits)
    expect(Math.abs(w.cyrite - (held - 50))).toBeLessThan(5);
    // over in a few seconds, and nobody hurt
    expect(w.runTime - t0).toBeLessThan(ABOARD + 8);
    said.push(...fly(w, 2, 0));
    expect(said.join()).toContain('50 Cyrite');
    expect([hostile(w), w.inDanger()]).toEqual([0, false]);
    fly(w, 30, 0);
    expect(w.aliens.filter((a) => a.ward?.tag === 'Custody patrol')).toEqual([]);
  });

  it('waves her on for the Governor’s clean papers, a Fake ID, or an empty hold', () => {
    for (const [what, make, end, line] of [
      ['papers', () => scrapgate(['owes_calloway']), 'cleared', 'The Governor cleared you herself'],
      ['a Fake ID', () => { const w = scrapgate(); w.setLevels({ ...w.levels, md_spoofer: 1 }); return w; }, 'faked', 'carrying milk'],
      ['nothing aboard', () => scrapgate([], 5), 'skint', 'Nothing in the hold'],
    ] as const) {
      const w = hailed(make()), so = w.standoff!;
      w.bk!.heat = 0.4;
      const held = w.cyrite, said = fly(w, 30, 0, () => so.state === 'done').concat(fly(w, 2, 0));
      expect([so.end, so.kept], what).toEqual([end, 0]);
      expect(w.cyrite, what).toBeGreaterThanOrEqual(held);
      expect(said.join(), what).toContain(line);
      // (only the Governor's own word takes her off the list a little)
      expect(w.bk!.heat < 0.4, what).toBe(end === 'cleared');
    }
  });

  it('gives chase if she keeps going, and Wanted goes up', () => {
    const w = hailed(scrapgate()), so = w.standoff!, t0 = w.runTime;
    const said = fly(w, 20, 1, () => so.state === 'done');
    expect(so.end).toBe('ran');
    expect(w.runTime - t0).toBeCloseTo(PATIENCE, 0);
    said.push(...fly(w, 1, 1));
    expect(said.join()).toContain('She’s not stopping');
    expect(hostile(w)).toBe(PATROL_N);
    expect(w.bk!.heat).toBeGreaterThan(0.15);
    expect(w.cyrite).toBeGreaterThanOrEqual(200);
  });

  it('runs out of patience only while her engine is lit: coasting to a stop is stopping', () => {
    const w = hailed(scrapgate()), so = w.standoff!;
    fly(w, 2, 1);
    const left = so.left;
    expect(left).toBeLessThan(PATIENCE - 1.5);
    fly(w, 0.5, 0);
    expect(so.left).toBeGreaterThanOrEqual(Math.min(left, ABOARD - 0.6));
    fly(w, 20, 0, () => so.state === 'done');
    expect(so.end).toBe('searched');
  });

  it('takes it as running if she moves off while they are aboard', () => {
    const w = hailed(scrapgate()), so = w.standoff!;
    fly(w, 20, 0, () => so.state === 'board');
    fly(w, 3, 1, () => so.state === 'done');
    expect([so.end, so.kept]).toEqual(['ran', 0]);
    expect(hostile(w)).toBe(PATROL_N);
  });

  it('is a fight at the first shot, whether they have called her over or not', () => {
    for (const early of [true, false]) {
      const w = early ? scrapgate() : hailed(scrapgate()), so = w.standoff!;
      fly(w, 1, 0);
      w.hurtAlien(so.hulls[1]!, 0.5, 'laser', 0, 0, 0);
      expect(so.end).toBe('shot');
      expect(hostile(w)).toBe(PATROL_N);
      // (shooting is taken worse than running)
      expect(w.bk!.heat).toBeGreaterThan(0.25);
    }
  });

  it('comes before the Sentinel: no handshake starts while they are waiting on her', () => {
    const w = hailed(scrapgate()), so = w.standoff!, m = relayOf(w.bk!)!;
    const sit = (secs: number, done: () => boolean) => { for (let i = 0; i < secs / STEP && !done(); i++) { w.ship.x = m.x + 10; w.ship.z = m.z; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99; w.step(STEP, NO); w.events.length = 0; } };
    sit(20, () => so.state === 'done');
    expect(w.uplinkShown).toBe(0);
    expect(so.end).toBe('searched');
    sit(20, () => w.uplinkShown > 0.5);
    expect(w.uplinkShown).toBeGreaterThan(0.5);
  });
});
