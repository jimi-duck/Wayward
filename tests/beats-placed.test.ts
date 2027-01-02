import { describe, expect, it } from 'vitest';
import { SCRIPT } from '../src/content/script';
import { HUBS } from '../src/content/hubs';
import type { Row } from '../src/sim/script';

// ── no main beat on a clock ────────────────────────────────────────────────
// The story in places plan (owner, 21 November 2026): every main beat has a place
// she can see and something she does there. A row that waits on a line before it
// is judged by the row that starts its chain. Inside a hub's area (a place she
// flies into, content/hubs.ts) the first calm moment is a place too, and so is
// what follows from it on her way to the next.

const BY = new Map(SCRIPT.map((r) => [r.id, r]));
/** The row that starts a chain of `after` rows. */
function root(r: Row): Row {
  let x: Row | undefined = r;
  for (let n = 0; x && x.on.on === 'after' && n < 40; n++) x = BY.get(x.on.row);
  return x ?? r;
}

/** Stops whose rows play only inside a hub's area: she flew there. (And Oren's three old places, which play for a save that stands at one.) */
const AREAS = new Set([...Object.values(HUBS).flatMap((h) => h.areas.map((a) => a.script)), 'l_gap', 'l_dimrim', 'l_step']);
/** Triggers that are a place, a thing she did, or the arrival that names what is there. */
const PLACED = new Set(['place', 'near', 'flag', 'arrive', 'leave']);
/** The Threshold's gathering: the allies' arrival is the scene, timed so they line the lane before she flies it (sim/gathering.ts). */
const SCENES = new Set(['th_ready']);

describe('main beats', () => {
  it('are set off by a place or an action, never by a clock or a calm moment', () => {
    const off = SCRIPT.filter((r) => r.main && !SCENES.has(r.id)).filter((r) => {
      const from = root(r);
      return !PLACED.has(from.on.on) && !AREAS.has(r.stop) && !AREAS.has(from.stop);
    }).map((r) => `${r.stop} ${r.id} <- ${root(r).id} (${root(r).on.on})`);
    expect(off).toEqual([]);
  });
});
