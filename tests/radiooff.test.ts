import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { guideTarget } from '../src/sim/guide';
import { World } from '../src/sim/world';

// The radio never blocks (owner, 14 December 2026: "radio messages are sometimes blockers… waiting until the message comes in so
// something can be done… please don't make this like that"). What she does moves the story; the radio tells it. So the Story plays
// the same with the radio switched off: every hub is flown straight at whatever the HUD leads to, once with the radio and once
// without, and both reach the Jump Gate with the same beats done, in about the same time.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

/** Fly a hub as a player in a hurry: straight to each lead, every card answered at once, the dock's scene read, out again. */
function rush(hub: 'halden' | 'kessel' | 'belt', mute: boolean): { w: World; secs: number } {
  const j = journeyAtHub(3, undefined, hub);
  const w = new World(94, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
  w.floor.mute = mute;
  let took = Infinity;
  for (let i = 0; i < 600 / STEP && w.alive && w.phase !== 'over'; i++) {
    w.ship.invuln = 99;
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    // a scene or a favour is done for her ten seconds in, the same way each time: how a fight goes is no business of the radio's (the
    // Drift's walk and Brook's chase came out differently with the radio on and off, 1 January 2027)
    if (w.stage?.taken && !w.stage.result) { took = Math.min(took, w.runTime); if (w.runTime > took + 10) (w.stage as unknown as { finish(x: World, r: string): void }).finish(w, 'won'); } else took = Infinity;
    if (w.phase === 'dock' || w.phase === 'meet') { const b = w.berthDue(); if (b) w.berthSeen(b.id); else w.undock(); }
    if (i % 30 === 0 && w.phase === 'play') {
      const g = guideTarget(w);
      if (g) { w.ship.x = g.x + (g.kind === 'port' ? 0 : 2); w.ship.z = g.z; w.ship.vx = w.ship.vz = 0; }
    }
    w.step(STEP, NO);
  }
  return { w, secs: w.runTime };
}

/** The beats a stop's story leaves: what she found, who she met, the Sentinel's answer. Not what was said about them. */
const beats = (w: World) => [...w.flags].filter((f) => /^(frag_|relay_|board_|ilse_|order_|brook_|moot_|pact_|berth_)/.test(f)).sort();

describe('the Story plays the same with the radio off', () => {
  for (const hub of ['halden', 'kessel', 'belt'] as const) {
    it(`${hub}: through the Jump Gate, the same beats, no slower`, () => {
      const on = rush(hub, false), off = rush(hub, true);
      expect(off.w.phase, 'radio off reaches the gate').toBe('over');
      expect(on.w.phase).toBe('over');
      expect(off.w.floor.log.some((l) => l.kind === 'voice')).toBe(false);
      expect(beats(off.w)).toEqual(beats(on.w));
      // the radio adds nothing to the time it takes: it is never what she waits for
      expect(on.secs).toBeLessThan(off.secs + 10);
    }, 30_000);
  }
});
