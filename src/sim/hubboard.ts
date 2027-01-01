import type { World } from './world';
import { poiFlag } from '../content/hubs';
import { relayOf } from './breakout';
import { datan2, dcos, dhypot, dsin } from '../core/dmath';

// ── a hub system's board: what the gate needs, and where ──────────────────
// The owner, 4 December 2026: in a hub system the HUD and the objectives must
// show where things are, not only what to do. The board is the HUD's list in a
// hub: each thing the dark Jump Gate needs as a step, ticked once done, with
// the place it is done at (the story place waiting for her, the relay) and so
// its range and bearing; then the places on the scan she has not been to yet,
// nearest first. Plain data; ui/hud.ts draws it.

export interface BoardAt { name: string; x: number; z: number }
export interface BoardStep { text: string; done: boolean; at: BoardAt | null }
export interface Board {
  /** The gate's needs in order, then (once they are met) flying through it. */
  steps: BoardStep[];
  /** The first step not done: the objective's line. */
  now: BoardStep | null;
  /** Needs met, of how many. */
  met: number;
  of: number;
  open: boolean;
  /** Places on the scan she has not been to, nearest first (ADA-1's word for each). */
  places: BoardAt[];
}

export function hubBoard(w: World): Board | null {
  const b = w.bk, hub = b?.def.hub;
  if (!b || !hub) return null;
  const sp = w.storyPlace;
  const steps: BoardStep[] = hub.needs.map((n) => {
    const done = n.flags.some((f) => w.flags.has(f));
    let at: BoardAt | null = null;
    if (!done && n.at === 'story') {
      if (sp) at = { name: sp.def.name, x: sp.x, z: sp.z };
      // the place is done and its card is on its way: the step stays where she did it, not on the gate it still keeps shut
      else if (w.placeLast) at = { ...w.placeLast };
    }
    // the favour (content/favours.ts): the next thing to pick up or to meet her, else where its scene is, or will be
    if (!done && n.at === 'favour') at = sp ? { name: sp.def.name, x: sp.x, z: sp.z } : w.favourAt;
    if (!done && n.at === 'relay') { const r = relayOf(b); if (r) at = { name: 'Gate Sentinel', ...r }; }
    // (at the dock, or wherever whoever waits there has got to, on their way out to her)
    if (!done && n.at === 'port' && b.port) at = sp?.def.host ? { name: sp.def.name, x: sp.x, z: sp.z } : { name: b.port.name, x: b.port.x, z: b.port.z };
    if (!done && n.at === 'area') { const a = b.areas?.find((x) => x.script === n.area); if (a) at = { name: a.name, x: a.x, z: a.z }; }
    return { text: n.step, done, at };
  });
  const met = steps.filter((x) => x.done).length;
  const open = met === steps.length;
  if (open) steps.push({ text: 'Fly through the Jump Gate', done: false, at: { name: 'Jump Gate', x: b.lane.x, z: b.lane.z } });
  const s = w.ship;
  const places = (b.areas ?? [])
    .filter((a) => !w.flags.has(poiFlag(a.script)))
    .map((a) => ({ name: b.port && a.x === b.port.x && a.z === b.port.z ? a.name : a.word, x: a.x, z: a.z }))
    .sort((p, q) => dhypot(p.x - s.x, p.z - s.z) - dhypot(q.x - s.x, q.z - s.z));
  return { steps, now: steps.find((x) => !x.done) ?? null, met, of: hub.needs.length, open, places };
}

/** Where a point lies from the ship, in degrees clockwise from dead ahead (0 ahead, 90 starboard, 180 astern). */
export function bearing(w: World, x: number, z: number): number {
  const s = w.ship, dx = x - s.x, dz = z - s.z;
  const fwd = dx * dcos(s.heading) - dz * dsin(s.heading);
  const right = dx * dsin(s.heading) + dz * dcos(s.heading);
  return (datan2(right, fwd) * 180) / Math.PI;
}
