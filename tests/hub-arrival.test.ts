import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { HUBS, meetAt } from '../src/content/hubs';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { FLOOR, weightOf } from '../src/sim/floor';

// Flying into a hub system (owner, 5 December 2026: "bombarded with messages… makes 0 sense directly after flying in"): its story
// waits at a meeting point well out from the arrival, no job call rings before she has met it, and its lines come spread out.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function halden(): World {
  const j = journeyAtHub(7, undefined, 'halden');
  j.status = 'sortie';
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

describe('flying into a hub system', () => {
  it('has Ilse wait at the meeting point, well out, until she comes near', () => {
    const w = halden();
    for (let i = 0; i < 30 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    const sp = w.storyPlace!, m = meetAt(HUBS.halden!, w.bk!);
    expect(sp.def.id).toBe('hr_skiff');
    expect(Math.hypot(sp.x - m.x, sp.z - m.z)).toBeLessThan(1);
    expect(Math.hypot(m.x, m.z)).toBeGreaterThan(800);
  });

  it('tells the story as she flies it: no call before she has met it, and its lines spread out', () => {
    const w = halden();
    const cards: Array<[number, string]> = [], voices: number[] = [];
    let met = Infinity;
    for (let i = 0; i < 160 / STEP; i++) {
      const open = w.comms ?? w.call;
      if (open) { if (cards[cards.length - 1]?.[1] !== open.def.id) cards.push([w.runTime, open.def.id]); w.answer(open.def.choices[0]!.id); }
      const sp = w.storyPlace;
      // she flies to the meeting point at a steady clip
      if (sp && !w.flags.has('ilse_met')) { const dx = sp.x - w.ship.x, dz = sp.z - w.ship.z, d = Math.hypot(dx, dz); if (d > 5) { w.ship.x += (dx / d) * Math.min(d, 0.6); w.ship.z += (dz / d) * Math.min(d, 0.6); } }
      if (w.flags.has('ilse_met') && met === Infinity) met = w.runTime;
      w.ship.invuln = 99;
      w.step(STEP, NO);
      for (const e of w.floor.log.slice(-1)) if (e.kind === 'voice' && !e.reply && !voices.includes(e.t)) voices.push(e.t);
    }
    expect(met).toBeGreaterThan(25);
    expect(cards[0]?.[1]).toBe('story_order');
    for (let k = 1; k < voices.length; k++) if (voices[k]! - voices[k - 1]! < FLOOR.spaced - 0.1) {
      // only a hand-over's cue may follow closely
      const id = w.floor.log.find((l) => l.t === voices[k])!.id;
      expect(id.startsWith('cue_') || id.startsWith('radio_') || weightOf({ type: 'ping', id, from: '', text: '' } as never) === 'minor').toBe(true);
    }
  });
});
