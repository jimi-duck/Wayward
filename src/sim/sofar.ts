import { wallView } from './wall';
import type { RegionSet } from '../content/regions';

// ── the story so far: the pause card's page that says what the game is about (owner, 11 December 2026; docs/LORE.md) ──
// The world in three lines, the Sentinels she has woken (and the next asleep), what she knows, and who is after her.
// Plain data for ui/sofar.ts; no Three.js here.

/** The network in the order the road reaches it: the first gate, then each region's hub and its gate. */
export const NETWORK: readonly string[] = ['first', 'halden', 'narrows', 'm_kessel', 'rift', 'b_kessler', 'scrapgate', 'd_lantern', 'slowdoor', 'y_nine', 'breaker', 'tollgate', 'h_forge', 'seam', 'l_toll', 'threshold'];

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

/**
 * What the last Sentinel she reached passed down the line about her, before `here`: she told it the truth, or forced it dark.
 * Null when the only one behind her is the first gate (its Covenant said it already) or none.
 */
export function passedWord(here: string, flags: ReadonlySet<string>): 'trusted' | 'forced' | null {
  const at = NETWORK.indexOf(here);
  for (let i = (at < 0 ? NETWORK.length : at) - 1; i >= 0; i--) {
    const st = sentinelState(NETWORK[i]!, flags);
    if (st === 'dark') return 'forced';
    if (st === 'awake') return NETWORK[i] === 'first' ? null : 'trusted';
  }
  return null;
}

export function storySoFar(flags: Iterable<string>, name: (script: string) => string, at: number, set: RegionSet = 'eight'): SoFar {
  const have = new Set(flags);
  const met = have.has('core_met');
  const world = [
    'Twenty-five years ago the Continuance locked the outer Jump Gates. It blamed a gate mind for the swarm at Varo. It lied.',
    'Every gate has a Sentinel, built to keep the gates open to everyone and maintain the peace. The Continuance got the Wardens to override and lock them down.',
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
  // (L. C. is her father only once Juno has read it: on Mirren's list, or in the minutes at the Tollgate)
  const father = ['clue_sig_ports', 'warden_note_6', 'sig_used'].some((f) => have.has(f));
  if ([...have].some((f) => f.startsWith('calloway_'))) hunters.push(father ? 'Governor Idris Calloway. Her father signed the order.' : 'Governor Idris Calloway, for the gates you’ve opened');
  if (have.has('lease_broken')) hunters.push('Kellern Recovery, for the debt');
  return { world, sentinels: met ? sentinels : [], awake, of: NETWORK.length, known, lead: wall.lead, hunters };
}
