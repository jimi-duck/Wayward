import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { guideTarget } from '../src/sim/guide';
import { setCourse } from '../src/sim/nav';
import type { HubPick } from '../src/sim/skip';

// Flying into a hub's place on the scan (owner, 8 December 2026: "objectives keep disappearing when you fly close and are only
// shown when far away"): at 3.2 km she is inside it, and the amber lead must stay on what waits there, not jump back to the
// dock or the gate.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function hub(pick: HubPick): World {
  const j = journeyAtHub(7, undefined, pick);
  j.status = 'sortie';
  return new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

/** Set a course for the place and fly in along it, a step at a time; the lead at each range (units from its centre). */
function flyInto(w: World, script: string): Array<{ d: number; x: number; z: number }> {
  for (let i = 0; i < 2 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
  const a = w.bk!.areas!.find((q) => q.script === script)!;
  setCourse(w, `poi:${script}`);
  const s = w.ship, ux = (s.x - a.x) / Math.hypot(s.x - a.x, s.z - a.z), uz = (s.z - a.z) / Math.hypot(s.x - a.x, s.z - a.z);
  const out: Array<{ d: number; x: number; z: number }> = [];
  for (const d of [800, 400, 330, 300, 200, 100, 50]) {
    s.x = a.x + ux * d; s.z = a.z + uz * d; s.vx = s.vz = 0;
    for (let i = 0; i < 0.5 / STEP; i++) { s.invuln = 99; w.step(STEP, NO); if (w.phase !== 'play') w.phase = 'play'; }
    const g = guideTarget(w);
    expect(g, `a lead at ${d}`).not.toBeNull();
    out.push({ d, x: g!.x, z: g!.z });
  }
  return out;
}

describe('a hub place keeps the lead all the way in', () => {
  it('leads to the place she set a course for (Halden, the beacon), never back to the dock', () => {
    const w = hub('halden');
    const a = w.bk!.areas!.find((q) => q.script === 'branford')!, port = w.bk!.port!;
    for (const l of flyInto(w, 'branford')) {
      expect(Math.hypot(l.x - port.x, l.z - port.z), `not the dock at ${l.d}`).toBeGreaterThan(100);
      expect(Math.hypot(l.x - a.x, l.z - a.z), `near the beacon at ${l.d}`).toBeLessThan(a.r * 1.5);
    }
  });

  // (Kiln: the Graveyard's job was the Wreck That Remembered, Dov's favour since 1 January 2027)
  it('leads to the place itself while its job waits (Kiln), never back to the gate', () => {
    const w = hub('belt');
    const a = w.bk!.areas!.find((q) => q.script === 'b_kiln')!, gate = w.bk!.lane;
    for (const l of flyInto(w, 'b_kiln')) {
      expect(Math.hypot(l.x - gate.x, l.z - gate.z), `not the gate at ${l.d}`).toBeGreaterThan(100);
      expect(Math.hypot(l.x - a.x, l.z - a.z), `Kiln at ${l.d}`).toBeLessThan(a.r * 1.5);
    }
    // its mark is still on the scan while the job waits
    expect(w.seenPlaces().some((p) => p.kind === 'poi' && p.x === a.x && p.z === a.z)).toBe(true);
  });
});
