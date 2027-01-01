import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import type { InputFrame } from '../src/input/types';
import { FAVOUR_BY_SIT, FAVOURS, FAVOUR_SCENES } from '../src/content/favours';
import { HUBS, meetAt, spotAt } from '../src/content/hubs';
import { BERTHS } from '../src/content/berths';
import { SEEN } from '../src/content/board';
import { SITUATION_BY_ID } from '../src/content/situations';
import { STORY_CARDS } from '../src/content/story';
import { DEN_WAKE_R } from '../src/sim/den';
import { guideTarget } from '../src/sim/guide';
import { navPlaces } from '../src/sim/nav';
import { sortieDef } from '../src/sim/journey';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { THREADS } from '../src/sim/threads';
import { World } from '../src/sim/world';

const NO: InputFrame = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' };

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

  // (the owner, 1 January 2027: "maybe it shouldn't be optional here")
  it('is the way through: the gate needs it, ahead of the Sentinel, and nobody asks her for a yes or a no', () => {
    for (const f of FAVOURS) {
      const needs = HUBS[f.stop]!.needs, at = needs.findIndex((n) => n.at === 'favour');
      expect(at, f.stop).toBeGreaterThan(0);
      expect(needs.filter((n) => n.at === 'favour'), f.stop).toHaveLength(1);
      expect(needs.findIndex((n) => n.at === 'relay'), f.stop).toBeGreaterThan(at);
    }
    // whoever asks at a dock is answered by Juno, and that is the way out; the Drift's walk is Ma Saffi's card, with one answer on it
    for (const id of ['halden_dock', 'belt_dov', 'deep_ossie', 'yards_anand']) expect(BERTHS.find((b) => b.id === id)!.lines.at(-1)!.who, id).toBe('Juno');
    expect(STORY_CARDS.find((c) => c.id === 'story_drift')!.choices).toHaveLength(1);
  });

  const at = (pick: HubPick, ...flags: string[]): World => {
    const j = journeyAtHub(7, undefined, pick);
    j.status = 'sortie';
    for (const f of flags) if (!j.carry.flags.includes(f)) j.carry.flags.push(f);
    const w = new World(11, { mode: 'breakout', sortie: { ...sortieDef(j), pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
    for (let i = 0; i < 2 / STEP; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    return w;
  };

  it('starts by itself once what comes before it is done, whichever save she comes from', () => {
    // (the flags each system's dock or card leaves; no answer among them, so a journey that had said no, or met them some older way, goes on too)
    const before: Array<[HubPick, string, string[]]> = [
      ['halden', 'crate', ['ilse_lead', 'restocked_halden']],
      ['kessel', 'drift_walk', ['moot_heard', 'frag_manifests']],
      ['belt', 'recorder', ['kessler_met']],
      ['deep', 'warm', ['ring_seen', 'warm_no']],
      ['yards', 'orders', ['frag_workorder', 'orders_no']],
    ];
    for (const [pick, sit, flags] of before) {
      const w = at(pick, ...flags), f = FAVOUR_BY_SIT.get(sit)!;
      expect(w.hubNeed?.at, pick).toBe('favour');
      expect(w.stage?.def.id, pick).toBe(sit);
      // the Sentinel waits for it, and the marker is on the favour, not the gate
      expect(w.wakeRelay, pick).toBeNull();
      expect(guideTarget(w)!.kind, pick).not.toBe('lane');
      // over, whichever way it went, it lets her on (the crate and the recorder once what they were for is in her file)
      w.flags.add(f.over);
      if (sit === 'crate') w.flags.add('frag_order');
      if (sit === 'recorder') w.flags.add('frag_blackbox');
      expect(w.hubNeed?.at, pick).not.toBe('favour');
    }
  });

  it('leaves a gate open that was open: an older save past the Sentinel is past the favour', () => {
    for (const [pick, flags] of [['kessel', ['moot_heard', 'frag_manifests', 'relay_m_kessel']], ['deep', ['ring_seen', 'relay_d_lantern']],
      ['yards', ['frag_workorder', 'frag_witnesses', 'relay_y_nine']], ['hollows', ['pattern_seen', 'voices_heard', 'relay_h_forge']]] as Array<[HubPick, string[]]>) {
      const w = at(pick, ...flags);
      expect(w.hubNeed, pick).toBeNull();
      expect(FAVOUR_BY_SIT.has(w.stage?.def.id ?? ''), pick).toBe(false);
    }
  });

  it('leads her to the Kestrel, and starts when she is in sight of it', () => {
    const w = at('hollows', 'pattern_seen', 'voices_heard'), spot = w.favourAt!;
    expect(w.hubNeed?.at).toBe('favour');
    expect(w.stage?.def.id).not.toBe('kestrel');
    expect(spot.name).toBe('Ore train Kestrel');
    expect(guideTarget(w)).toMatchObject({ x: spot.x, z: spot.z });
    expect(navPlaces(w).find((p) => p.objective)).toMatchObject({ x: spot.x, z: spot.z });
    w.ship.x = spot.x - 120; w.ship.z = spot.z;
    for (let i = 0; i < 2 / STEP && w.stage?.def.id !== 'kestrel'; i++) { w.ship.invuln = 99; w.step(STEP, NO); }
    expect(w.stage?.def.id).toBe('kestrel');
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
