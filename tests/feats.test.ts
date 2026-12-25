import { describe, expect, it } from 'vitest';
import { STEP } from '../src/core/loop';
import { FEATS, featBearing, featDone, type RingDef, type TriDef } from '../src/content/feats';
import { ringAt, ringChunks, spotAt, CHUNK_R } from '../src/sim/feats';
import { relayOf } from '../src/sim/breakout';
import { sortieDef } from '../src/sim/journey';
import { navPlaces } from '../src/sim/nav';
import { journeyAtHub, type HubPick } from '../src/sim/skip';
import { SHIP_R } from '../src/sim/tuning';
import { World } from '../src/sim/world';

// A hub's optional set pieces (content/feats.ts, sim/feats.ts): three Warden posts in the Drift Deep whose bearings cross at a
// cache, and a debris ring round Halden's dead gate with a breaker's plate at its core. Neither holds the gate.

const NO = { turn: 0, thrust: 0, aim: null, fire: false, torpedo: false, roll: false, brk: false, device: 'keyboard' } as const;

function at(hub: HubPick): World {
  const j = journeyAtHub(7, undefined, hub);
  j.status = 'sortie';
  const def = sortieDef(j);
  return new World(11, { mode: 'breakout', sortie: { ...def, pace: { first: 1e9, calm: 1e9 }, heatRate: 0, gutter: 0, heat: 0, blockade: false, place: null, thren: 0, calloway: Infinity }, carry: j.carry });
}

function park(w: World, x: number, z: number, secs = 0.5): void {
  for (let i = 0; i < secs / STEP; i++) {
    const open = w.comms ?? w.call;
    if (open) w.answer(open.def.choices[0]!.id);
    w.ship.x = x; w.ship.z = z; w.ship.vx = w.ship.vz = 0;
    w.step(STEP, NO);
  }
}

const tri = FEATS.find((f) => f.kind === 'triangulate') as TriDef;
const ring = FEATS.find((f) => f.kind === 'ring') as RingDef;

describe('triangulating a Warden cache in the Drift Deep', () => {
  it('shows three posts, then only where their bearings cross, and pays out there', () => {
    const w = at('deep');
    const ids = () => navPlaces(w).filter((p) => p.id.startsWith('feat:')).map((p) => p.id);
    expect(ids()).toEqual(expect.arrayContaining([`feat:${tri.id}:0`, `feat:${tri.id}:1`, `feat:${tri.id}:2`]));
    expect(ids()).not.toContain(`feat:${tri.id}`);
    tri.posts.forEach((p, i) => {
      const a = spotAt(w, p);
      park(w, a.x + 20, a.z);
      expect(w.flags.has(featBearing(tri.id, i))).toBe(true);
    });
    expect(ids()).toEqual([`feat:${tri.id}`]);
    const c = spotAt(w, tri.at);
    const before = w.pickups.length;
    park(w, c.x, c.z, STEP);
    expect(w.flags.has(featDone(tri.id))).toBe(true);
    expect(w.pickups.length).toBeGreaterThan(before);
  });

  it('keeps every post and the cache clear of the Deep’s other places', () => {
    const w = at('deep');
    const others = [...(w.bk!.areas ?? []), ...(w.bk!.sights ?? []), w.severance.dead!, w.bk!.lane, relayOf(w.bk!)!, spotAt(w, { ...w.bk!.def.hub!.meet!, off: w.bk!.def.hub!.meet!.off })];
    for (const s of [...tri.posts, tri.at]) {
      const p = spotAt(w, s);
      for (const o of others) expect(Math.hypot(p.x - o.x, p.z - o.z)).toBeGreaterThan(300);
      expect(Math.hypot(p.x, p.z)).toBeLessThan(2000);
    }
  });
});

describe('threading a dead gate’s ring in Halden’s Reach', () => {
  it('sits round the dead gate, off her line, with gaps wide enough to fly through', () => {
    const w = at('halden');
    const c = ringAt(w)!;
    expect(Math.abs(c.x)).toBeGreaterThan(ring.r + ring.depth + 100);
    // each band: walk round it and find runs of open angle wider than the ship and a chunk
    for (const band of [0, 1]) {
      const r = ring.r + (band ? ring.depth / 2 : -ring.depth / 2);
      const chunks = ringChunks(ring, 0, 0, 0);
      let open = 0, best = 0;
      for (let a = 0; a < Math.PI * 4; a += 0.005) {
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        const hit = chunks.some((k) => Math.hypot(k.x - x, k.z - z) < CHUNK_R * k.s + SHIP_R);
        open = hit ? 0 : open + 0.005 * r;
        best = Math.max(best, open);
      }
      expect(best).toBeGreaterThan(SHIP_R * 6);
    }
  });

  it('hurts her where a chunk catches her, and gives up the plate at the core', () => {
    const w = at('halden');
    const c = ringAt(w)!;
    const k = ringChunks(ring, w.runTime, c.x, c.z)[0]!;
    w.ship.invuln = 0;
    park(w, k.x, k.z, STEP);
    expect(w.run.damageBy.debris).toBe(1);
    expect(w.flags.has(`${ring.id}_near`)).toBe(true);
    park(w, c.x, c.z);
    expect(w.flags.has(featDone(ring.id))).toBe(true);
    expect(navPlaces(w).find((p) => p.id === `feat:${ring.id}`)!.line).toBe(ring.lineDone);
  });

  it('keeps every line inside the radio’s word cap', () => {
    const words = (s: string) => s.split(/\s+/).filter(Boolean).length;
    for (const f of FEATS) for (const l of [f.sayDone, ...(f.kind === 'ring' ? [f.sayNear] : f.sayPost)]) expect(words(l)).toBeLessThanOrEqual(32);
  });

  it('leaves the gate alone: no feat is a need', () => {
    const w = at('halden');
    for (const n of w.bk!.def.hub!.needs) for (const f of FEATS) expect(n.flags.some((x) => x.startsWith(f.id))).toBe(false);
  });
});
