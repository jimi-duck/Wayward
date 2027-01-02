import type { Row } from '../../sim/script';
import { after, arrive, flag, free, main, notice, objective, radio, relay, SAM, wall } from './kit';
import { MEMORY, sentinelFrom } from '../sentinels';

// ── the arrivals: the road's gates, two to seven ───────────────────────────
// The short systems between the big ones: one scene, then out (owner, 1 January 2027). She wakes the Sentinel, the way out has its moment (a
// checkpoint, the Governor), and the piece of Ada's story that Sentinel kept is the page she reads as she leaves (content/memories.ts,
// sim/world.ts `pagePending`). Until then it was a card, and opened over the fight a moment after the Sentinel woke.
// The handshake is a main beat: the gate holds for it (sim/world.ts `gateHeld`). It lights the relay (`relay_<gate>`, counted by
// sim/evidence.ts). The Narrows, the first, is in narrows.ts.
// She wakes the relay herself under fire (sim/uplink.ts), so the key is told in a fight too (`urgent`): the gate opens while Custody is
// still on her. The goal's small line never quotes what Ada wrote: she has not read it yet.

/** Seconds after Ada's plan is read that Sam rings, unless she is at the ring by then. */
export const SAM_RINGS = 14;

const handshake = (id: string, stop: string, reason: string): Row[] => [
  { id: `${id}_lit`, stop, on: relay(), wall: `relay_${stop}`, do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason } }, main: true, urgent: true },
];

export const ARRIVAL_ROWS: Row[] = [
  // ── Arrival 2 · the Rift: flown, not read. The relay is broken; someone talks her through, or nobody does ──
  objective('ri_obj', 'rift', arrive(), 'Cross the Rift', 'no beacons, so fly by eye'),
  // (the first thing said, and the checkpoint waits for it: in a lull, it came after the fight and told her the way she had already been; 1 January 2027)
  radio('ri_wren_1', 'rift', arrive(4), 'Wren Saffi', 'miners', '“Juno, it’s Wren. I’ve left you some beacons. Go left of the big wreck. That one’s my mum and dad’s. Don’t stop, just say hello from me.”', { cue: true, until: 'relay_rift', if: { has: ['wren_trust'] } }),
  radio('ri_oduya', 'rift', arrive(4), 'Councillor Oduya', 'miners', '“That’s us, lighting your way. Every lamp on every rig. The council had to vote on it. It was close.”', { cue: true, until: 'relay_rift', if: { has: ['oduya_rigs'], not: ['wren_trust'] } }),
  notice('ri_blind', 'rift', free(4), 'amber', 'No beacons', 'find your own way through', { if: { not: ['wren_trust', 'oduya_rigs'] } }),
  ...handshake('ri_hand', 'rift', 'the Sentinel’s waking up'),
  objective('ri_gate', 'rift', flag('relay_rift'), 'Jump to Breakwater', 'the gate is open'),

  // ── Arrival 3 · the Scrapgate: the gate made of ships ──
  objective('sg_obj', 'scrapgate', arrive(), 'The Scrapgate', 'made out of wrecked ships'),
  radio('sg_plates', 'scrapgate', free(4), 'Dov Kessler', 'miners', '“Read the names as you go past, Juno. That gate’s built out of the ships they turned back. We painted every name back on. Took us twelve years.”', { if: { has: ['kessler_met'] } }),
  // (the pickets' card opens as she comes up on the gate and says it: no notice says it again, as at the Breaker)
  ...handshake('sg_hand', 'scrapgate', 'the Sentinel’s waking up'),
  objective('sg_gate', 'scrapgate', flag('relay_scrapgate'), 'Jump to Longwater', 'the gate is open'),

  // ── Arrival 4 · the Slow Door: all about Doris. She tells Juno her secret on the way in, while it is quiet (truth.ts sd_heard), and what the
  // gates were for is the page on the way out. (Calloway's offer of a clean name was here: it is in her first call now, at the Narrows) ──
  objective('sd_obj', 'slowdoor', arrive(), 'Reactivate the Sentinel', 'little Thren, all over the gate'),
  // (the motes on the gate are there to be seen: content/hubs.ts GATE_RESIDENTS. They leave a quiet ship alone)
  ...handshake('sd_hand', 'slowdoor', 'the Sentinel’s waking up'),
  // the ring is the old charts' answer: on the road they go in the file here, if Ossie's map has not put them there
  wall('sd_charts', 'slowdoor', flag('relay_slowdoor'), 'frag_charts'),
  objective('sd_gate', 'slowdoor', flag('relay_slowdoor'), 'Jump to Cutton', 'the gate is open'),

  // ── Arrival 5 · the Breaker: the machine itself ──
  objective('br_obj', 'breaker', arrive(), 'The Breaker', 'one of the machines that shut the gates'),
  wall('br_serial', 'breaker', arrive(6), 'saw_serial'),
  // (no notice of the lockdown: its card opens as she comes up on the gate, content/legs.ts breaker_lockdown, and says it)
  ...handshake('br_hand', 'breaker', 'the breaker’s gate is open'),
  // the work order's second route: the serial on this hull, with Sam's scarred hulls seen
  wall('br_serial_sig', 'breaker', flag('relay_breaker'), 'clue_sig_serial', { if: { has: ['hulls_seen'] } }),
  // Sam calls once this Sentinel is lit, the fight behind her. On arrival his call and the lockdown card came up in the same second, and he
  // chatted on over a warship (25 December 2026)
  radio('br_sam_b', 'breaker', flag('relay_breaker'), SAM[0], SAM[1], '“Sam again! I’ve got half of Cerro round at mine, listening to your Sentinels. I’ve run out of mugs. Keep going, will you? This is brilliant.”', { cue: true }),
  objective('br_gate', 'breaker', flag('relay_breaker'), 'Jump to Saltquay', 'the gate is open'),

  // ── Arrival 6 · the Tollgate: Calloway's damping field holds the gate (content/story.ts story_tollgate) ──
  // the relay answers as she arrives; without Mirren's list, what Norman has is the third proof, on the Wall before the field
  objective('tg_obj', 'tollgate', arrive(), 'The Tollgate', 'Calloway’s field · no guns, no jump'),
  wall('tg_hand', 'tollgate', arrive(4), 'relay_tollgate'),
  // who L. C. is, the one new thing here: its Sentinel has had the order in its memory all along. First thing said, and her card waits for it
  // (sim/floor.ts `cueing`): behind a notice that the key had worked, it came after she had met his daughter, or never (1 January 2027)
  radio('tg_sentinel', 'tollgate', after('tg_hand', 1), sentinelFrom('tollgate'), 'sentinel', MEMORY.tollgate!, { wall: 'clue_sig_ports', cue: true, until: 'field_dropped' }),
  wall('tg_room', 'tollgate', after('tg_hand'), 'forty_known', { if: { not: ['forty_held'] } }),
  // the midpoint reversal (fresh review plan, item 14): the Promise she is waking bars armed warships from the lanes, and that
  // includes the escorts that kept the Thren off the convoys. The swarms come oftener from here (sim/world.ts ESCORTS_BARRED), and at
  // Hollowforge she flies past the first train that went on alone (content/hubs.ts hf_kestrel): that is where she is told. (Calloway rang to
  // say it here until 1 January 2027, with two or three others, over the jump.)
  wall('tg_cost', 'tollgate', flag('field_dropped'), 'escorts_barred', { main: true }),
  objective('tg_gate', 'tollgate', flag('field_dropped'), 'Jump to Ashdeep', 'her field is down'),

  // ── Arrival 7 · the Seam: the Voice is the relay. One scene at the mast (25 December 2026): it asks for the key as she comes near,
  // she wakes it, and Ada's plan opens as it says yes, before the gate opens and Custody come: the one memory read in the system, not on the
  // way out of it. Then, as she leaves, Sam answers it from Cerro (content/legs.ts seam_sam). ADA-1's question ("What am I to you?") is asked
  // at the Last Toll, with Sam gone (content/script/legs.ts se_implant)
  objective('se_obj', 'seam', arrive(), 'Open the Seam', 'The Sentinel is awake'),
  main('se_voice', 'seam', { on: 'near', site: 'mast', within: 350 }, 'seam_voice'),
  { id: 'se_hand', stop: 'seam', on: relay(), do: { wall: 'relay_seam' }, main: true, urgent: true },
  wall('se_map', 'seam', after('se_hand', 4), 'survey_map', { if: { has: ['thread_survey_3'] } }),
  main('se_note', 'seam', flag('relay_seam_trusted'), 'warden_note_7', { wall: 'rec_sealed' }),
  // (forced, it says nothing first: the plan is what she finds in it once it is open)
  main('se_note_forced', 'seam', after('se_hand', 1), 'warden_note_7', { wall: 'rec_sealed', if: { not: ['relay_seam_trusted'] } }),
  wall('se_read', 'seam', flag('warden_note_7'), 'plan_read'),
  // the low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody. It had opened the moment the note closed: he rings
  // as she goes, with the plan sunk in, and at the ring if she is there first (sim/script.ts nextAtGate)
  main('se_sam', 'seam', after('se_read', SAM_RINGS), 'seam_sam'),
  objective('se_gate', 'seam', flag('warden_note_7'), 'Jump to Lastlight', 'Reach the last gate, and wake the First Sentinel'),
];

