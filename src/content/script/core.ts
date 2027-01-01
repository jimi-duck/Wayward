import type { Row } from '../../sim/script';
import { ADA, CORE_CATCHUP, CORE_MET } from '../story';
import { after, card, flag, free } from './kit';

// ── ADA-1, the ship's Warden core ─────────────────────────────────────────
// Every line she says on the road, in road order, so her voice can be read in
// one place (sentient-ship plan, owner 2026-11-27: https://claude.ai/artifact/HciUREW2H4EuAeg434Wp86).
// She flew this hull with Ada Aster for twenty years, then sat five years shut in under
// Kellern's lock, watching, until Ned's reboot gave the ship back to her.
//
// Her voice: plain and dry, kind underneath; "I", sentence case, contractions
// (never capitals, which are the Voice's); "Juno", never "pilot"; 20 words a
// line at most, two a stop at most, never in a fight and never before the
// stop's own card. About one line in three is a memory that serves no plot.
// She never names a button, and every rule she mentions is also on the HUD.
// Her habit changes over the road: "Ada used to say…", then "I used to
// think…", then "I don't think Ada would agree with me."

/** What the first Sentinel kept (content/story.ts sentinel_covenant says it). */
export { CORE_FIRST } from '../story';
/** ADA-1 as the first relay's waves come for it (owner's copy, 28 November 2026). */
export const CORE_SHIPS = '“Company. That’s Custody: government police, with warships. They’ve seen the Sentinel waking up. Stay close, Juno. We’re nearly there.”';

/** Set when Juno let her rest at the Seam (the old implant's flag): she says nothing after it. */
export const RESTING = 'implant_burned';

/** A flavour line of hers: dropped rather than played late (sim/script.ts `stale`). */
export const CORE_STALE = 150;

/** A small memory of hers after a relay wakes: flavour, so dropped if the stop is too busy to hear it. */
const memory = (id: string, stop: string, relayRow: string, text: string, extra: Partial<Row> = {}): Row =>
  core(id, stop, after(relayRow, 4), text, { stale: CORE_STALE, ...extra });

/** A line of hers on the road. */
export const core = (id: string, stop: string, on: Row['on'], text: string, extra: Partial<Row> = {}): Row =>
  ({ id, stop, on, do: { radio: { from: ADA, caller: 'core', text } }, ...extra });

export const CORE_ROWS: Row[] = [
  // ── Act II · the Reach: alone, and out of practice. Sam is still the warm voice; she speaks after him, one line a stop ──
  // Northfold: the lead the old letter used to give, then the ghost
  core('nf_core_ilse', 'northfold', free(8), '“Ada had a partner on watch, the night the gates shut. Ilse Marrow. If she’s still with us, Juno, she’ll be at Halden’s Reach. She’ll know what really happened.”'),
  core('nf_core_ghost', 'northfold', after('nf_sam_g1', 3), '“That’s not a Sentinel, Juno. Something’s out there, and it’s keeping its distance.”', { stale: CORE_STALE }),
  // (Halden's Reach: Ilse half remembered, as the Sentinel plays the night back: content/echoes.ts)
  // Tallyhouse: the initials, then the logs
  core('ml_core_lc', 'marlow', after('ml_sam_1', 4), '“L. C. Ada only ever said they were good with people. She didn’t mean it nicely. I never found out who it was. Somebody further out must know.”', { if: { has: ['clue_order_sig'] }, stale: CORE_STALE }),

  // (the Narrows, her old watch, is told by its own Sentinel: narrows.ts nr_sentinel)

  // ── Act II · the Marches and the Belt: remembering (her first line was Wake's, which is folded into Kessel Hold). Sam is gone, so she is the voice aboard; the Belt holds Ada's death ──
  core('mw_core', 'm_kessel', free(45), '“No Sam out here, Juno. Just me. I’d been on my own five years before you turned up, so I’m a bit rusty at company. Bear with me.”', { stale: CORE_STALE }),
  // (a gate relay gives back Ada's note and the record, a Wall row. Her own memory of it was a line after every one of them: owner, 1 January
  // 2027, one or two lines of hers in a system)
  core('bk_core_cutter', 'b_kessler', after('bk_wall', 4), '“That was her other ship. She died out here, Juno. I kept thinking she’d come back for me.”'),

  // ── the Drift Deep and the Breaker Yards: questioning. "Ada used to say" turns into "I used to think" ──
  core('dm_core_jam', 'd_lantern', { on: 'near', site: 'mast', within: 450 }, '“That’s not static. That’s something in the rocks, singing. The Sentinel here can’t hear a thing over it.”', { stale: CORE_STALE, until: 'relay_d_lantern', if: { not: ['friend_ossie'] } }),
  core('sd_core_doris', 'slowdoor', after('sd_heard', 2), '“Maud. Arthur. Doris. Oh, you clever old thing. She’s a Sentinel, Juno. Twenty-five years on the night shift.”', { big: true }),
  // Keelberth: she carries Sam's voice down the relays she woke (his card follows), then the thirsty relay
  core('yk_core_voice', 'y_keel', free(2), '“Juno, the Sentinels we woke are chatting to each other again. They can pass calls along now. Somebody’s asking for you.”'),
  core('yk_core_tank', 'y_keel', after('yk_relay_say', 4), '“This one drinks Cyrite when it wakes up. Keep some on board.”', { stale: CORE_STALE }),

  // ── the Free Ports: what Ada was afraid of ──
  core('fm_core_dark', 'f_mirren', flag('relay_dark_f_mirren'), '“I used to think Ada was always right about Sentinels. Leave it dark.”', { stale: CORE_STALE }),

  // ── Act III · the Hollows: her own ──
  // She answers the Kestrel's survivor at Hollowforge (legs.ts hf_core_cost: it was said at the Tollgate, over the jump)
  // (her question to Juno is at the Last Toll: legs.ts se_implant)

  // ── Act III · the Last Lanes and the Threshold: the network opens ──
  core('ll_core_chorus', 'l_toll', after('lt_winnie', 2), '“I spent so long watching the universe go by. I’d forgotten what being part of it felt like.”', { if: { not: [RESTING] }, stale: CORE_STALE }),
  // (at the Threshold the First Sentinel has the last word: content/sentinels.ts FIRST_ASKS)

  // a save that read the grandmother's old letter before ADA-1 had a voice (meta/save.ts marks it on load): she says who she is, once, at the
  // first free moment on the road
  card('core_catchup', '*', free(8), 'story_core_catchup', { if: { has: [CORE_CATCHUP], not: [CORE_MET] } }),
];
