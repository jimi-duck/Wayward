import type { Row } from '../../sim/script';
import { flag, free, radio } from './kit';

// ── Continuance Public Service ─────────────────────────────────────────────
// The regime's own voice on the road (docs/archive/STORY_DIRECTION.md §6): short,
// official, plausible broadcasts, each a lie about the gates that one of Ada's
// memories later disproves (the shortage, the lost ships, the rescue).
// At most one a stop, never at a breather or the start, and flavour: a
// broadcast that has waited too long for a quiet sky is dropped (`stale`), so
// it never holds a stop or a gate. A few change as Juno acts.

export const CPS = 'Government broadcast';
const OFFICE = 'office';
/** Seconds a broadcast may wait for a free sky before it is dropped. */
const STALE = 150;

const say = (id: string, stop: string, text: string, extra: Partial<Row> = {}): Row =>
  radio(id, stop, free(25), CPS, OFFICE, text, { stale: STALE, ...extra });
const when = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}): Row =>
  radio(id, stop, flag(f), CPS, OFFICE, text, { stale: STALE, ...extra });

export const BROADCAST_ROWS: Row[] = [
  // ── the Reach: the core's own band ──
  say('cps_northfold', 'northfold', '“The outer Jump Gates stay closed while the Thren are about. If you don’t have a Charter, stay in your home system. Thank you for your patience.”'),
  say('cps_halden', 'halden', '“A stolen ore ship is on the run. Its pilot still owes the company money. Report any unregistered ships.”'),
  say('cps_marlow', 'marlow', '“Kellern Mining reports record output. Gate safety work continues. The outer gates will reopen when it’s safe.”'),
  say('cps_branford', 'branford', '“Warning: an unregistered ship is interfering with Gate Sentinels. Machines that think for themselves are how we lost Varo. Keep clear, and tell Custody.”'),
  when('cps_brook_taken', 'halden', 'brook_taken', '“Kellern clerk Adam Brook has been arrested for fraud. His family is also being investigated.”'),
  when('cps_brook_free', 'halden', 'brook_free', '“A Custody transport was attacked in Halden’s Reach. Juno Aster is wanted for questioning.”'),
  say('cps_ledger', 'copperline', '“We are aware of claims about Kellern’s accounts. The documents are fake. Do not share them.”', { if: { has: ['frag_ledger'] } }),

  // ── the Marches: the relays she woke carry the core's band out ──
  // (Thane's own two were at Wake and Duarte Harbour, folded into the hubs: he speaks in the Belt and at Yard Nine now, before the Last Toll)
  say('cps_wake', 'b_kessler', '“This is Commissioner Thane, speaking for the government. Juno Aster is armed and dangerous. Do not help her.”'),
  say('cps_kessel', 'm_kessel', '“The trouble at Kessel Hold is over. Custody acted to restore order. Claims that our ships attacked the rigs are false. The gates stay closed for your safety.”'),
  say('cps_tamsin', 'm_tamsin', '“There is a bounty on the stolen hauler OB-7731-A. Bring her in alive. The gates she opens are not safe.”'),

  // ── the Salvage Belt ──
  say('cps_exchange', 'b_exchange', '“Wreckage from the night of the lockdown is government property. Flight records are sealed, for the comfort of families.”'),
  say('cps_kiln', 'b_kiln', '“No ship was turned away from the Narrows. Every ship lost that night was lost to the Thren.”'),

  // ── the Drift Deep ──
  say('cps_ferry', 'd_ferry', '“Thren attacks are rising. Working Sentinels attract them. If you see a Sentinel with its lights on, tell Custody at once.”'),
  say('cps_still', 'd_still', '“The managers at Stillwater have been safely evacuated. Workers without a Charter are to stay at their posts.”'),

  // ── the Breaker Yards ──
  say('cps_nine', 'y_nine', '“Yard Nine builds the ships that keep our gates safe. Every worker there is proud to serve. Work hard, and one day you too could earn a Charter.”'),

  // ── the Free Ports ──
  when('cps_duarte', 'y_nine', 'orders_all', '“Commissioner Thane again. Juno Aster’s so-called evidence is fake. I’ll prove it, on every channel.”'),
  say('cps_gilt', 'f_gilt', '“No ship was ever fired on at a gate. Yard Nine’s records are complete. Any recording that says otherwise is a fake.”'),

  // ── the Hollows: the band thins out ──
  say('cps_forge', 'h_forge', '“Signal weak. Public Service cannot be guaranteed beyond this point. Turn back. Turn back.”'),

  // ── the Last Lanes ──
  say('cps_toll', 'l_toll', '“Commissioner Thane. The terrorist Aster is close to the last gate. If she opens it, whatever comes through is on her.”'),
];
