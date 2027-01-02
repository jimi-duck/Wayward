import { wallView } from './wall';
import type { RegionSet } from '../content/regions';
import { ADAS_MEMORIES, memoryFlag, type MemoryDef } from '../content/memories';

// ── the story so far: the pause card's page that says what the game is about (owner, 11 December 2026; docs/LORE.md) ──
// The world in three lines, the Sentinels she has woken (and the next asleep), what she knows, Ada's notes, and who is after her.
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
  /** Ada's memories she has read (content/memories.ts), in order. */
  memories: MemoryDef[];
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
 * Null when the only one behind her is the first gate (it has said its piece already) or none.
 */
export function passedWord(here: string, flags: ReadonlySet<string>): 'trusted' | 'forced' | null {
  const last = lastReached(here, flags);
  return !last || last === 'first' ? null : sentinelState(last, flags) === 'dark' ? 'forced' : 'trusted';
}

/** The last Sentinel she reached before `here` (its stop script), or null. */
export function lastReached(here: string, flags: ReadonlySet<string>): string | null {
  const at = NETWORK.indexOf(here);
  for (let i = (at < 0 ? NETWORK.length : at) - 1; i >= 0; i--) if (sentinelState(NETWORK[i]!, flags) !== 'asleep') return NETWORK[i]!;
  return null;
}

/** Every Sentinel she woke without forcing it, in road order: the ones the First Sentinel hears (content/sentinels.ts rollCall). */
export const awakeSentinels = (flags: ReadonlySet<string>): string[] => NETWORK.filter((s) => sentinelState(s, flags) === 'awake');

export function storySoFar(flags: Iterable<string>, name: (script: string) => string, at: number, set: RegionSet = 'eight'): SoFar {
  const have = new Set(flags);
  const met = have.has('core_met');
  const world = [
    'Twenty-five years ago the government locked the Jump Gates. It blamed a Sentinel for the Thren at Varo. It lied.',
    'Every gate has a Sentinel: a machine that thinks, built to look after anyone who came through. The government locked them all down.',
    // (what Ada did is hers to tell, at the Narrows: content/memories.ts)
    met ? (have.has(memoryFlag(1)) ? 'Your gran, Ada, helped to do it, and spent the rest of her life being sorry. Her ship and her key are yours now. Wake the Sentinels.'
      : 'This ship was your gran’s, Ada Aster’s. So was the key that wakes them up. They’re both yours now. Wake the Sentinels.')
      : 'You haul Cyrite for Kellern Mining. You were born in Cerro, and you’re not allowed to leave.',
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
  if (have.has('ship_stolen')) hunters.push('Custody, the government’s police, for the stolen ship');
  // (L. C. is her father only once Juno knows it: Norman says so at the Tollgate, and Ada's minutes after him)
  const father = ['clue_sig_ports', 'warden_note_6', 'sig_used'].some((f) => have.has(f));
  if ([...have].some((f) => f.startsWith('calloway_'))) hunters.push(father ? 'Governor Calloway. Her father signed the order.' : 'Governor Calloway, for the gates you’ve opened');
  if (have.has('lease_broken')) hunters.push('Kellern Mining, for the debt');
  return { world, sentinels: met ? sentinels : [], awake, of: NETWORK.length, known, lead: wall.lead, memories: ADAS_MEMORIES.filter((m) => have.has(memoryFlag(m.n))), hunters };
}
