import { describe, expect, it } from 'vitest';
import { FAVOURS, FAVOUR_SCENES } from '../src/content/favours';
import { HUBS, meetAt, spotAt } from '../src/content/hubs';
import { BERTHS } from '../src/content/berths';
import { SEEN } from '../src/content/board';
import { SITUATION_BY_ID } from '../src/content/situations';
import { STORY_CARDS } from '../src/content/story';
import { DEN_WAKE_R } from '../src/sim/den';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub } from '../src/sim/skip';
import { THREADS } from '../src/sim/threads';
import { World } from '../src/sim/world';

// The favours (1 January 2027, the calmer story): one in each big system, asked by somebody she has met, flown on her way to the
// Sentinel, and a friend for the last gate if she wins it (content/favours.ts, docs/MISSIONS.md). The flights are in
// tests/storyflow.test.ts, tests/driftwalk.test.ts and tests/hubs-yards.test.ts; these hold the rows together.
describe('favours', () => {
  it('has one favour in each big system, with its own scene', () => {
    const stops = FAVOURS.map((f) => f.stop);
    expect(new Set(stops).size).toBe(stops.length);
    for (const f of FAVOURS) {
      expect(HUBS[f.stop as keyof typeof HUBS], f.stop).toBeTruthy();
      const def = SITUATION_BY_ID[f.sit];
      expect(def, f.sit).toBeTruthy();
      // never dealt by the chart, never a call: the person she met asked, face to face
      expect(def!.weight, f.sit).toBe(0);
      expect(def!.hail, f.sit).toBe(-1);
    }
    expect(FAVOUR_SCENES.every((s) => FAVOURS.some((f) => f.sit === s.id))).toBe(true);
  });

  it('is asked by somebody: a yes at the dock or on a card starts it', () => {
    const asks = new Set(BERTHS.flatMap((b) => (b.ask ? [b.ask.flag] : [])));
    for (const f of FAVOURS) {
      if (!f.taken || f.taken.startsWith('sight_')) continue;
      expect(asks.has(f.taken), `${f.sit}: nothing sets ${f.taken}`).toBe(true);
    }
    // the Drift's walk is Ma Saffi's card
    const drift = FAVOURS.find((f) => f.sit === 'drift_walk')!;
    expect(drift.taken).toBeUndefined();
    expect(STORY_CARDS.some((c) => c.id === 'story_drift')).toBe(true);
  });

  it('is seen by the system’s Sentinel when she wins it', () => {
    for (const f of FAVOURS) expect(SEEN[f.stop]?.some((s) => s.job === f.sit && s.good.includes(f.friend)), f.sit).toBe(true);
  });

  // (Lantern Mile's den woke 90 units from Ossie's warm thing, and Hollowforge's sank her at the Kestrel: 1 January 2027)
  it('has no raider den in waking range, at its own spot, the meeting point or the dock', () => {
    for (const [stop, pick] of [['d_lantern', 'deep'], ['h_forge', 'hollows']] as const) for (const seed of [1, 2, 3, 4]) {
      const j = journeyAtHub(seed, undefined, pick);
      j.status = 'sortie';
      const w = new World(seed, { mode: 'breakout', sortie: sortieDef(j), carry: j.carry });
      const b = w.bk!, hub = HUBS[stop as keyof typeof HUBS]!, f = FAVOURS.find((x) => x.stop === stop)!, den = w.den;
      expect(den, `${stop} has a den`).toBeTruthy();
      const spots = [meetAt(hub, b), spotAt(f.at as { along: number; off: number }, b), ...(f.to ? [spotAt(f.to, b)] : []), ...(b.port ? [b.port] : [])];
      for (const p of spots) expect(Math.hypot(p.x - den!.x, p.z - den!.z), `${stop} seed ${seed}`).toBeGreaterThan(DEN_WAKE_R + 100);
    }
  });

  it('counts as a step of its thread, where it has one', () => {
    const steps = THREADS.flatMap((t) => t.jobs);
    for (const sit of ['crate', 'recorder']) expect(steps, sit).toContain(sit);
  });
});
