import type { Row } from '../../sim/script';
import { flag, free, radio } from './kit';

// ── Continuance Public Service ─────────────────────────────────────────────
// The regime's own voice on the road (docs/archive/STORY_DIRECTION.md §6): short,
// official, plausible broadcasts, each a lie about the gates that one of Ada's
// memories later disproves (the shortage, the lost ships, the rescue).
// At most one a stop, never at a breather or the start, and flavour: a
// broadcast that has waited too long for a quiet sky is dropped (`stale`), so
// it never holds a stop or a gate. A few change as Juno acts.

export const CPS = 'Continuance Public Service';
const OFFICE = 'office';
/** Seconds a broadcast may wait for a free sky before it is dropped. */
const STALE = 150;

const say = (id: string, stop: string, text: string, extra: Partial<Row> = {}): Row =>
  radio(id, stop, free(25), CPS, OFFICE, text, { stale: STALE, ...extra });
const when = (id: string, stop: string, f: string, text: string, extra: Partial<Row> = {}): Row =>
  radio(id, stop, flag(f), CPS, OFFICE, text, { stale: STALE, ...extra });

export const BROADCAST_ROWS: Row[] = [
  // ── the Reach: the core's own band ──
  say('cps_northfold', 'northfold', '“Chartered citizens: the outer Jump Gates stay closed while the Thren swarms roam. Contract residents, remain in your home system. Thank you for your patience.”'),
  say('cps_halden', 'halden', '“A stolen ore hauler is on the run. Its pilot is wanted under a company contract. Report any unregistered ships.”'),
  say('cps_marlow', 'marlow', '“Kellern Mining reports record output. Gate safety work continues. The outer gates will reopen when it’s safe.”'),
  say('cps_branford', 'branford', '“Warning: an unregistered ship is tampering with Gate Sentinels. Their independent decisions helped start the Border Wars. Keep clear and report any contact to Custody.”'),
  when('cps_brook_taken', 'halden', 'brook_taken', '“Kellern clerk Adam Brook has been arrested for fraud. His family is also being investigated.”'),
  when('cps_brook_free', 'halden', 'brook_free', '“A Custody transport was attacked in Halden’s Reach. Juno Aster is wanted for questioning.”'),
  say('cps_ledger', 'copperline', '“We are investigating claims that Kellern’s accounts have been falsified. Do not share unverified documents.”', { if: { has: ['frag_ledger'] } }),

  // ── the Marches: the relays she woke carry the core's band out ──
  // (Thane's own two were at Wake and Duarte Harbour, folded into the hubs: he speaks in the Belt and at Yard Nine now, before the Last Toll)
  say('cps_wake', 'b_kessler', '“This is Commissioner Aurel Thane, Office of Public Record. Juno Aster is armed and dangerous. Do not assist her.”'),
  say('cps_kessel', 'm_kessel', '“The Kessel Hold incident is over. Custody acted to restore order. Claims that government ships attacked civilian rigs are false. The gates remain closed for your safety.”'),
  say('cps_tamsin', 'm_tamsin', '“A bounty stands on the stolen hauler OB-7731-A. Bring her in alive. The gates she opens are not safe.”'),

  // ── the Salvage Belt ──
  say('cps_exchange', 'b_exchange', '“Salvage from the Severance is Continuance property. Wreck records are sealed for the comfort of families.”'),
  say('cps_kiln', 'b_kiln', '“No ship was turned away from the Narrows. Every vessel lost that night was lost to the Thren.”'),

  // ── the Drift Deep ──
  say('cps_ferry', 'd_ferry', '“Thren swarms are rising. Active Sentinels draw them in. Travel with an armed escort and report any lit Sentinel to Custody.”'),
  say('cps_still', 'd_still', '“Stillwater’s Chartered management has been evacuated safely. Bonded crews are instructed to remain at their posts.”'),

  // ── the Breaker Yards ──
  say('cps_nine', 'y_nine', '“Yard Nine builds the escorts that keep the network safe. Every Bonded hand here is proud to serve. Merit Grants remain open to all.”'),

  // ── the Free Ports ──
  when('cps_duarte', 'y_nine', 'orders_all', '“Commissioner Thane. Juno Aster’s so-called file is a forgery. I will prove it, on every band.”'),
  say('cps_gilt', 'f_gilt', '“No convoy was fired on at a gate. Yard Nine’s records are complete. Any recordings saying otherwise are forgeries.”'),

  // ── the Hollows: the band thins out ──
  say('cps_forge', 'h_forge', '“Signal degraded. Public Service cannot be guaranteed beyond this point. Turn back. Turn back.”'),

  // ── the Last Lanes ──
  say('cps_toll', 'l_toll', '“Commissioner Thane. The Scatter’s terrorist nears the last gate. If she opens it, what follows is on her.”'),
];
