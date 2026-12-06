import type { Row } from '../../sim/script';
import { ADA, CORE_CATCHUP, CORE_MET } from '../story';
import { after, card, flag, free } from './kit';

// ── ADA-1, the ship's Warden core ─────────────────────────────────────────
// Every line she says on the road, in road order, so her voice can be read in
// one place (sentient-ship plan, owner 2026-11-27: https://claude.ai/artifact/HciUREW2H4EuAeg434Wp86).
// She flew this hull with Ada Aster for decades, then sat shut in under
// Kellern's lock, watching, until Ned's reboot gave the ship back to her.
//
// Her voice: plain and dry, kind underneath; "I", sentence case, contractions
// (never capitals, which are the Voice's); "Juno", never "pilot"; 20 words a
// line at most, two a stop at most, never in a fight and never before the
// stop's own card. About one line in three is a memory that serves no plot.
// She never names a button, and every rule she mentions is also on the HUD.
// Her habit changes over the road: "Ada used to say…", then "I used to
// think…", then "I don't think Ada would agree with me."

/** Her first words back on the network, as the first relay wakes (sim/relaywake.ts): the record the old letter used to carry. */
export const CORE_FIRST = '“I’m receiving an old report. This is from before the Jump Gates went dark. Krail reserves… Ninety-four per cent. There was no shortage, Juno. The Continuance knew.”';
/** ADA-1 as the first relay's waves come for it (owner's copy, 28 November 2026). */
export const CORE_SHIPS = '“I’m detecting incoming ships. They’ve noticed the Sentinel coming back online. Juno, hold position. We need to finish the connection before they shut it down!”';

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
  core('nf_core_ilse', 'northfold', free(8), '“Ada had a watch partner the night the gates went dark. Ilse Marrow. If she’s still alive, Juno, she’ll be at Halden’s Reach. She’ll know what really happened.”'),
  core('nf_core_ghost', 'northfold', after('nf_sam_g1', 3), '“That isn’t a Sentinel echo, Juno. I know what those look like. Something is out there, and it’s keeping its distance.”', { stale: CORE_STALE }),
  // Halden's Reach: Ilse half remembered, then the engine
  core('hr_core_ilse', 'halden', after('hr_ada', 3), '“Ilse. She used to cheat at cards on the long watches. I remember her voice, but not her face. Kellern’s lock took more of my memory than I thought.”'),
  // Tallyhouse: the initials, then the logs
  core('ml_core_lc', 'marlow', after('ml_sam_1', 4), '“Ada used to say L. C. was good at their job. I still don’t know who L. C. is. There may be another clue in a Sentinel further out.”', { if: { has: ['clue_order_sig'] }, stale: CORE_STALE }),

  // ── the Narrows: her old watch. The key line plays in the fight (as Ada's note does); the tea after it ──
  core('nr_core_key', 'narrows', after('nr_key', 1), '“This was her post, Juno. I was here that night. I remember the gates going dark, one after another. Ada didn’t say a word.”'),

  // ── Act II · the Marches and the Belt: remembering. Sam is gone, so she is the voice aboard; the Belt holds Ada's death ──
  core('mw_core', 'm_wake', after('mw_edge', 4), '“No Sam past the Narrows, Juno. Just me. Seventy years these systems have been on their own, and so have I. I’m out of practice at company.”', { stale: CORE_STALE }),
  core('ri_core_adrift', 'rift', { on: 'near', site: 'mast', within: 300 }, '“It’s tumbling. Keep with it. I’ll keep talking.”', { stale: CORE_STALE }),
  // a gate relay gives back three things: Ada's note, the record (a Wall row, set by the note's row) and her own memory of it
  core('ri_core_note', 'rift', after('ri_note', 3), '“She says she never read the names out. She did. To me.”'),
  core('bk_core_cutter', 'b_kessler', after('bk_after', 4), '“This was her cutter. She died out here. I kept thinking she’d come back for the ship.”'),
  core('sg_core_note', 'scrapgate', after('sg_note', 3), '“She asked if I minded carrying them. Nobody had asked me anything before.”'),

  // ── the Drift Deep and the Breaker Yards: questioning. "Ada used to say" turns into "I used to think" ──
  core('dm_core_jam', 'd_lantern', after('dm_relay_say', 10), '“That isn’t static. Something’s singing over me.”', { stale: CORE_STALE }),
  core('sd_core_note', 'slowdoor', after('sd_note', 3), '“Ada used to say the fence kept people safe. I used to think she believed it.”'),
  // Keelberth: she carries Sam's voice down the relays she woke (his card follows), then the thirsty relay
  core('yk_core_voice', 'y_keel', free(2), '“Juno, the Sentinels we woke are talking to each other again. I can carry a voice down them now. Someone’s asking for you.”'),
  core('yk_core_tank', 'y_keel', after('yk_relay_say', 4), '“This one drinks Cyrite as it wakes. Keep some aboard.”', { stale: CORE_STALE }),
  core('br_core_note', 'breaker', after('br_note', 3), '“I checked her sums before she carried them in. They were right. That’s the worst part.”'),

  // ── the Free Ports: what Ada was afraid of ──
  core('fm_core_dark', 'f_mirren', flag('relay_dark_f_mirren'), '“I used to think Ada was always right about Sentinels. Leave it dark.”', { stale: CORE_STALE }),
  core('tg_core_note', 'tollgate', after('tg_note', 3), '“She was brave, Juno. But don’t mistake that for never being afraid.”'),

  // ── Act III · the Hollows and the Seam: her own ──
  // Hollowforge's loud relay is hers to tell now (legs.ts hf_relay_say speaks as ADA-1, a main line)
  // note 7, then her card (arrivals.ts se_implant waits on this line: it never goes stale)
  core('se_core_note', 'seam', flag('warden_note_7'), '“Ada was scared of what the Thren would answer. I’m not. I don’t think she’d agree with me.”'),

  // ── Act III · the Last Lanes and the Threshold: the network opens ──
  core('ll_core_chorus', 'l_lastlight', after('ll_relay', 4), '“I spent so long watching the universe go by. I’d forgotten what being part of it felt like.”', { if: { not: [RESTING] }, stale: CORE_STALE }),
  core('th_core_all', 'l_wane', after('th_relay', 3), '“That’s all of them. The whole network’s open. We finished it.”', { if: { has: ['implant_kept'] }, stale: CORE_STALE }),
  core('th_core_own', 'l_wane', after('th_relay', 3), '“That’s all of them. Whatever comes next, I’d like to see it.”', { if: { has: ['implant_rewritten'] }, stale: CORE_STALE }),

  // a save that read the grandmother's old letter before ADA-1 had a voice (meta/save.ts marks it on load): she says who she is, once, at the
  // first free moment on the road
  card('core_catchup', '*', free(8), 'story_core_catchup', { if: { has: [CORE_CATCHUP], not: [CORE_MET] } }),
];
