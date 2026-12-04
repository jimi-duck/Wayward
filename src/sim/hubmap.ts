import type { World } from './world';
import { poiFlag } from '../content/hubs';

// ── the hub system's map ──────────────────────────────────────────────────
// A hub system is wide, and she flies to places off the line (content/hubs.ts),
// so the pause card shows it from above (the core redesign's H4, the system
// map): where she came in, the port, each place (ADA-1's scan word until she
// has been there, then its name), the relay while it sleeps, a story place or
// a job waiting for her, the Jump Gate (dark or open), her ship and her track.
// Plain data in world units; ui/hubmap.ts draws it.

export type HubMarkKind = 'gate' | 'port' | 'poi' | 'relay' | 'story' | 'job';

export interface HubMark {
  kind: HubMarkKind;
  /** English, for t(). */
  name: string;
  x: number;
  z: number;
  /** A place she has been to; the gate: open. */
  done?: boolean;
}

export interface HubMap {
  /** Where she came in, and the Jump Gate: the map's long axis. */
  from: { x: number; z: number };
  gate: { x: number; z: number };
  marks: HubMark[];
  ship: { x: number; z: number; heading: number };
  /** Where she has flown, oldest first. */
  track: Array<[number, number]>;
}

/** Seconds between the points of her track, and the most it keeps. */
export const TRACK_EVERY = 4;
export const TRACK_MAX = 600;

/** The map of the hub system she is in, or null outside one. */
export function hubMap(w: World): HubMap | null {
  const b = w.bk;
  if (!b?.def.hub) return null;
  const open = !b.def.hub.needs.some((n) => !n.flags.some((f) => w.flags.has(f)));
  const marks: HubMark[] = [{ kind: 'gate', name: 'Jump Gate', x: b.lane.x, z: b.lane.z, done: open }];
  for (const a of b.areas ?? []) {
    const been = w.flags.has(poiFlag(a.script));
    const port = !!b.port && a.x === b.port.x && a.z === b.port.z;
    marks.push({ kind: port ? 'port' : 'poi', name: been || port ? a.name : a.word, x: a.x, z: a.z, done: been });
  }
  // the scope's other marks that are hers to fly to: the relay while it sleeps, a story place waiting, a job's site once its call has rung
  for (const p of w.seenPlaces()) if (p.kind === 'relay' || p.kind === 'story') marks.push({ kind: p.kind, name: p.name, x: p.x, z: p.z });
  const st = w.stage;
  if (st && st.offered && !st.result) marks.push({ kind: 'job', name: st.def.name, x: st.x, z: st.z });
  const s = w.ship;
  return { from: w.hubFrom, gate: { x: b.lane.x, z: b.lane.z }, marks, ship: { x: s.x, z: s.z, heading: s.heading }, track: w.hubTrack };
}
