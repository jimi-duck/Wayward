import type { World } from './world';
import { featBearing, featDone, featsOf, type FeatDef, type RingDef, type Spot, type TriDef } from '../content/feats';
import { ADA } from '../content/story';
import { t as tr } from '../i18n';
import { dcos, dhypot, dsin } from '../core/dmath';
import { SHIP_R } from './tuning';

// ── feats: a hub's optional set pieces (content/feats.ts) ─────────────────
// Everything a feat knows is in the flags, so a save carries it and nothing
// here needs a save version: a bearing taken, a ring first seen, a feat done.
// Nothing here holds the gate or the story.

/** How near she has to fly to a post for its bearing, to the hidden thing for it, and to the ring's core. */
export const POST_R = 70, CACHE_R = 36, CORE_R = 12;
/** How near the ring she is when ADA-1 first talks about it. */
export const RING_SAY_R = 420;
/** A chunk of the ring: how big it is to hit. */
export const CHUNK_R = 2.6;

/** A point in a hub from a spot (the same frame as content/hubs.ts sights: forward to the gate, starboard +). */
export function spotAt(w: Pick<World, 'bk'>, s: Spot): { x: number; z: number } {
  const b = w.bk!;
  const d = dhypot(b.lane.x, b.lane.z) || 1, fx = b.lane.x / d, fz = b.lane.z / d, rx = -fz, rz = fx;
  return { x: fx * b.def.lane * s.along + rx * s.off, z: fz * b.def.lane * s.along + rz * s.off };
}

/** Where a ring sits: round the system's dead gate. */
export function ringAt(w: Pick<World, 'severance'>): { x: number; z: number } | null {
  const d = w.severance.dead;
  return d ? { x: d.x, z: d.z } : null;
}

/** The chunks of a ring at time `t` (seconds), round its centre: two bands turning opposite ways, each with its gaps. */
export function ringChunks(def: RingDef, t: number, cx: number, cz: number): { x: number; z: number; s: number }[] {
  const out: { x: number; z: number; s: number }[] = [];
  for (let band = 0; band < 2; band++) {
    const r = def.r + (band ? def.depth / 2 : -def.depth / 2), dir = band ? -1 : 1;
    const n = Math.round((Math.PI * 2 * r) / 5.2), gap = 0.5, spin = (dir * Math.PI * 2 * t) / (def.period * (band ? 1.3 : 1));
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      // the gaps: evenly round the band, the outer band's set half a step on
      const g = ((a0 / (Math.PI * 2)) * def.gaps + (band ? 0.5 : 0)) % 1;
      if (g < gap / ((Math.PI * 2) / def.gaps)) continue;
      const h = Math.sin(i * 12.9898 + band * 78.233) * 43758.5453, j = h - Math.floor(h);
      const a = a0 + spin, rr = r + (j - 0.5) * 4;
      out.push({ x: cx + dcos(a) * rr, z: cz + dsin(a) * rr, s: 0.7 + j * 0.8 });
    }
  }
  return out;
}

/** Seconds after a chunk hits her before another can: a slip into the band costs one plate, not the ship. */
export const STRUCK_T = 2.5;

export class Feats {
  private struck = -Infinity;
  constructor(private readonly w: World) {}

  /** This system's feats. */
  list(): FeatDef[] {
    return featsOf(this.w.bk?.def.hub?.stop);
  }

  step(): void {
    const w = this.w;
    if (!w.bk || w.phase !== 'play') return;
    for (const f of this.list()) {
      // a ring still turns once its core is reached: she has to fly out through it again
      if (f.kind === 'ring') this.ring(f);
      else if (!w.flags.has(featDone(f.id))) this.tri(f);
    }
  }

  private say(key: string, line: string): void {
    this.w.radioLines(key, tr(ADA), 'core', [tr(line)], 0);
  }

  private finish(f: FeatDef, x: number, z: number): void {
    const w = this.w;
    w.flags.add(featDone(f.id));
    w.dropCrystals(x, z, f.reward.cyrite, 8, 0, 0, 'cyrite');
    if (f.reward.item) w.dropItem(f.reward.item, x, z);
    this.say(featDone(f.id), f.sayDone);
  }

  private tri(f: TriDef): void {
    const w = this.w, s = w.ship;
    f.posts.forEach((p, i) => {
      const key = featBearing(f.id, i);
      if (w.flags.has(key)) return;
      const at = spotAt(w, p);
      if (dhypot(at.x - s.x, at.z - s.z) > POST_R) return;
      w.flags.add(key);
      // the line follows how many she has, not which post: the first she finds is "the first"
      const n = f.posts.filter((_, k) => w.flags.has(featBearing(f.id, k))).length;
      this.say(key, f.sayPost[n - 1]!);
    });
    if (!f.posts.every((_, i) => w.flags.has(featBearing(f.id, i)))) return;
    const at = spotAt(w, f.at);
    if (dhypot(at.x - s.x, at.z - s.z) < CACHE_R) this.finish(f, at.x, at.z);
  }

  private ring(f: RingDef): void {
    const w = this.w, s = w.ship, c = ringAt(w);
    if (!c) return;
    const d = dhypot(c.x - s.x, c.z - s.z), near = `${f.id}_near`;
    // (in a quiet moment only: on the straight way to Ilse it came between her hail, her paper and what Sam made of it, 25 December 2026; the ring
    // is named on the scope either way)
    if (!w.flags.has(near) && d < RING_SAY_R && !w.storyPlace && w.radioIdle) { w.flags.add(near); this.say(near, f.sayNear); }
    if (d < CORE_R && !w.flags.has(featDone(f.id))) return this.finish(f, c.x, c.z);
    // only near the band is a chunk worth looking for (and one knock at a time: she has STRUCK_T to get out of its way before the next)
    if (Math.abs(d - f.r) > f.depth + 6 || s.invuln > 0 || w.runTime - this.struck < STRUCK_T) return;
    for (const k of ringChunks(f, w.runTime, c.x, c.z)) {
      if (dhypot(k.x - s.x, k.z - s.z) < CHUNK_R * k.s + SHIP_R) { this.struck = w.runTime; w.strike('debris', k.x, k.z); return; }
    }
  }
}
