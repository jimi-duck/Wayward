import { wallView } from './wall';
import type { RegionSet } from '../content/regions';

// ── the story so far: the pause card's page that says what the game is about (owner, 11 December 2026; docs/LORE.md) ──
// The world in three lines, the Sentinels she has woken (and the next asleep), what she knows, and who is after her.
// Plain data for ui/sofar.ts; no Three.js here.

/** The network in the order the road reaches it: the first gate, then each region's hub and its gate. */
export const NETWORK: readonly string[] = ['first', 'halden', 'narrows', 'm_kessel', 'rift', 'b_kessler', 'scrapgate', 'slowdoor', 'breaker', 'tollgate', 'seam', 'threshold'];

export type SentinelState = 'awake' | 'dark' | 'asleep';

export interface SoFar {
  world: string[];
  /** The Sentinels reached, and the next one still asleep. */
  sentinels: Array<{ script: string; name: string; state: SentinelState }>;
  awake: number;
  of: number;
  /** What she knows: the found rows' one line each, latest first (at most four). */
  known: string[];
  lead: string;
  hunters: string[];
}

export function sentinelState(script: string, flags: ReadonlySet<string>): SentinelState {
  const key = `relay_${script}`;
  if (flags.has(`${key}_forced`)) return 'dark';
  if (flags.has(key) || (script === 'narrows' && flags.has('relay_broadcast'))) return 'awake';
  return 'asleep';
}

export function storySoFar(flags: Iterable<string>, name: (script: string) => string, at: number, set: RegionSet = 'eight'): SoFar {
  const have = new Set(flags);
  const met = have.has('core_met');
  const world = [
    'Seventy years ago the Continuance locked the outer Jump Gates. It said the Krail had run out. It hadn’t.',
    'Every gate has a Sentinel, built to keep the lanes open to every peaceful ship. The Wardens switched them to the Continuance’s orders.',
    met ? 'Your grandmother was one of those Wardens. Her ship, and her keys, are yours now. Wake the Sentinels.'
      : 'You haul Cyrite for Kellern. You were born in Cerro, and you’re not allowed to leave.',
  ];
  const sentinels: SoFar['sentinels'] = [];
  for (const script of NETWORK) {
    const state = sentinelState(script, have);
    sentinels.push({ script, name: name(script), state });
    if (state === 'asleep') break;
  }
  const awake = NETWORK.filter((s) => sentinelState(s, have) !== 'asleep').length;
  const wall = wallView(have, at, set);
  const known = wall.rows.filter((r) => r.found).map((r) => r.item.proves).reverse().slice(0, 4);
  const hunters: string[] = [];
  if (have.has('ship_stolen')) hunters.push('Custody, for the stolen hauler');
  if ([...have].some((f) => f.startsWith('calloway_'))) hunters.push('Idris Calloway, Custody captain. Her father signed the order.');
  if (have.has('lease_broken')) hunters.push('Kellern Recovery, for the debt');
  return { world, sentinels: met ? sentinels : [], awake, of: NETWORK.length, known, lead: wall.lead, hunters };
}
