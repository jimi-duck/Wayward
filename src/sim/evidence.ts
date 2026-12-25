import { GATES, LEG_RELAYS, REACH_RELAYS } from '../content/road';
import { count, THREADS } from './threads';

// ── what the flags add up to ──────────────────────────────────────────────
// Some of what the road reads is not one choice but several: how many relays
// are lit, how far each job thread has come, and whether the three proofs
// behind "Show the signature" are in the file by either of their routes
// (docs/overhaul/BEAT_MAP.md §2). The world keeps these as plain flags, set
// from the rest each step (sim/world.ts), so a script row, a card's line or
// an ending can read them like any other flag, and a save keeps nothing new.

/** The flag a road gate's handshake sets: its relay is lit. The Narrows' also sets `relay_broadcast`. */
export const relayFlag = (script: string) => `relay_${script}`;
const RELAY_FLAGS = GATES.map((g) => relayFlag(g.script));

/** Relays lit on the road. */
export function relaysLit(flags: ReadonlySet<string>): number {
  return RELAY_FLAGS.filter((f, i) => flags.has(f) || (i === 0 && flags.has('relay_broadcast'))).length;
}

/** Every Warden relay she has woken anywhere: the first system's, the road's gates' and the stops' own (content/road.ts). */
export function wardenRelays(flags: ReadonlySet<string>): number {
  const stops = [...Object.keys(REACH_RELAYS), ...Object.keys(LEG_RELAYS)].filter((s) => flags.has(relayFlag(s))).length;
  return relaysLit(flags) + stops + (flags.has('relay_first') ? 1 : 0);
}

/** Counted flags, rebuilt from the rest each time: `relays_<n>` and `thread_<thread>_<n>` for every n reached. */
const COUNTED = /^(relays_\d|thread_[a-z]+_\d)$/;

/**
 * Bring the flags that add up up to date, in place. Counted ones follow the count both ways (a thread can lose steps); the
 * proofs and the strike, once made, stay made.
 */
/** Off the road the Tollgate's three proofs are the three clues alone, as they always were. */
export const SIG_CLUES: ReadonlyArray<[string, string]> = [['clue_sig_reach', 'sig_paid'], ['clue_sig_yards', 'sig_built'], ['clue_sig_ports', 'sig_room']];

export function derive(flags: Set<string>): void {
  for (const f of [...flags]) if (COUNTED.test(f)) flags.delete(f);
  for (let n = 1, lit = relaysLit(flags); n <= lit; n++) flags.add(`relays_${n}`);
  for (const t of THREADS) for (let n = 1, c = count(flags, t.id); n <= c; n++) flags.add(`thread_${t.id}_${n}`);
  const has = (f: string) => flags.has(f);
  // the three proofs, each by either route: who was paid, who built the breakers, who was in the room
  if (has('clue_sig_reach') || has('frag_order')) flags.add('sig_paid');
  if (has('clue_sig_yards') || has('clue_sig_serial')) flags.add('sig_built');
  if (has('clue_sig_ports') || has('forty_held') || has('forty_known')) flags.add('sig_room');
  // who still stands with her at the Threshold (content/waves.ts ALLIES): a last job done against them, at the Last Toll, and they stay away.
  // Pike's last run, done, is enough for the Quiet Line on its own: his card says as much
  const stands = (flag: string, on: boolean) => { if (on) flags.add(flag); else flags.delete(flag); };
  stands('line_stands', (has('thread_line_2') || has('job_dead_drop_won')) && !has('job_dead_drop_tell'));
  stands('drift_stands', has('drift_walked') && !has('job_drift_cache_won') && !has('job_drift_cache_winch'));
  // the strike holds if she stood with the crews and Hester's people were enough to come
  if (has('crews_stood') && has('thread_crews_3')) flags.add('strike_held');
}
