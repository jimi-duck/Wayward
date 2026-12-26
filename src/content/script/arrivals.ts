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
  { id: `${id}_lit`, stop, on: relay(), wall: `relay_${stop}`, do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason } }, main: true, urgent: true },
];

export const ARRIVAL_ROWS: Row[] = [
  // ── Arrival 2 · the Rift: flown, not read. The relay is broken; someone talks her through, or nobody does ──
  objective('ri_obj', 'rift', arrive(), 'Cross the Rift', 'no beacons, so fly by eye'),
  radio('ri_wren_1', 'rift', free(4), 'Wren Saffi', 'miners', '“Juno, it’s Wren. Ma says you’re one of us now, so I’ve left you some beacons. Follow them. And don’t argue with the third one.”', { if: { has: ['wren_trust'] } }),
  radio('ri_wren_2', 'rift', after('ri_wren_1', 12), 'Wren Saffi', 'miners', '“Go left of the big wreck. That’s the Ninefold. My mum and dad’s ship. Don’t stop. Keep going.”'),
  radio('ri_wren_3', 'rift', after('ri_wren_2', 12), 'Wren Saffi', 'miners', '“That’s the last one. Now you know the way, you’re stuck with us. Sorry.”'),
  radio('ri_oduya', 'rift', free(8), 'Councillor Oduya', 'miners', '“That’s us, lighting your way. Every lamp on every rig. The council had to vote on it. It was close.”', { if: { has: ['oduya_rigs'] } }),
  notice('ri_blind', 'rift', free(4), 'amber', 'No beacons', 'find your own way through', { if: { not: ['wren_trust', 'oduya_rigs'] } }),
  ...handshake('ri_hand', 'rift', 'the Sentinel’s waking up'),
  main('ri_note', 'rift', after('ri_hand_lit', 2), 'warden_note_2', { wall: 'rec_turnaway' }),
  objective('ri_gate', 'rift', flag('warden_note_2'), 'Jump to Breakwater', 'Go and look at the wrecks. One of them’s mine.'),

  // ── Arrival 3 · the Scrapgate: the gate made of ships ──
  objective('sg_obj', 'scrapgate', arrive(), 'The Scrapgate', 'made out of wrecked ships'),
  radio('sg_plates', 'scrapgate', free(4), 'Dov Kessler', 'miners', '“Read the names as you go past, Juno. That gate’s built out of the ships they turned back. We painted every name back on. Took us twelve years.”', { if: { has: ['kessler_met'] } }),
  // (the pickets' card opens as she comes up on the gate and says it: no notice says it again, as at the Breaker)
  ...handshake('sg_hand', 'scrapgate', 'there’s a recording on it'),
  main('sg_note', 'scrapgate', after('sg_hand_lit', 2), 'warden_note_3', { wall: 'rec_keys' }),
  radio('sg_ilse', 'scrapgate', flag('warden_note_3'), 'Ilse Marrow', 'miners', '“‘Don’t lose it.’ That was me. Twenty-five years, and that’s the one time she ever listened.”', { if: { has: ['copy_warden'] } }),
  objective('sg_gate', 'scrapgate', flag('warden_note_3'), 'Jump to Longwater', 'Find a map of every gate they shut'),

  // ── Arrival 4 · the Slow Door: Calloway's offer, the motes, and what the gates were for. It opens with its Sentinel, like every other ──
  objective('sd_obj', 'slowdoor', arrive(), 'Reactivate the Sentinel', 'little Thren, all over the gate'),
  // (the motes are there to be seen, and ADA-1 names them as she comes up on the gate: content/hubs.ts GATE_RESIDENTS)
  objective('sd_hint', 'slowdoor', flag('resident_slowdoor_0'), undefined, 'Don’t fire. Let them pass.'),
  ...handshake('sd_hand', 'slowdoor', 'the Sentinel’s waking up'),
  main('sd_note', 'slowdoor', after('sd_hand_lit', 2), 'warden_note_4', { wall: 'rec_ring' }),
  // the ring Ada drew is the old charts' answer: on the road they go in the file here
  wall('sd_charts', 'slowdoor', after('sd_note'), 'frag_charts'),
  notice('sd_view', 'slowdoor', after('sd_note', 20), 'white', 'Dead Sentinels', 'a long curve across the sky'),
  objective('sd_gate', 'slowdoor', flag('warden_note_4'), 'Jump to Cutton', 'Find out who built the gate breakers. Ask at Yard Nine.'),

  // ── Arrival 5 · the Breaker: the machine itself ──
  objective('br_obj', 'breaker', arrive(), 'The Breaker', 'one of the machines that shut the gates'),
  notice('br_serial', 'breaker', arrive(6), 'white', 'Serial number', 'BY9-001 · the very first breaker', { wall: 'saw_serial' }),
  // (no notice of the lockdown: its card opens as she comes up on the gate, content/legs.ts breaker_lockdown, and says it)
  ...handshake('br_hand', 'breaker', 'the breaker’s gate is open'),
  // the work order's second route: the serial on this hull, with Sam's scarred hulls seen
  wall('br_serial_sig', 'breaker', flag('relay_breaker'), 'clue_sig_serial', { if: { has: ['hulls_seen'] } }),
  // Sam calls once this Sentinel is lit, the fight behind her and Ada's memory still to come. On arrival his call and the lockdown card came up
  // in the same second, and he chatted on over a warship (25 December 2026)
  radio('br_sam_b', 'breaker', flag('relay_breaker'), SAM[0], SAM[1], '“Sam again! I’ve got half of Cerro round at mine, listening to your Sentinels. I’ve run out of mugs. Keep going, will you? This is brilliant.”', { cue: true }),
  main('br_note', 'breaker', after('br_hand_lit', 2), 'warden_note_5', { wall: 'rec_readings' }),
  objective('br_gate', 'breaker', flag('warden_note_5'), 'Jump to Saltquay', 'Ada was in the room when they signed it. She’ll tell you at the Tollgate.'),

  // ── Arrival 6 · the Tollgate: Calloway's damping field holds the gate (content/story.ts story_tollgate) ──
  // the relay answers as she arrives; without Mirren's list, Ada's room is the third proof, on the Wall before the field
  objective('tg_obj', 'tollgate', arrive(), 'The Tollgate', 'Calloway’s field · no guns, no jump'),
  { id: 'tg_hand', stop: 'tollgate', on: arrive(4), wall: 'relay_tollgate', do: { notice: { tone: 'teal', headline: 'Ada’s key works', reason: 'the Sentinel’s stuck in her field' } } },
  // its Sentinel has had the order in its memory all along: what Juno is about to show Calloway
  radio('tg_sentinel', 'tollgate', after('tg_hand', 1), 'Norman · Gate Sentinel', 'sentinel', MEMORY.tollgate!, { until: 'field_dropped' }),
  wall('tg_room', 'tollgate', after('tg_hand'), 'forty_known', { if: { not: ['forty_held'] } }),
  main('tg_note', 'tollgate', flag('field_dropped'), 'warden_note_6', { wall: 'rec_minutes' }),
  // what Calloway says as Ada's memory closes comes first, then Brook: she is through the ring a quarter of a minute later
  radio('tg_cal', 'tollgate', flag('warden_note_6'), 'Governor Idris Calloway', 'calloway', '“Five years. He signed for five years. Nobody ever told me.”', { if: { has: ['field_talked'] }, cue: true }),
  // the midpoint reversal (fresh review plan, item 14): the Promise she is waking bars armed warships from the lanes, and that
  // includes the escorts that kept the Thren off the convoys. Calloway's argument gets its weight; the swarms come oftener from here
  // (sim/world.ts ESCORTS_BARRED), and at Hollowforge she flies past the first train that went on alone (content/hubs.ts hf_kestrel)
  radio('tg_escort', 'tollgate', flag('warden_note_6'), 'Governor Idris Calloway', 'calloway', '“Your Sentinels are turning warships back again. One of them was guarding an ore train at Hollowforge. The train went on without it, and the Thren found it. That’s yours, Juno.”', { main: true, cue: true }),
  { id: 'tg_cost', stop: 'tollgate', on: after('tg_escort', 4), wall: 'escorts_barred', do: { notice: { tone: 'amber', headline: 'No more escorts', reason: 'expect the Thren more often' } }, main: true },
  radio('tg_brook', 'tollgate', after('tg_cal', 3), 'Adam Brook', 'kellern', '“Halvard Brook. That’s my grandad. Nobody ever told me he was in that room. Right. Put his name down with the rest.”', { if: { has: ['brook_free'] } }),
  radio('tg_brook_b', 'tollgate', flag('warden_note_6'), 'Adam Brook', 'kellern', '“Halvard Brook. That’s my grandad. Nobody ever told me he was in that room. Right. Put his name down with the rest.”', { if: { has: ['brook_free'], not: ['field_talked'] } }),
  objective('tg_gate', 'tollgate', flag('warden_note_6'), 'Jump to Ashdeep', 'Go to Hollowforge, where the Sentinels were made'),

  // ── Arrival 7 · the Seam: the Voice is the relay. One scene at the mast (25 December 2026): it asks for the key as she comes near,
  // she wakes it, Ada's seventh memory opens, and Sam answers it from Cerro (content/legs.ts seam_sam). Before, it was four radio lines
  // and three cards in a system she crosses in under a minute, so most of it was heard at the Last Toll. ADA-1's question ("What am I
  // to you?") is asked there now, with Sam gone (content/script/legs.ts se_implant)
  objective('se_obj', 'seam', arrive(), 'Open the Seam', 'The Sentinel is awake'),
  main('se_voice', 'seam', { on: 'near', site: 'mast', within: 350 }, 'seam_voice'),
  { id: 'se_hand', stop: 'seam', on: relay(), wall: 'relay_seam', do: { notice: { tone: 'white', headline: 'Key received', reason: 'not by a Sentinel' } }, main: true, urgent: true },
  notice('se_map', 'seam', after('se_hand', 4), 'teal', 'Your readings fit', 'the middle of the ring', { if: { has: ['thread_survey_3'] }, wall: 'survey_map' }),
  main('se_note', 'seam', after('se_hand', 1), 'warden_note_7', { wall: 'rec_sealed' }),
  // the low point (owner, 19 December 2026): the truth reached Cerro, and so did Custody
  main('se_sam', 'seam', after('se_note'), 'seam_sam'),
  objective('se_gate', 'seam', flag('warden_note_7'), 'Jump to Lastlight', 'Reach the last gate, and wake the First Sentinel'),
];

