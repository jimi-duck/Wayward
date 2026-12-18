import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS } from '../src/content/hubs';
import { TRAVEL, TRAVEL_GAP, travelFlag } from '../src/content/travel';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { topSpeed } from '../src/sim/ship';
import { World } from '../src/sim/world';

// Lines on the long flights (content/travel.ts, fresh review 18 December 2026): a hub's radio carries the system while she
// crosses it, once a minute or so of quiet flying, each line once a journey, never over a card or a call.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;
const words = (s: string): number => s.replace(/[“”"·]/g, ' ').trim().split(/\s+/).filter(Boolean).length;

function hub(which: HubPick): World {
  const j = journeyAtHub(7, undefined, which);
  j.status = 'sortie';
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

describe('lines on the long flights', () => {
  it('gives every hub its own lines, a Voice each, with unique ids', () => {
    const ids = new Set<string>();
    for (const h of Object.values(HUBS)) {
      const beats = TRAVEL[h.stop];
      expect(beats?.length, h.stop).toBeGreaterThanOrEqual(4);
      for (const b of beats!) {
        expect(ids.has(b.id), b.id).toBe(false);
        ids.add(b.id);
        expect(b.lines.length).toBeLessThanOrEqual(2);
        for (const l of b.lines) expect(words(l), l).toBeLessThanOrEqual(32);
      }
    }
  });

  it('keeps Sam to the Reach: his radio reaches no further than the Narrows', () => {
    for (const [stop, beats] of Object.entries(TRAVEL)) if (stop !== 'halden') expect(beats.some((b) => b.from === 'Sam Okoro'), stop).toBe(false);
  });

  it('says a line after a minute or so of quiet flying, never over a card or a call, each once', () => {
    const w = hub('halden');
    const said: Array<{ id: string; at: number }> = [];
    const top = topSpeed(w.hull);
    for (let i = 0; i < 300 / STEP; i++) {
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.choices[0]!.id);
      // crossing: at speed, held clear of the places
      w.ship.x = 0; w.ship.z = 0; w.ship.vx = top * 0.8; w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.events) if (e.type === 'ping' && e.id.startsWith('travel_') && !e.id.match(/_\d+$/)) {
        expect(w.phase).toBe('play');
        said.push({ id: e.id, at: w.runTime });
      }
      w.events.length = 0;
    }
    expect(said.length).toBeGreaterThanOrEqual(2);
    expect(new Set(said.map((s) => s.id)).size).toBe(said.length);
    expect(said[0]!.at).toBeGreaterThanOrEqual(TRAVEL_GAP[0]);
    for (const s of said) expect(w.flags.has(travelFlag(s.id.replace('travel_', '')))).toBe(true);
  }, 30000);

  it('says nothing while she sits still', () => {
    const w = hub('halden');
    for (let i = 0; i < 150 / STEP; i++) {
      const open = w.comms ?? w.call;
      if (open) w.answer(open.def.choices[0]!.id);
      w.ship.x = 0; w.ship.z = 0; w.ship.vx = w.ship.vz = 0; w.ship.invuln = 99;
      w.step(STEP, NO);
      expect(w.events.some((e) => e.type === 'ping' && e.id.startsWith('travel_'))).toBe(false);
    }
  }, 30000);
});
