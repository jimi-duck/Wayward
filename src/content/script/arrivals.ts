import type { Row } from '../../sim/script';
import { after, arrive, flag, free, main, notice, objective, radio, relay, SAM, wall } from './kit';
import { core } from './core';
import { MEMORY } from '../sentinels';

// ── the arrivals: the road's gates, two to seven ───────────────────────────
// Every arrival has the same five steps (docs/overhaul/BEAT_MAP.md §0.3):
// approach, handshake at the relay mast, Ada's note, the answer, and the way
// on. The handshake and the note are main beats: the gate holds for them
// (sim/world.ts `gateHeld`). The handshake lights the relay (`relay_<gate>`,
// counted by sim/evidence.ts). The Narrows, the first, is in narrows.ts.
// She wakes the relay herself under fire (sim/uplink.ts), so the key is told in
// a fight too (`urgent`): the gate opens while Custody is still on her.

const handshake = (id: string, stop: string, reason: string): Row[] => [
  { id: `${id}_lit`, stop, on: relay(), wall: `relay_${stop}`, do: { notice: { tone: 'teal', headline: 'Warden key accepted', reason } }, main: true, urgent: true },
];

export const ARRIVAL_ROWS: Row[] = [
  // ── Arrival 2 · the Rift: flown, not read. The relay is broken; someone talks her through, or nobody does ──
  objective('ri_obj', 'rift', arrive(), 'Cross the Rift', 'no beacons'),
  radio('ri_wren_1', 'rift', free(4), 'Wren Saffi', 'miners', '“Juno, it’s Wren. Ma says you’re ours now. Follow my beacons, and don’t argue with the third one.”', { if: { has: ['wren_trust'] } }),
  radio('ri_wren_2', 'rift', after('ri_wren_1', 12), 'Wren Saffi', 'miners', '“Left of the big hull. That was the Ninefold. My parents flew her. Keep going.”'),
  radio('ri_wren_3', 'rift', after('ri_wren_2', 12), 'Wren Saffi', 'miners', '“Last one. Now you know the way, so you’re one of us. Sorry.”'),
  radio('ri_oduya', 'rift', free(8), 'Councillor Oduya', 'miners', '“Kessel Hold lit its rig lamps along the Rift. All of them. The council voted. It was close.”', { if: { has: ['oduya_rigs'] } }),
  notice('ri_blind', 'rift', free(4), 'amber', 'No guidance', 'fly the debris by eye', { if: { not: ['wren_trust', 'oduya_rigs'] } }),
  ...handshake('ri_hand', 'rift', 'the far Sentinel still answers'),
  main('ri_note', 'rift', after('ri_hand_lit', 2), 'warden_note_2', { wall: 'rec_turnaway' }),
  objective('ri_gate', 'rift', flag('warden_note_2'), 'Jump to Breakwater', 'Listen to the wrecks. One of them is mine.'),

  // ── Arrival 3 · the Scrapgate: the gate made of ships ──
  objective('sg_obj', 'scrapgate', arrive(), 'The Scrapgate', 'Built from Severance hulls'),
  radio('sg_plates', 'scrapgate', free(4), 'Dov Kessler', 'miners', '“Read the plates as you pass. These are the ships turned back the night the gates closed. We painted the names back on. Took us twelve years.”', { if: { has: ['kessler_met'] } }),
  // (the pickets' card opens as she comes up on the gate and says it: no notice says it again, as at the Breaker)
  ...handshake('sg_hand', 'scrapgate', 'a recording, not a note'),
  main('sg_note', 'scrapgate', after('sg_hand_lit', 2), 'warden_note_3', { wall: 'rec_keys' }),
  radio('sg_ilse', 'scrapgate', flag('warden_note_3'), 'Ilse Marrow', 'miners', '“‘Don’t lose it.’ I said that. Twenty-five years and she listened to me once.”', { if: { has: ['copy_warden'] } }),
  objective('sg_gate', 'scrapgate', flag('warden_note_3'), 'Jump to Longwater', 'Ask the Drift where the closures run.'),

  // ── Arrival 4 · the Slow Door: Calloway's offer, the motes, and what the gates were for. It opens with its Sentinel, like every other ──
  objective('sd_obj', 'slowdoor', arrive(), 'Reactivate the Sentinel', 'the door’s Sentinel still answers'),
  // (the motes are there to be seen, and ADA-1 names them as she comes up on the gate: content/hubs.ts GATE_RESIDENTS)
  objective('sd_hint', 'slowdoor', flag('resident_slowdoor_0'), undefined, 'Don’t fire. Let them pass.'),
  ...handshake('sd_hand', 'slowdoor', 'the door’s Sentinel still answers'),
  main('sd_note', 'slowdoor', after('sd_hand_lit', 2), 'warden_note_4', { wall: 'rec_ring' }),
  // the ring Ada drew is the old charts' answer: on the road they go in the file here
  wall('sd_charts', 'slowdoor', after('sd_note'), 'frag_charts'),
  notice('sd_view', 'slowdoor', after('sd_note', 20), 'white', 'Dead Sentinels', 'a curve across the whole sky'),
  objective('sd_gate', 'slowdoor', flag('warden_note_4'), 'Jump to Cutton', 'Find who built the gate breakers. The yards remember.'),

  // ── Arrival 5 · the Breaker: the machine itself ──
  objective('br_obj', 'breaker', arrive(), 'The Breaker', 'A gate breaker, still standing'),
  notice('br_serial', 'breaker', arrive(6), 'white', 'Hull serial', 'BY9-001 · the first one', { wall: 'saw_serial' }),
  // (no notice of the lockdown: its card opens as she comes up on the gate, content/legs.ts breaker_lockdown, and says it)
  ...handshake('br_hand', 'breaker', 'the first breaker’s gate is open'),
  // the work order's second route: the serial on this hull, with Sam's scarred hulls seen
  wall('br_serial_sig', 'breaker', flag('relay_breaker'), 'clue_sig_serial', { if: { has: ['hulls_seen'] } }),
  // Sam calls once this Sentinel is lit, the fight behind her and Ada's memory still to come. On arrival his call and the lockdown card came up
  // in the same second, and he chatted on over a warship (25 December 2026)
  radio('br_sam_b', 'breaker', flag('relay_breaker'), SAM[0], SAM[1], '“Juno, it’s Sam. Your Sentinels carry voices now, did you know that? Half of Cerro’s sat in my kitchen, listening to them.”', { cue: true }),
  main('br_note', 'breaker', after('br_hand_lit', 2), 'warden_note_5', { wall: 'rec_readings' }),
  objective('br_gate', 'breaker', flag('warden_note_5'), 'Jump to Saltquay', 'Find the room. The free ports kept the names.'),

  // ── Arrival 6 · the Tollgate: Calloway's damping field holds the gate (content/story.ts story_tollgate) ──
  // the relay answers as she arrives; without Mirren's list, Ada's room is the third proof, on the Wall before the field
  objective('tg_obj', 'tollgate', arrive(), 'The Tollgate', 'Calloway’s field · no guns, no jump'),
  { id: 'tg_hand', stop: 'tollgate', on: arrive(4), wall: 'relay_tollgate', do: { notice: { tone: 'teal', headline: 'Warden key accepted', reason: 'the Sentinel is inside her field' } } },
  // its Sentinel has had the order in its memory all along: what Juno is about to show Calloway
  radio('tg_sentinel', 'tollgate', after('tg_hand', 1), 'Gate Sentinel', 'sentinel', MEMORY.tollgate!, { until: 'field_dropped' }),
  wall('tg_room', 'tollgate', after('tg_hand'), 'forty_known', { if: { not: ['forty_held'] } }),
  main('tg_note', 'tollgate', flag('field_dropped'), 'warden_note_6', { wall: 'rec_minutes' }),
  // what Calloway says as Ada's memory closes comes first, then Brook: she is through the ring a quarter of a minute later
  radio('tg_cal', 'tollgate', flag('warden_note_6'), 'Governor Idris Calloway', 'calloway', '“Five years. He signed for five. Nobody ever told me that.”', { if: { has: ['field_talked'] }, cue: true }),
  // the midpoint reversal (fresh review plan, item 14): the Covenant she is waking bars armed warships from the lanes, and that
  // includes the escorts that kept the Thren off the convoys. Calloway's argument gets its weight; the swarms come oftener from here
  // (sim/world.ts ESCORTS_BARRED), and at Hollowforge she flies past the first train that went on alone (content/hubs.ts hf_kestrel)
  radio('tg_escort', 'tollgate', flag('warden_note_6'), 'Governor Idris Calloway', 'calloway', '“Your Sentinels turned back the Ninth Escort at Hollowforge. No warship crosses armed. The ore train it guarded went on alone. The Thren found it.”', { main: true, cue: true }),
  { id: 'tg_cost', stop: 'tollgate', on: after('tg_escort', 4), wall: 'escorts_barred', do: { notice: { tone: 'amber', headline: 'Escorts barred', reason: 'the Thren come oftener from here' } }, main: true },
  radio('tg_brook', 'tollgate', after('tg_cal', 3), 'Adam Brook', 'kellern', '“Halvard Brook was my grandfather. For my father, I said. It was for him too.”', { if: { has: ['brook_free'] } }),
  radio('tg_brook_b', 'tollgate', flag('warden_note_6'), 'Adam Brook', 'kellern', '“Halvard Brook was my grandfather. For my father, I said. It was for him too.”', { if: { has: ['brook_free'], not: ['field_talked'] } }),
  objective('tg_gate', 'tollgate', flag('warden_note_6'), 'Jump to Ashdeep', 'Go where the gates began. Ask what’s waiting there.'),

  // ── Arrival 7 · the Seam: the Voice is the relay. One scene at the mast (25 December 2026): it asks for the key as she comes near,
  // she wakes it, Ada's seventh memory opens, and Sam answers it from Cerro (content/legs.ts seam_sam). Before, it was four radio lines
  // and three cards in a system she crosses in under a minute, so most of it was heard at the Last Toll. ADA-1's question ("What am I
  // to you?") is asked there now, with Sam gone (content/script/legs.ts se_implant)
  objective('se_obj', 'seam', arrive(), 'Open the Seam', 'The Sentinel is awake'),
  main('se_voice', 'seam', { on: 'near', site: 'mast', within: 350 }, 'seam_voice'),
  { id: 'se_hand', stop: 'seam', on: relay(), wall: 'relay_seam', do: { notice: { tone: 'white', headline: 'Key received', reason: 'not by a Sentinel' } }, main: true, urgent: true },
  notice('se_map', 'seam', after('se_hand', 4), 'teal', 'Your readings fit', 'the ring’s centre is here', { if: { has: ['thread_survey_3'] }, wall: 'survey_map' }),
  main('se_note', 'seam', after('se_hand', 1), 'warden_note_7', { wall: 'rec_sealed' }),
  // the low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody
  main('se_sam', 'seam', after('se_note'), 'seam_sam'),
  objective('se_gate', 'seam', flag('warden_note_7'), 'Jump to Lastlight', 'The Threshold. The First Sentinel.'),
];

