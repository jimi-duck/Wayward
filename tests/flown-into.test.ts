import { describe, expect, it } from 'vitest';
import { meetAt } from '../src/content/hubs';
import { relayOf } from '../src/sim/breakout';
import { sortieDef } from '../src/sim/journey';
import { HUB_PICKS, journeyAtHub, type HubPick } from '../src/sim/skip';
import { World } from '../src/sim/world';
import { flyWorld } from '../tools/pilot';
import { STRAT } from '../tools/tour';

// ── a system flown into is the system a loaded game has ───────────────────
// The game keeps one world for as long as it is open, and moves it on to the next system (main.ts startSortie, World.restart). A test, and a
// loaded game, start a new one. So what only goes wrong on the way from one system to the next has to be looked for: Ma Saffi was 52 km from
// the dock at Kessel Hold, and eight when the game was closed and opened there (owner, 2 January 2027).

const start = (p: HubPick) => { const j = journeyAtHub(5000, undefined, p); return { mode: 'breakout', sortie: sortieDef(j), carry: j.carry } as const; };

/** How far everything that is laid out at the start is from where she comes in. */
function layout(w: World): Record<string, number> {
  const b = w.bk!, out: Record<string, number> = {};
  const add = (name: string, p: { x: number; z: number } | null | undefined): void => { if (p) out[name] = Math.round(Math.hypot(p.x - w.ship.x, p.z - w.ship.z)); };
  add('gate', b.lane); add('dock', b.port); add('Sentinel', relayOf(b)); add('meeting', meetAt(b.def.hub!, b));
  for (const a of b.areas ?? []) add(a.script, a);
  for (const s of b.sights ?? []) add(`sight ${s.id}`, s);
  for (const k of ['barge', 'den', 'market', 'gantry', 'thrSeed'] as const) add(k, w[k] as { x: number; z: number } | null);
  return out;
}

/** What a world is meant to take with it: its own clock, how often the bay's parts were dealt again, and the lines she never heard, for the log. */
const CARRIES = new Set(['time', 'bayDeal', 'unheard', 'logged']);

/** Every field of a world as something two of them can be compared by: its value, how many it holds, or only that it is there. */
const fields = (w: World): Record<string, unknown> => Object.fromEntries(Object.entries(w).filter(([k]) => !CARRIES.has(k)).map(([k, v]) => [k,
  v instanceof Set || v instanceof Map ? v.size : Array.isArray(v) ? v.length : v && typeof v === 'object' ? 'there' : v]));

describe('a system flown into', () => {
  for (const [i, pick] of HUB_PICKS.entries()) it(`is laid out as a loaded one is: ${pick}`, () => {
    const loaded = new World(77, start(pick)), flown = new World(77, start(HUB_PICKS[i ? i - 1 : 1]!));
    flown.ship.x = 4200; flown.ship.z = -2600;
    flown.restart(start(pick));
    const at = layout(loaded);
    expect(Object.keys(at).length).toBeGreaterThan(6);
    expect(layout(flown)).toEqual(at);
  });
  it('keeps nothing of the one before but what it means to', () => {
    const loaded = new World(77, start('kessel')), flown = new World(77, start('halden'));
    flyWorld(flown, 5, STRAT, { maxTime: 1800, breakout: true, policy: 'take', chase: true, linger: { cyrite: 45, secs: 180 }, visit: false });
    expect(flown.phase).toBe('over');
    flown.restart(start('kessel'));
    expect(fields(flown)).toEqual(fields(loaded));
  }, 60_000);
});
